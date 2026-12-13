import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ServiceCatalog } from '../services/catalog/service-catalog.js';
import {
  executeWorkflow,
  type RunResult,
  type StepRecorder,
} from './engine/executor.js';

@Injectable()
export class ExecutorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: ServiceCatalog,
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
          this.runReaction(workflow.userId, type, params, signal),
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

  /** Vérifie que le service est activé et, s'il passe par OAuth, que le compte est connecté. */
  private async runReaction(
    userId: string,
    type: string,
    params: unknown,
    signal: AbortSignal,
  ): Promise<Record<string, unknown>> {
    const service = this.catalog.serviceOf(type);
    if (!service) throw new Error(`Unknown node type: ${type}`);

    const row = await this.prisma.service.findUnique({
      where: { id: service.id },
    });
    if (row?.disabledAt) {
      throw new Error(`Service ${service.id} is disabled`);
    }

    const accessToken =
      service.auth === 'oauth2'
        ? await this.accessTokenOf(userId, service.id)
        : undefined;
    return this.catalog.runReaction(type, params, { signal, accessToken });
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
