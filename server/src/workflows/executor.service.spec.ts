import { vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ServiceCatalog } from '../services/catalog/service-catalog.js';
import type { ReactionContext } from '../services/catalog/service-definition.js';
import { echoService } from '../services/examples/echo.service.js';
import { ExecutorService } from './executor.service.js';
import { ServiceAccess } from './service-access.service.js';

const mailRun = vi.fn(
  async (_params: Record<string, unknown>, _context: ReactionContext) => ({
    id: 'mail_1',
  }),
);

const catalog = new ServiceCatalog([
  echoService,
  {
    id: 'mail',
    name: 'Mail',
    auth: 'oauth2',
    actions: [],
    reactions: [
      {
        type: 'mail.send',
        name: 'Send a mail',
        parameters: [{ name: 'to', type: 'string', required: true }],
        outputs: ['id'],
        run: mailRun,
      },
    ],
  },
]);

const nodes = [
  {
    key: 'trigger',
    kind: 'TRIGGER',
    type: 'echo.message_received',
    branch: 'MAIN',
    position: 0,
    params: {},
  },
  {
    key: 'node_2',
    kind: 'REACTION',
    type: 'echo.repeat_message',
    branch: 'MAIN',
    position: 1,
    params: { message: '{{ trigger.message }}' },
  },
  {
    key: 'node_3',
    kind: 'REACTION',
    type: 'mail.send',
    branch: 'MAIN',
    position: 2,
    params: { to: 'boss@example.com' },
  },
];

const activeSubscription = {
  status: 'ACTIVE',
  token: { accessToken: 'token_123', revokedAt: null, expiresAt: null },
};

function setup(
  options: {
    workflow?: object | null;
    disabledService?: string;
    subscription?: object | null;
    failStepWrite?: boolean;
  } = {},
) {
  const run: Record<string, unknown> = {};
  const steps: Record<string, Record<string, unknown>> = {};
  const prisma = {
    workflow: {
      findUnique: vi.fn(async () =>
        options.workflow === undefined
          ? {
              id: 'wf_1',
              userId: 'user_1',
              name: 'Daily mail',
              enabled: true,
              user: { disabledAt: null },
              nodes,
            }
          : options.workflow,
      ),
    },
    workflowRun: {
      create: vi.fn(async () => ({ id: 'run_1' })),
      update: vi.fn(async ({ data }: { data: object }) =>
        Object.assign(run, data),
      ),
    },
    runStep: {
      create: vi.fn(async ({ data }: { data: { nodeKey: string } }) => {
        if (options.failStepWrite) throw new Error('database is down');
        steps[data.nodeKey] = { ...data };
      }),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { runId_nodeKey: { nodeKey: string } };
          data: object;
        }) => Object.assign(steps[where.runId_nodeKey.nodeKey], data),
      ),
    },
    service: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
        where.id === options.disabledService
          ? { id: where.id, disabledAt: new Date() }
          : null,
      ),
    },
    serviceSubscription: {
      findUnique: vi.fn(async () =>
        options.subscription === undefined
          ? activeSubscription
          : options.subscription,
      ),
    },
  };
  const db = prisma as unknown as PrismaService;
  const service = new ExecutorService(
    db,
    catalog,
    new ServiceAccess(db, catalog),
  );
  return { service, prisma, run, steps };
}

beforeEach(() => mailRun.mockClear());

it('does nothing for a missing or disabled workflow, or a disabled user', async () => {
  for (const workflow of [
    null,
    {
      id: 'wf_1',
      userId: 'user_1',
      enabled: false,
      user: { disabledAt: null },
      nodes,
    },
    {
      id: 'wf_1',
      userId: 'user_1',
      enabled: true,
      user: { disabledAt: new Date() },
      nodes,
    },
  ]) {
    const { service, prisma } = setup({ workflow });
    await expect(service.run('wf_1', { message: 'hi' })).resolves.toBeNull();
    expect(prisma.workflowRun.create).not.toHaveBeenCalled();
  }
});

it('runs the reactions through the catalog and records the run', async () => {
  const { service, prisma, run, steps } = setup();

  await expect(service.run('wf_1', { message: 'hi' }, 'event_1')).resolves.toBe(
    'run_1',
  );

  // The run keeps its owner and the workflow name, so it outlives the workflow.
  expect(prisma.workflowRun.create).toHaveBeenCalledWith({
    data: {
      workflowId: 'wf_1',
      workflowName: 'Daily mail',
      userId: 'user_1',
      eventId: 'event_1',
    },
  });

  expect(run).toMatchObject({ status: 'SUCCEEDED', error: undefined });
  expect(steps.node_2).toMatchObject({
    status: 'SUCCEEDED',
    input: {
      params: { message: '{{ trigger.message }}' },
      values: { 'trigger.message': 'string(2)' },
    },
    output: { message: 'string(2)' },
  });
  expect(steps.node_3).toMatchObject({
    status: 'SUCCEEDED',
    output: { id: 'string(6)' },
  });
});

it('never writes the content of the event to run_steps', async () => {
  const { service, prisma } = setup();

  await service.run('wf_1', { message: 'Salaire confidentiel de Alice' });

  const written = JSON.stringify([
    prisma.runStep.create.mock.calls,
    prisma.runStep.update.mock.calls,
  ]);
  expect(written).not.toContain('Salaire');
});

it('passes the user token and an abort signal to an oauth2 reaction', async () => {
  const { service, prisma } = setup();

  await service.run('wf_1', { message: 'hi' });

  expect(prisma.serviceSubscription.findUnique).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { userId_serviceId: { userId: 'user_1', serviceId: 'mail' } },
    }),
  );
  const [params, context] = mailRun.mock.calls[0];
  expect(params).toEqual({ to: 'boss@example.com' });
  expect(context.accessToken).toBe('token_123');
  expect(context.signal).toBeInstanceOf(AbortSignal);
});

it('never looks up a subscription for a service without OAuth', async () => {
  const { service, prisma } = setup({
    workflow: {
      id: 'wf_1',
      userId: 'user_1',
      enabled: true,
      user: { disabledAt: null },
      nodes: nodes.slice(0, 2),
    },
  });

  await service.run('wf_1', { message: 'hi' });

  expect(prisma.serviceSubscription.findUnique).not.toHaveBeenCalled();
});

it.each([
  ['no subscription', null],
  ['needs reauth', { ...activeSubscription, status: 'NEEDS_REAUTH' }],
  ['revoked subscription', { ...activeSubscription, status: 'REVOKED' }],
  ['no token', { status: 'ACTIVE', token: null }],
  [
    'revoked token',
    {
      status: 'ACTIVE',
      token: { ...activeSubscription.token, revokedAt: new Date() },
    },
  ],
  [
    'expired token',
    {
      status: 'ACTIVE',
      token: {
        ...activeSubscription.token,
        expiresAt: new Date(Date.now() - 1000),
      },
    },
  ],
])(
  'fails the step when the account is not usable: %s',
  async (_case, subscription) => {
    const { service, run, steps } = setup({ subscription });

    await service.run('wf_1', { message: 'hi' });

    expect(run).toMatchObject({
      status: 'FAILED',
      error: 'node_3: Reconnect your mail account',
    });
    expect(steps.node_2.status).toBe('SUCCEEDED');
    expect(steps.node_3).toMatchObject({
      status: 'FAILED',
      error: 'Reconnect your mail account',
    });
    expect(mailRun).not.toHaveBeenCalled();
  },
);

it('fails the step when the service is disabled by an admin', async () => {
  const { service, run } = setup({ disabledService: 'mail' });

  await service.run('wf_1', { message: 'hi' });

  expect(run).toMatchObject({
    status: 'FAILED',
    error: 'node_3: Service mail is disabled',
  });
  expect(mailRun).not.toHaveBeenCalled();
});

it('marks the run FAILED instead of leaving it RUNNING on an internal error', async () => {
  const { service, run } = setup({ failStepWrite: true });

  await expect(service.run('wf_1', { message: 'hi' })).resolves.toBe('run_1');

  expect(run).toMatchObject({
    status: 'FAILED',
    error: 'Internal error while running the workflow',
  });
});
