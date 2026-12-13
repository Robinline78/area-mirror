import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { errorMessage } from '../engine/timeout.js';

export const DEFAULT_RETENTION_DAYS = 7;
const PURGE_INTERVAL_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function retentionDays(): number {
  const value = Number(
    process.env.RUN_RETENTION_DAYS ?? DEFAULT_RETENTION_DAYS,
  );
  return Number.isFinite(value) && value >= 1 ? value : DEFAULT_RETENTION_DAYS;
}

export function retentionCutoff(now: Date): Date {
  return new Date(now.getTime() - retentionDays() * DAY_MS);
}

@Injectable()
export class RunRetention implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RunRetention.name);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;

  constructor(private readonly prisma: PrismaService) {}

  onApplicationBootstrap(): void {
    if (process.env.NODE_ENV === 'test') return;
    this.scheduleNextPurge(0);
  }

  onModuleDestroy(): void {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  private scheduleNextPurge(delayMs: number): void {
    this.timer = setTimeout(() => {
      void this.purge().finally(() => {
        if (!this.stopped) this.scheduleNextPurge(PURGE_INTERVAL_MS);
      });
    }, delayMs);
  }

  async purge(now = new Date()): Promise<number> {
    try {
      const { count } = await this.prisma.runStep.deleteMany({
        where: {
          run: {
            finishedAt: { lt: retentionCutoff(now) },
            status: { notIn: ['RUNNING', 'SUSPENDED'] },
          },
        },
      });
      if (count > 0) this.logger.log(`Purged ${count} run steps`);
      return count;
    } catch (error) {
      this.logger.error(`Run steps purge failed: ${errorMessage(error)}`);
      return 0;
    }
  }
}
