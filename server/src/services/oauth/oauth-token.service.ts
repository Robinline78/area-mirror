import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ServiceCatalog } from '../catalog/service-catalog.js';
import type { OAuthProviderConfig } from '../catalog/service-definition.js';
import {
  dateAfterSeconds,
  isInvalidGrant,
  nonEmptyString,
  requestOAuthToken,
} from './oauth-protocol.js';

const REFRESH_SKEW_MS = 60_000;

@Injectable()
export class OAuthTokenService {
  private readonly refreshes = new Map<string, Promise<string>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: ServiceCatalog,
  ) {}

  async accessTokenFor(userId: string, serviceId: string): Promise<string> {
    const subscription = await this.prisma.serviceSubscription.findUnique({
      where: { userId_serviceId: { userId, serviceId } },
      include: { token: true },
    });
    const token = subscription?.token;
    if (subscription?.status !== 'ACTIVE' || !token || token.revokedAt) {
      throw new Error(`Reconnect your ${serviceId} account`);
    }
    if (this.isUsable(token.expiresAt)) return token.accessToken;

    if (!token.refreshToken || this.isExpired(token.refreshExpiresAt)) {
      await this.requireReauthorization(subscription.id);
      throw new Error(`Reconnect your ${serviceId} account`);
    }

    const pending = this.refreshes.get(subscription.id);
    if (pending) return pending;

    const refresh = this.refreshExpiredToken(
      userId,
      serviceId,
      subscription.id,
    );
    this.refreshes.set(subscription.id, refresh);
    try {
      return await refresh;
    } finally {
      if (this.refreshes.get(subscription.id) === refresh) {
        this.refreshes.delete(subscription.id);
      }
    }
  }

  private async refreshExpiredToken(
    userId: string,
    serviceId: string,
    subscriptionId: string,
  ): Promise<string> {
    // Re-read after taking the per-subscription lock: another caller may already
    // have refreshed the token.
    const subscription = await this.prisma.serviceSubscription.findUnique({
      where: { id: subscriptionId, userId, serviceId },
      include: { token: true },
    });
    const token = subscription?.token;
    if (subscription?.status !== 'ACTIVE' || !token || token.revokedAt) {
      throw new Error(`Reconnect your ${serviceId} account`);
    }
    if (this.isUsable(token.expiresAt)) return token.accessToken;
    if (!token.refreshToken || this.isExpired(token.refreshExpiresAt)) {
      await this.requireReauthorization(subscription.id);
      throw new Error(`Reconnect your ${serviceId} account`);
    }

    const config = this.oauthConfig(serviceId);
    const response = await requestOAuthToken(config, {
      grant_type: 'refresh_token',
      refresh_token: token.refreshToken,
    });
    if (!response.ok) {
      if (isInvalidGrant(response.error)) {
        await this.requireReauthorization(subscription.id);
        throw new Error(`Reconnect your ${serviceId} account`);
      }
      throw new Error(
        `OAuth provider for ${serviceId} is temporarily unavailable`,
      );
    }

    const accessToken = nonEmptyString(response.data.access_token);
    if (!accessToken) {
      throw new Error(
        `OAuth provider for ${serviceId} returned no access token`,
      );
    }
    await this.prisma.oAuthApiToken.update({
      where: { subscriptionId: token.subscriptionId },
      data: {
        accessToken,
        refreshToken:
          nonEmptyString(response.data.refresh_token) ?? token.refreshToken,
        expiresAt: dateAfterSeconds(response.data.expires_in),
        refreshExpiresAt:
          dateAfterSeconds(response.data.refresh_token_expires_in) ??
          token.refreshExpiresAt,
        scope:
          typeof response.data.scope === 'string'
            ? response.data.scope
            : token.scope,
        revokedAt: null,
      },
    });
    return accessToken;
  }

  private async requireReauthorization(subscriptionId: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.serviceSubscription.update({
        where: { id: subscriptionId },
        data: { status: 'NEEDS_REAUTH' },
      }),
      this.prisma.oAuthApiToken.update({
        where: { subscriptionId },
        data: { revokedAt: new Date() },
      }),
    ]);
  }

  private isUsable(expiresAt: Date | null): boolean {
    return !expiresAt || expiresAt.getTime() > Date.now() + REFRESH_SKEW_MS;
  }

  private isExpired(expiresAt: Date | null | undefined): boolean {
    return !!expiresAt && expiresAt <= new Date();
  }

  private oauthConfig(serviceId: string): OAuthProviderConfig {
    const service = this.catalog.serviceDefinitionOf(serviceId);
    if (service?.auth !== 'oauth2' || !service.oauth) {
      throw new Error(`OAuth is not configured for ${serviceId}`);
    }
    return service.oauth;
  }
}
