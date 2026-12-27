import { beforeEach, describe, expect, it, vi } from 'vitest';
import { verifyPassword } from '../auth/password.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ServiceCatalog } from '../services/catalog/service-catalog.js';
import { discordService } from '../services/discord/discord.service.js';
import { echoService } from '../services/examples/echo.service.js';
import { timerService } from '../services/timer/timer.service.js';
import { executeWorkflow } from '../workflows/engine/executor.js';
import { WorkflowsService } from '../workflows/workflows.service.js';
import { demoWorkflows } from './demo-workflows.js';
import { DEFAULT_DEMO_PASSWORD, DEMO_EMAIL, seedDemo } from './seed-demo.js';

const WEBHOOK_URL = 'https://discord.com/api/webhooks/123/test-token';
const catalog = new ServiceCatalog([echoService, timerService, discordService]);

interface StoredWorkflow {
  id: string;
  userId: string;
  name: string;
  enabled: boolean;
}

describe('seedDemo', () => {
  let stored: StoredWorkflow[];
  const upsert = vi.fn();
  let prisma: PrismaService;
  let workflows: WorkflowsService;

  beforeEach(() => {
    stored = [];
    upsert.mockReset().mockResolvedValue({ id: 'demo-user' });
    prisma = {
      user: { upsert },
      workflow: {
        findMany: vi.fn(async () => [...stored]),
        findFirst: vi.fn(async ({ where }) =>
          stored.find(({ id }) => id === where.id),
        ),
        create: vi.fn(async ({ data }) => {
          stored.push({ ...data, id: `workflow-${stored.length + 1}` });
        }),
        update: vi.fn(async ({ where, data }) => {
          Object.assign(
            stored.find(({ id }) => id === where.id)!,
            data,
          );
        }),
      },
    } as unknown as PrismaService;
    workflows = new WorkflowsService(prisma, catalog);
  });

  it('creates a confirmed account and valid workflows in an empty database', async () => {
    const result = await seedDemo(prisma, workflows, {});

    const { create } = upsert.mock.calls[0][0];
    expect(create.email).toBe(DEMO_EMAIL);
    expect(create.confirmedAt).toBeInstanceOf(Date);
    expect(
      await verifyPassword(DEFAULT_DEMO_PASSWORD, create.passwordHash),
    ).toBe(true);
    expect(result.created).toHaveLength(3);
    expect(stored.map(({ enabled }) => enabled)).toEqual([true, false, false]);
  });

  it('resets the demo workflows without duplicating them or touching the others', async () => {
    await seedDemo(prisma, workflows, {});
    stored[0].enabled = false;
    const own = {
      id: 'own',
      userId: 'demo-user',
      name: 'Mine',
      enabled: false,
    };
    stored.push(own);
    const ids = stored.map(({ id }) => id);

    const result = await seedDemo(prisma, workflows, {});

    expect(result.created).toEqual([]);
    expect(result.reset).toHaveLength(3);
    expect(stored.map(({ id }) => id)).toEqual(ids);
    expect(stored[0].enabled).toBe(true);
    expect(own.enabled).toBe(false);
  });

  it('enables the Discord workflows when a webhook is configured', async () => {
    await seedDemo(prisma, workflows, {
      DEMO_DISCORD_WEBHOOK_URL: WEBHOOK_URL,
    });
    expect(stored.every(({ enabled }) => enabled)).toBe(true);
  });

  it('refuses the public default password in production before writing anything', async () => {
    await expect(
      seedDemo(prisma, workflows, {
        NODE_ENV: 'production',
        DEMO_PASSWORD: '',
      }),
    ).rejects.toThrow('DEMO_PASSWORD is required');
    expect(upsert).not.toHaveBeenCalled();
  });

  it('refuses a password the registration would refuse', async () => {
    await expect(
      seedDemo(prisma, workflows, { DEMO_PASSWORD: 'short' }),
    ).rejects.toThrow('between 12 and 128');
  });
});

describe('demoWorkflows', () => {
  // Save validation does not check formats such as HH:MM: only a poll does.
  it('uses triggers the hooks can poll', async () => {
    for (const { nodes } of demoWorkflows(WEBHOOK_URL)) {
      await expect(
        catalog.pollAction(nodes[0].type, nodes[0].params, {
          now: new Date(),
          signal: new AbortController().signal,
        }),
      ).resolves.toBeDefined();
    }
  });

  it.each([
    ['10:00', ['texte', 'annonce', 'pause', 'trace_envoi']],
    ['10:15', ['texte', 'trace_attente']],
  ])('runs the expected reactions at %s', async (time, expected) => {
    const workflow = demoWorkflows(WEBHOOK_URL)[2];
    const started: string[] = [];
    const reactions = new Set(
      workflow.nodes
        .filter(({ kind }) => kind === 'REACTION')
        .map(({ key }) => key),
    );

    const result = await executeWorkflow(
      workflow.nodes,
      { date: '2026-12-27', time, firedAt: '2026-12-27T09:00:00.000Z' },
      {
        runReaction: async () => ({
          message: 'text',
          status: 204,
          sentAt: 'now',
        }),
        recorder: {
          start: async ({ nodeKey }) => {
            if (reactions.has(nodeKey)) started.push(nodeKey);
          },
          finish: async () => {},
        },
        recordedOutputsOf: (type) => catalog.recordedOutputsOf(type),
        sensitiveParametersOf: (type) => catalog.sensitiveParametersOf(type),
      },
    );

    expect(result.status).toBe('SUCCEEDED');
    expect(started).toEqual(expected);
  });
});
