import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  DURATION_BUCKETS,
  formatRunMetrics,
  type RunTotals,
} from './run-metrics.js';

/** Calcule les métriques depuis workflow_runs, la source unique de l'historique (ADR-0009). */
@Injectable()
export class MetricsService {
  constructor(private readonly prisma: PrismaService) {}

  async render(): Promise<string> {
    const buckets = Prisma.join(
      DURATION_BUCKETS.map(
        (limit) =>
          Prisma.sql`(count(*) FILTER (WHERE seconds <= ${limit}::float8))::int`,
      ),
    );
    const totals = await this.prisma.$queryRaw<RunTotals[]>`
      SELECT status,
             count(*)::int AS count,
             coalesce(sum(seconds), 0)::float8 AS seconds,
             ARRAY[${buckets}] AS buckets
      FROM (
        SELECT status::text AS status,
               extract(epoch FROM "finishedAt" - "startedAt")::float8 AS seconds
        FROM workflow_runs
      ) AS runs
      GROUP BY status`;
    return formatRunMetrics(totals);
  }
}
