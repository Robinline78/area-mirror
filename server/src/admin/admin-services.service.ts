import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ServiceCatalog } from '../services/catalog/service-catalog.js';

@Injectable()
export class AdminServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: ServiceCatalog,
  ) {}

  async list() {
    const services = this.catalog.describe();
    const rows = await this.prisma.service.findMany();
    const admins = await this.prisma.user.findMany({
      where: { id: { in: rows.flatMap(({ disabledBy }) => disabledBy ?? []) } },
      select: { id: true, email: true },
    });

    return Promise.all(
      services.map(async (service) => {
        const row = rows.find(({ id }) => id === service.id);
        const [activeWorkflows, connectedAccounts] = await Promise.all([
          this.prisma.workflow.count({
            where: {
              enabled: true,
              user: { disabledAt: null },
              nodes: { some: { type: { in: typesOf(service) } } },
            },
          }),
          this.prisma.serviceSubscription.count({
            where: { serviceId: service.id, status: 'ACTIVE' },
          }),
        ]);
        return {
          id: service.id,
          name: service.name,
          auth: service.auth,
          disabledAt: row?.disabledAt ?? null,
          disabledBy:
            admins.find(({ id }) => id === row?.disabledBy)?.email ?? null,
          activeWorkflows,
          connectedAccounts,
        };
      }),
    );
  }

  async setEnabled(actorId: string, id: string, enabled: boolean) {
    const service = this.catalog
      .describe()
      .find((candidate) => candidate.id === id);
    if (!service) throw new NotFoundException('Service not found');

    await this.prisma.$transaction(async (transaction) => {
      // Même principe que pour un utilisateur : sans changement réel, rien n'est journalisé.
      const changed = await transaction.service.updateMany({
        where: { id, disabledAt: enabled ? { not: null } : null },
        data: enabled
          ? { disabledAt: null, disabledBy: null }
          : { disabledAt: new Date(), disabledBy: actorId },
      });
      if (changed.count === 0) return;

      if (enabled) {
        // Les hooks repartent de maintenant, sans rejouer ce qui s'est passé entre-temps.
        await transaction.hook.updateMany({
          where: {
            workflow: { nodes: { some: { type: { in: typesOf(service) } } } },
          },
          data: { cursor: null, lastPolledAt: null },
        });
      }
      await transaction.adminLogEntry.create({
        data: {
          actorId,
          action: enabled ? 'SERVICE_ENABLED' : 'SERVICE_DISABLED',
          targetId: id,
          targetLabel: service.name,
        },
      });
    });
    return (await this.list()).find((candidate) => candidate.id === id)!;
  }
}

function typesOf(
  service: ReturnType<ServiceCatalog['describe']>[number],
): string[] {
  return [...service.actions, ...service.reactions].map(({ type }) => type);
}
