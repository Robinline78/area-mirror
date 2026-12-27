import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { errorMessage } from '../engine/timeout.js';

export const INTERRUPTED_ERROR = 'Interrupted by a server restart';

/**
 * Termine en FAILED les runs restés RUNNING après un arrêt du serveur ou une panne de la base.
 * Suppose un seul serveur : avec plusieurs, un démarrage fermerait les runs en cours des autres.
 */
@Injectable()
export class RunRecovery implements OnModuleInit {
  private readonly logger = new Logger(RunRecovery.name);

  constructor(private readonly prisma: PrismaService) {}

  // onModuleInit et pas onApplicationBootstrap : Nest l'attend avant de démarrer les hooks,
  // donc aucun run RUNNING trouvé ici n'est réellement en cours.
  async onModuleInit(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    await this.recover();
  }

  async recover(): Promise<number> {
    try {
      const runs = await this.prisma.workflowRun.findMany({
        where: { status: 'RUNNING' },
        select: {
          id: true,
          startedAt: true,
          steps: { select: { startedAt: true, finishedAt: true } },
        },
      });
      for (const run of runs) await this.close(run.id, lastActivity(run));
      if (runs.length > 0) {
        this.logger.warn(`Marked ${runs.length} interrupted runs as FAILED`);
      }
      return runs.length;
    } catch (error) {
      this.logger.error(`Run recovery failed: ${errorMessage(error)}`);
      return 0;
    }
  }

  // Les steps d'abord : une fois le run terminé, la base refuse de les modifier (ADR-0008).
  private async close(runId: string, finishedAt: Date): Promise<void> {
    const data = {
      status: 'FAILED' as const,
      error: INTERRUPTED_ERROR,
      finishedAt,
    };
    await this.prisma.$transaction([
      this.prisma.runStep.updateMany({
        where: { runId, status: 'RUNNING' },
        data,
      }),
      this.prisma.workflowRun.updateMany({
        where: { id: runId, status: 'RUNNING' },
        data,
      }),
    ]);
  }
}

interface RunDates {
  startedAt: Date;
  steps: { startedAt: Date; finishedAt: Date | null }[];
}

/** La date du redémarrage compterait le temps d'arrêt du serveur dans la durée du run. */
function lastActivity({ startedAt, steps }: RunDates): Date {
  const times = steps.map((step) =>
    (step.finishedAt ?? step.startedAt).getTime(),
  );
  return new Date(Math.max(startedAt.getTime(), ...times));
}
