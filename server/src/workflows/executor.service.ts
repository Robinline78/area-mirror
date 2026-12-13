import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  executeWorkflow,
  type RunReaction,
  type RunResult,
  type StepRecorder,
} from './engine/executor.js';

/** Lance une réaction du catalogue ; fourni par l'interface des services (#102). */
export const REACTION_RUNNER = Symbol('REACTION_RUNNER');

@Injectable()
export class ExecutorService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REACTION_RUNNER) private readonly runReaction: RunReaction,
  ) {}

  /** Exécute un workflow activé et enregistre l'historique ; renvoie l'id du run, ou null. */
  async run(
    workflowId: string,
    payload: Record<string, unknown>,
    eventId?: string,
  ): Promise<string | null> {
    const workflow = await this.prisma.workflow.findUnique({
      where: { id: workflowId },
      include: { nodes: true },
    });
    if (!workflow?.enabled) return null;

    const run = await this.prisma.workflowRun.create({
      data: { workflowId, eventId },
    });

    let result: RunResult;
    try {
      result = await executeWorkflow(workflow.nodes, payload, {
        runReaction: (type, params, signal) =>
          this.runEnabledReaction(type, params, signal),
        recorder: this.recorderFor(run.id),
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

  private async runEnabledReaction(
    type: string,
    params: unknown,
    signal: AbortSignal,
  ): Promise<Record<string, unknown>> {
    const serviceId = type.split('.')[0];
    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
    });
    if (service?.disabledAt) {
      throw new Error(`Service ${serviceId} is disabled`);
    }
    return this.runReaction(type, params, signal);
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
