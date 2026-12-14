import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { retentionCutoff } from './run-retention.service.js';

export interface RunSummary {
  id: string;
  status: string;
  error: string | null;
  startedAt: Date;
  finishedAt: Date | null;
  durationMs: number | null;
}

export interface StepDetail {
  nodeKey: string;
  nodeType: string;
  status: string;
  input: unknown;
  output: unknown;
  error: string | null;
  startedAt: Date;
  finishedAt: Date | null;
  durationMs: number | null;
}

export interface RunDetail extends RunSummary {
  workflowId: string | null; // null once the workflow is deleted
  workflowName: string;
  steps: StepDetail[];
  stepsPurged: boolean;
}

const DEFAULT_LIMIT = 50;

@Injectable()
export class RunHistory {
  constructor(private readonly prisma: PrismaService) {}

  async listRuns(
    userId: string,
    workflowId: string,
    limit = DEFAULT_LIMIT,
  ): Promise<RunSummary[] | null> {
    const workflow = await this.prisma.workflow.findFirst({
      where: { id: workflowId, userId },
      select: { id: true },
    });
    if (!workflow) return null;

    const runs = await this.prisma.workflowRun.findMany({
      where: { workflowId },
      orderBy: { startedAt: 'desc' },
      take: limit,
      select: {
        id: true,
        status: true,
        error: true,
        startedAt: true,
        finishedAt: true,
      },
    });
    return runs.map((run) => ({ ...run, durationMs: durationOf(run) }));
  }

  async getRun(
    userId: string,
    runId: string,
    now = new Date(),
  ): Promise<RunDetail | null> {
    const run = await this.prisma.workflowRun.findFirst({
      where: { id: runId, userId },
      include: { steps: { orderBy: { startedAt: 'asc' } } },
    });
    if (!run) return null;

    return {
      id: run.id,
      workflowId: run.workflowId,
      workflowName: run.workflowName,
      status: run.status,
      error: run.error,
      startedAt: run.startedAt,
      finishedAt: run.finishedAt,
      durationMs: durationOf(run),
      stepsPurged:
        run.steps.length === 0 &&
        run.finishedAt !== null &&
        run.finishedAt < retentionCutoff(now),
      steps: run.steps.map((step) => ({
        nodeKey: step.nodeKey,
        nodeType: step.nodeType,
        status: step.status,
        input: step.input,
        output: step.output,
        error: step.error,
        startedAt: step.startedAt,
        finishedAt: step.finishedAt,
        durationMs: durationOf(step),
      })),
    };
  }
}

function durationOf({
  startedAt,
  finishedAt,
}: {
  startedAt: Date;
  finishedAt: Date | null;
}) {
  return finishedAt ? finishedAt.getTime() - startedAt.getTime() : null;
}
