import { Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ServiceCatalog } from '../services/catalog/service-catalog.js';
import { OAuthTokenService } from '../services/oauth/oauth-token.service.js';

/** Vérifie qu'un type de nœud peut être utilisé pour un utilisateur, et fournit son token OAuth. */
@Injectable()
export class ServiceAccess {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: ServiceCatalog,
    @Optional() private readonly oauthTokens?: OAuthTokenService,
  ) {}

  /** Lève une erreur si le service est désactivé ou si le compte OAuth n'est pas utilisable. */
  async contextFor(
    userId: string,
    type: string,
  ): Promise<{ accessToken?: string }> {
    const service = this.catalog.serviceOf(type);
    if (!service) throw new Error(`Unknown node type: ${type}`);

    const row = await this.prisma.service.findUnique({
      where: { id: service.id },
    });
    if (row?.disabledAt) {
      throw new Error(`Service ${service.id} is disabled`);
    }

    if (service.auth !== 'oauth2') return {};
    if (this.oauthTokens) {
      return {
        accessToken: await this.oauthTokens.accessTokenFor(userId, service.id),
      };
    }
    return { accessToken: await this.accessTokenOf(userId, service.id) };
  }

  /** Un workflow dépend d'un service désactivé dès qu'un de ses nœuds l'utilise, même dans une branche. */
  async usesDisabledService(types: readonly string[]): Promise<boolean> {
    const serviceIds = new Set(
      types.flatMap((type) => this.catalog.serviceOf(type)?.id ?? []),
    );
    const disabled = await this.prisma.service.findMany({
      where: { disabledAt: { not: null } },
      select: { id: true },
    });
    return disabled.some(({ id }) => serviceIds.has(id));
  }

  // Fallback for isolated tests and modules that do not import OAuthModule.
  private async accessTokenOf(
    userId: string,
    serviceId: string,
  ): Promise<string> {
    const subscription = await this.prisma.serviceSubscription.findUnique({
      where: { userId_serviceId: { userId, serviceId } },
      include: { token: true },
    });
    const token = subscription?.token;
    if (
      subscription?.status !== 'ACTIVE' ||
      !token ||
      token.revokedAt ||
      (token.expiresAt && token.expiresAt <= new Date())
    ) {
      throw new Error(`Reconnect your ${serviceId} account`);
    }
    return token.accessToken;
  }
}
