import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ServiceCatalog } from '../services/catalog/service-catalog.js';

/** Vérifie qu'un type de nœud peut être utilisé pour un utilisateur, et fournit son token OAuth. */
@Injectable()
export class ServiceAccess {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: ServiceCatalog,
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
    return { accessToken: await this.accessTokenOf(userId, service.id) };
  }

  // Le rafraîchissement d'un token expiré relève du flux OAuth (#39).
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
