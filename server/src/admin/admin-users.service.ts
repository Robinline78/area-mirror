import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ServiceCatalog } from '../services/catalog/service-catalog.js';
import { redactParams } from '../workflows/engine/minimize.js';

// Champs lus un par un : ni le hash du mot de passe ni un token ne quittent la base,
// même si une colonne sensible est ajoutée plus tard.
const userFields = {
  id: true,
  email: true,
  role: true,
  createdAt: true,
  confirmedAt: true,
  disabledAt: true,
  _count: { select: { workflows: true } },
} as const;

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: ServiceCatalog,
  ) {}

  async list(options: { search?: string; limit: number; offset: number }) {
    const search = options.search?.trim();
    const where = search
      ? { email: { contains: search, mode: 'insensitive' as const } }
      : {};
    const [total, users] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        select: userFields,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: options.limit,
        skip: options.offset,
      }),
    ]);
    return { total, users: users.map(toUser) };
  }

  async get(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        ...userFields,
        subscriptions: {
          select: { serviceId: true, status: true, createdAt: true },
          orderBy: { serviceId: 'asc' },
        },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    return { ...toUser(user), subscriptions: user.subscriptions };
  }

  async setEnabled(actorId: string, id: string, enabled: boolean) {
    if (id === actorId && !enabled) {
      throw new ConflictException('You cannot disable your own account');
    }
    const { email } = await this.get(id);

    await this.prisma.$transaction(async (transaction) => {
      // La condition sur disabledAt rend l'action rejouable : une seule entrée de journal,
      // même si deux administrateurs cliquent en même temps.
      const changed = await transaction.user.updateMany({
        where: { id, disabledAt: enabled ? { not: null } : null },
        data: { disabledAt: enabled ? null : new Date() },
      });
      if (changed.count === 0) return;

      if (enabled) {
        // Les hooks repartent de maintenant, sans rejouer ce qui s'est passé entre-temps.
        await transaction.hook.updateMany({
          where: { workflow: { userId: id } },
          data: { cursor: null, lastPolledAt: null },
        });
      } else {
        await transaction.authSession.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      await transaction.adminLogEntry.create({
        data: {
          actorId,
          action: enabled ? 'USER_ENABLED' : 'USER_DISABLED',
          targetId: id,
          targetLabel: email,
        },
      });
    });
    return this.get(id);
  }

  async workflows(userId: string) {
    await this.get(userId);
    const workflows = await this.prisma.workflow.findMany({
      where: { userId },
      select: {
        id: true,
        name: true,
        enabled: true,
        createdAt: true,
        updatedAt: true,
        nodes: {
          select: {
            key: true,
            kind: true,
            type: true,
            branch: true,
            position: true,
            params: true,
          },
          orderBy: [{ branch: 'asc' }, { position: 'asc' }],
        },
      },
      orderBy: { updatedAt: 'desc' },
    });
    return workflows.map((workflow) => ({
      ...workflow,
      nodes: workflow.nodes.map((node) => ({
        ...node,
        params: this.visibleParams(node),
      })),
    }));
  }

  /** Une URL de webhook Discord est un identifiant tiers au même titre qu'un token OAuth. */
  private visibleParams(node: { kind: string; type: string; params: unknown }) {
    // Type absent du catalogue : impossible de savoir ce qui est sensible, on masque tout.
    const sensitive =
      node.kind === 'CONDITION' || this.catalog.kindOf(node.type)
        ? this.catalog.sensitiveParametersOf(node.type)
        : Object.keys((node.params ?? {}) as object);
    return redactParams(node.params, sensitive) as Record<string, unknown>;
  }
}

function toUser<T extends { _count: { workflows: number } }>(user: T) {
  const { _count, ...fields } = user;
  return { ...fields, workflowCount: _count.workflows };
}
