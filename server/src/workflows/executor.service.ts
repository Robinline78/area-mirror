import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ServiceCatalog } from '../services/catalog/service-catalog.js';
import {
  executeWorkflow,
  type RunResult,
  type StepRecorder,
} from './engine/executor.js';
import { ServiceAccess } from './service-access.service.js';

@Injectable()
export class ExecutorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: ServiceCatalog,
    private readonly access: ServiceAccess,
  ) {}

  /** Exécute un workflow activé et enregistre l'historique ; renvoie l'id du run, ou null. */
  async run(
    workflowId: string,
    payload: Record<string, unknown>,
    eventId?: string,
  ): Promise<string | null> {
    const workflow = await this.prisma.workflow.findUnique({
      where: { id: workflowId },
      include: { nodes: true, user: { select: { disabledAt: true } } },
    });
    if (!workflow?.enabled || workflow.user.disabledAt) return null;

    const run = await this.prisma.workflowRun.create({
      data: {
        workflowId,
        workflowName: workflow.name,
        userId: workflow.userId,
        eventId,
      },
    });

    let result: RunResult;
    try {
      result = await executeWorkflow(workflow.nodes, payload, {
        runReaction: (type, params, signal) =>
          this.runReaction(workflow.userId, type, params, signal),
        recorder: this.recorderFor(run.id),
        recordedOutputsOf: (type) => this.catalog.recordedOutputsOf(type),
        sensitiveParametersOf: (type) => this.catalog.sensitiveParametersOf(type),
      });
    } catch {
      result = {
        status: 'FAILED',
        error: 'Internal error while running the workflow',
      };
    }

    await this.prisma.workflowRun.update({
      where: { id: run.id },
      data: {
        status: result.status,
        error: result.error,
        finishedAt: new Date(),
      },
    });
    return run.id;
  }

  private async runReaction(
    userId: string,
    type: string,
    params: unknown,
    signal: AbortSignal,
  ): Promise<Record<string, unknown>> {
    const { accessToken } = await this.access.contextFor(userId, type);
    return this.catalog.runReaction(type, params, { signal, accessToken });
  }

  private recorderFor(runId: string): StepRecorder {
    return {
      start: async ({ nodeKey, nodeType, input }) => {
        await this.prisma.runStep.create({
          data: {
            runId,
            nodeKey,
            nodeType,
            status: 'RUNNING',
            input: toJson(input),
          },
        });
      },
      finish: async (nodeKey, { status, output, error }) => {
        await this.prisma.runStep.update({
          where: { runId_nodeKey: { runId, nodeKey } },
          data: {
            status,
            output: toJson(output),
            error,
            finishedAt: new Date(),
          },
        });
      },
    };
  }
}

function toJson(value: unknown): Prisma.InputJsonValue | undefined {
  return value === undefined ? undefined : (value as Prisma.InputJsonValue);
}
