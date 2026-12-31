import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ServiceCatalog } from '../../services/catalog/service-catalog.js';
import { errorMessage, withTimeout } from '../engine/timeout.js';
import { ExecutorService } from '../executor.service.js';
import { ServiceAccess } from '../service-access.service.js';

export const DEFAULT_POLL_INTERVAL_MS = 30_000;

interface PolledNode {
  kind: string;
  type: string;
  params: unknown;
}

interface HookRow {
  id: string;
  cursor: string | null;
  lastPolledAt: Date | null;
}

interface EnabledWorkflow {
  id: string;
  userId: string;
  nodes: PolledNode[];
  hook: HookRow | null;
}

@Injectable()
export class HookPoller implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(HookPoller.name);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: ServiceCatalog,
    private readonly access: ServiceAccess,
    private readonly executor: ExecutorService,
  ) {}

  onApplicationBootstrap(): void {
    if (process.env.NODE_ENV === 'test' || pollIntervalMs() === 0) return;
    this.scheduleNextTick();
  }

  onModuleDestroy(): void {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  private scheduleNextTick(): void {
    this.timer = setTimeout(() => {
      void this.tick().finally(() => {
        if (!this.stopped) this.scheduleNextTick();
      });
    }, pollIntervalMs());
  }

  async tick(now = new Date()): Promise<void> {
    let workflows: EnabledWorkflow[];
    try {
      workflows = await this.prisma.workflow.findMany({
        where: { enabled: true, user: { disabledAt: null } },
        select: {
          id: true,
          userId: true,
          nodes: { select: { kind: true, type: true, params: true } },
          hook: { select: { id: true, cursor: true, lastPolledAt: true } },
        },
      });
    } catch (error) {
      this.logger.error(
        `Cannot load enabled workflows: ${errorMessage(error)}`,
      );
      return;
    }

    for (const workflow of workflows) {
      try {
        await this.poll(workflow, now);
      } catch (error) {
        this.logger.warn(
          `Hook of workflow ${workflow.id} failed: ${errorMessage(error)}`,
        );
      }
    }
  }

  private async poll(workflow: EnabledWorkflow, now: Date): Promise<void> {
    const trigger = workflow.nodes.find(({ kind }) => kind === 'TRIGGER');
    if (!trigger) return;
    // Tous les nœuds comptent, pas seulement le trigger : sinon un workflow dont une
    // réaction est désactivée continuerait à se déclencher, pour échouer à chaque fois.
    const types = workflow.nodes.map(({ type }) => type);
    if (await this.access.usesDisabledService(types)) return;

    const hook =
      workflow.hook ??
      (await this.prisma.hook.upsert({
        where: { workflowId: workflow.id },
        create: { workflowId: workflow.id },
        update: {},
        select: { id: true, cursor: true, lastPolledAt: true },
      }));

    const { accessToken } = await this.access.contextFor(
      workflow.userId,
      trigger.type,
    );
    const result = await withTimeout((signal) =>
      this.catalog.pollAction(trigger.type, trigger.params, {
        cursor: hook.cursor ?? undefined,
        now,
        signal,
        accessToken,
      }),
    );

    if (hook.lastPolledAt !== null) {
      for (const event of result.events) {
        const eventId = await this.recordEvent(hook.id, event.id);
        if (eventId)
          await this.executor.run(workflow.id, event.payload, eventId);
      }
    }

    await this.prisma.hook.update({
      where: { id: hook.id },
      data: { cursor: result.cursor ?? hook.cursor, lastPolledAt: now },
    });
  }

  private async recordEvent(
    hookId: string,
    externalEventId: string,
  ): Promise<string | null> {
    try {
      const event = await this.prisma.hookEvent.create({
        data: { hookId, externalEventId },
        select: { id: true },
      });
      return event.id;
    } catch (error) {
      if (isUniqueViolation(error)) return null;
      throw error;
    }
  }
}

function pollIntervalMs(): number {
  const value = Number(
    process.env.HOOK_POLL_INTERVAL_MS ?? DEFAULT_POLL_INTERVAL_MS,
  );
  return Number.isFinite(value) && value >= 0
    ? value
    : DEFAULT_POLL_INTERVAL_MS;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === 'P2002'
  );
}
