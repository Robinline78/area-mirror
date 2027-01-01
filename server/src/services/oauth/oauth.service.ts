import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ServiceCatalog } from '../catalog/service-catalog.js';
import type { OAuthProviderConfig } from '../catalog/service-definition.js';
import {
  dateAfterSeconds,
  nonEmptyString,
  requestOAuthToken,
  revokeOAuthToken,
} from './oauth-protocol.js';
import { parseReturnUrl } from '../../common/return-url.js';

const STATE_TTL_MS = 10 * 60 * 1000;

@Injectable()
export class OAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: ServiceCatalog,
  ) {}

  async authorizationUrl(
    userId: string,
    serviceId: string,
    requestedReturnUrl?: unknown,
  ): Promise<string> {
    const config = this.configFor(serviceId);
    const returnUrl = parseReturnUrl(requestedReturnUrl);
    const now = new Date();
    await this.prisma.oAuthAuthorizationState.deleteMany({
      where: { expiresAt: { lte: now } },
    });
    await this.prisma.service.upsert({
      where: { id: serviceId },
      create: { id: serviceId },
      update: {},
    });

    const state = randomBytes(32).toString('base64url');
    const codeVerifier = config.pkce
      ? randomBytes(32).toString('base64url')
      : undefined;
    await this.prisma.oAuthAuthorizationState.create({
      data: {
        stateHash: hash(state),
        userId,
        serviceId,
        codeVerifier,
        returnUrl,
        expiresAt: new Date(now.getTime() + STATE_TTL_MS),
      },
    });

    const url = new URL(config.authorizationUrl);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('client_id', config.clientId);
    url.searchParams.set('redirect_uri', config.redirectUri);
    url.searchParams.set('state', state);
    if (config.scopes?.length) {
      url.searchParams.set('scope', config.scopes.join(' '));
    }
    if (codeVerifier) {
      url.searchParams.set(
        'code_challenge',
        createHash('sha256').update(codeVerifier).digest('base64url'),
      );
      url.searchParams.set('code_challenge_method', 'S256');
    }
    return url.toString();
  }

  /** Où renvoyer le navigateur. À lire avant completeAuthorization, qui efface la demande. */
  async returnUrlOf(state: string | undefined): Promise<string> {
    const authorization = state
      ? await this.prisma.oAuthAuthorizationState.findUnique({
          where: { stateHash: hash(state) },
          select: { returnUrl: true },
        })
      : null;
    return (
      authorization?.returnUrl ??
      process.env.WEB_APP_URL ??
      'http://localhost:5173'
    );
  }

  async completeAuthorization(
    serviceId: string,
    state: string | undefined,
    code: string | undefined,
    providerError: string | undefined,
  ): Promise<void> {
    if (!state) throw new BadRequestException('OAuth state is required');
    const stateHash = hash(state);
    const authorization = await this.prisma.oAuthAuthorizationState.findUnique({
      where: { stateHash },
    });
    if (
      !authorization ||
      authorization.serviceId !== serviceId ||
      authorization.expiresAt <= new Date()
    ) {
      throw new BadRequestException('OAuth state is invalid or expired');
    }

    // Deleting with the same constraints makes the state single-use, even if
    // two callbacks arrive at the same time.
    const consumed = await this.prisma.oAuthAuthorizationState.deleteMany({
      where: {
        stateHash,
        serviceId,
        expiresAt: { gt: new Date() },
      },
    });
    if (consumed.count !== 1) {
      throw new BadRequestException('OAuth state has already been used');
    }
    if (providerError) {
      throw new BadRequestException('OAuth authorization was denied');
    }
    if (!code)
      throw new BadRequestException('OAuth authorization code is missing');

    const config = this.configFor(serviceId);
    const grant: Record<string, string> = {
      grant_type: 'authorization_code',
      code,
      redirect_uri: config.redirectUri,
    };
    if (authorization.codeVerifier)
      grant.code_verifier = authorization.codeVerifier;
    const response = await requestOAuthToken(config, grant);
    if (!response.ok) {
      throw new ServiceUnavailableException(
        'OAuth provider could not exchange the authorization code',
      );
    }

    const accessToken = nonEmptyString(response.data.access_token);
    if (!accessToken) {
      throw new ServiceUnavailableException(
        'OAuth provider returned no access token',
      );
    }
    const tokenData = {
      accessToken,
      refreshToken: nonEmptyString(response.data.refresh_token) ?? null,
      expiresAt: dateAfterSeconds(response.data.expires_in),
      refreshExpiresAt: dateAfterSeconds(
        response.data.refresh_token_expires_in,
      ),
      scope:
        typeof response.data.scope === 'string'
          ? response.data.scope
          : (config.scopes?.join(' ') ?? null),
      revokedAt: null,
    };

    await this.prisma.$transaction(async (transaction) => {
      const subscription = await transaction.serviceSubscription.upsert({
        where: {
          userId_serviceId: {
            userId: authorization.userId,
            serviceId,
          },
        },
        create: {
          userId: authorization.userId,
          serviceId,
          status: 'ACTIVE',
        },
        update: { status: 'ACTIVE' },
      });
      await transaction.oAuthApiToken.upsert({
        where: { subscriptionId: subscription.id },
        create: { subscriptionId: subscription.id, ...tokenData },
        update: tokenData,
      });
    });
  }

  async subscription(userId: string, serviceId: string) {
    this.configFor(serviceId);
    const subscription = await this.prisma.serviceSubscription.findUnique({
      where: { userId_serviceId: { userId, serviceId } },
      include: { token: true },
    });
    const active =
      subscription?.status === 'ACTIVE' &&
      !!subscription.token &&
      !subscription.token.revokedAt;
    return {
      serviceId,
      status: subscription?.status ?? 'DISCONNECTED',
      connected: Boolean(active),
      expiresAt: subscription?.token?.expiresAt ?? null,
    } as const;
  }

  async unsubscribe(
    userId: string,
    serviceId: string,
  ): Promise<{ disconnected: true; providerRevoked: boolean }> {
    const config = this.configFor(serviceId);
    const subscription = await this.prisma.serviceSubscription.findUnique({
      where: { userId_serviceId: { userId, serviceId } },
      include: { token: true },
    });
    if (!subscription) return { disconnected: true, providerRevoked: false };

    let providerRevoked = false;
    if (subscription.token) {
      const token =
        config.revocation?.tokenField === 'refresh_token'
          ? (subscription.token.refreshToken ?? subscription.token.accessToken)
          : subscription.token.accessToken;
      try {
        providerRevoked = await revokeOAuthToken(config, token);
      } catch {
        providerRevoked = false;
      }
    }

    await this.prisma.$transaction([
      this.prisma.serviceSubscription.update({
        where: { id: subscription.id },
        data: { status: 'REVOKED' },
      }),
      this.prisma.oAuthApiToken.deleteMany({
        where: { subscriptionId: subscription.id },
      }),
    ]);
    return { disconnected: true, providerRevoked };
  }

  private configFor(serviceId: string): OAuthProviderConfig {
    const service = this.catalog.serviceDefinitionOf(serviceId);
    if (!service) throw new NotFoundException(`Unknown service: ${serviceId}`);
    if (service.auth !== 'oauth2' || !service.oauth) {
      throw new BadRequestException(
        `Service ${serviceId} does not support OAuth`,
      );
    }
    const config = service.oauth;
    if (
      !config.clientId ||
      !config.redirectUri ||
      !config.authorizationUrl ||
      !config.tokenUrl
    ) {
      throw new ServiceUnavailableException(
        `OAuth is not configured for ${serviceId}`,
      );
    }
    try {
      new URL(config.authorizationUrl);
      new URL(config.tokenUrl);
      new URL(config.redirectUri);
    } catch {
      throw new ServiceUnavailableException(
        `OAuth is not configured for ${serviceId}`,
      );
    }
    return config;
  }
}

function hash(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
