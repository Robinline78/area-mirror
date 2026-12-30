import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

/** Lecture seule : chaque entrée est écrite dans la même transaction que l'action qu'elle décrit. */
@Injectable()
export class AdminLogService {
  constructor(private readonly prisma: PrismaService) {}

  async list(options: { targetId?: string; limit: number; offset: number }) {
    const where = options.targetId ? { targetId: options.targetId } : {};
    const [total, entries] = await Promise.all([
      this.prisma.adminLogEntry.count({ where }),
      this.prisma.adminLogEntry.findMany({
        where,
        select: {
          id: true,
          action: true,
          targetId: true,
          targetLabel: true,
          createdAt: true,
          actorId: true,
          actor: { select: { email: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: options.limit,
        skip: options.offset,
      }),
    ]);
    return {
      total,
      entries: entries.map(({ actor, ...entry }) => ({
        ...entry,
        actorEmail: actor?.email ?? null,
      })),
    };
  }
}
