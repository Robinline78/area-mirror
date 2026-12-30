import { vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { ServiceCatalog } from '../../services/catalog/service-catalog.js';
import type {
  DetectedEvent,
  PollResult,
} from '../../services/catalog/service-definition.js';
import { timerService } from '../../services/timer/timer.service.js';
import type { ExecutorService } from '../executor.service.js';
import { ServiceAccess } from '../service-access.service.js';
import { HookPoller } from './hook-poller.service.js';

// Service de test : son poll renvoie ce que le test a préparé.
let nextPoll: (cursor?: string) => Promise<PollResult>;
const event = (id: string): DetectedEvent => ({
  id,
  payload: { title: `item ${id}` },
});

const catalog = new ServiceCatalog([
  timerService,
  {
    id: 'feed',
    name: 'Feed',
    auth: 'none',
    actions: [
      {
        type: 'feed.new_item',
        name: 'New item',
        parameters: [],
        outputs: ['title'],
        poll: (_params, context) => nextPoll(context.cursor),
      },
    ],
    reactions: [],
  },
  {
    id: 'mail',
    name: 'Mail',
    auth: 'oauth2',
    actions: [
      {
        type: 'mail.new_mail',
        name: 'New mail',
        parameters: [],
        outputs: ['subject'],
        poll: async () => ({ events: [] }),
      },
    ],
    reactions: [
      {
        type: 'mail.send_mail',
        name: 'Send a mail',
        parameters: [],
        outputs: [],
        run: async () => ({}),
      },
    ],
  },
]);

interface FakeWorkflow {
  id: string;
  enabled?: boolean;
  trigger?: { type: string; params: unknown };
  reactions?: string[];
  userDisabled?: boolean;
}

/** Base en mémoire : la contrainte UNIQUE(hookId, externalEventId) est simulée par un Set. */
function setup(
  workflows: FakeWorkflow[],
  options: { disabledService?: string } = {},
) {
  const hooks = new Map<
    string,
    { id: string; cursor: string | null; lastPolledAt: Date | null }
  >();
  const seen = new Set<string>();
  const prisma = {
    workflow: {
      findMany: vi.fn(async ({ where }: { where: object }) =>
        workflows
          .filter((w) => w.enabled !== false)
          .filter((w) => !('user' in where) || !w.userDisabled)
          .map((w) => ({
            id: w.id,
            userId: 'user_1',
            nodes: [
              // Le trigger n'est pas forcément la première ligne rendue par la base.
              ...(w.reactions ?? []).map((type) => ({
                kind: 'REACTION',
                type,
                params: {},
              })),
              ...(w.trigger ? [{ kind: 'TRIGGER', ...w.trigger }] : []),
            ],
            hook: hooks.get(w.id) ?? null,
          })),
      ),
    },
    hook: {
      upsert: vi.fn(async ({ where }: { where: { workflowId: string } }) => {
        if (!hooks.has(where.workflowId)) {
          hooks.set(where.workflowId, {
            id: `hook_${where.workflowId}`,
            cursor: null,
            lastPolledAt: null,
          });
        }
        return hooks.get(where.workflowId);
      }),
      update: vi.fn(
        async ({ where, data }: { where: { id: string }; data: object }) => {
          const hook = [...hooks.values()].find((h) => h.id === where.id);
          return Object.assign(hook!, data);
        },
      ),
    },
    hookEvent: {
      create: vi.fn(
        async ({
          data,
        }: {
          data: { hookId: string; externalEventId: string };
        }) => {
          const key = `${data.hookId}|${data.externalEventId}`;
          if (seen.has(key))
            throw Object.assign(new Error('Unique constraint failed'), {
              code: 'P2002',
            });
          seen.add(key);
          return { id: `event_${seen.size}` };
        },
      ),
    },
    service: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
        where.id === options.disabledService
          ? { id: where.id, disabledAt: new Date() }
          : null,
      ),
      findMany: vi.fn(async () =>
        options.disabledService ? [{ id: options.disabledService }] : [],
      ),
    },
    serviceSubscription: { findUnique: vi.fn(async () => null) },
  };
  const executor = {
    run: vi.fn(
      async (_workflowId: string, _payload: object, _eventId?: string) =>
        'run_1',
    ),
  };
  const db = prisma as unknown as PrismaService;
  const poller = new HookPoller(
    db,
    catalog,
    new ServiceAccess(db, catalog),
    executor as unknown as ExecutorService,
  );
  return { poller, prisma, executor, hooks };
}

const feed = (id = 'wf_1'): FakeWorkflow => ({
  id,
  trigger: { type: 'feed.new_item', params: {} },
});

beforeEach(() => {
  nextPoll = async () => ({ events: [event('a')], cursor: 'c1' });
});

describe('first poll', () => {
  it('creates the hook and records the cursor without running anything', async () => {
    const { poller, prisma, executor, hooks } = setup([feed()]);

    await poller.tick(new Date('2026-12-14T10:00:00Z'));

    expect(hooks.get('wf_1')).toEqual({
      id: 'hook_wf_1',
      cursor: 'c1',
      lastPolledAt: new Date('2026-12-14T10:00:00Z'),
    });
    expect(prisma.hookEvent.create).not.toHaveBeenCalled();
    expect(executor.run).not.toHaveBeenCalled();
  });
});

describe('new events', () => {
  it('records each new event and runs the workflow with its payload', async () => {
    const { poller, executor, hooks } = setup([feed()]);
    await poller.tick();
    nextPoll = async () => ({ events: [event('b'), event('c')], cursor: 'c2' });

    await poller.tick();

    expect(executor.run.mock.calls).toEqual([
      ['wf_1', { title: 'item b' }, 'event_1'],
      ['wf_1', { title: 'item c' }, 'event_2'],
    ]);
    expect(hooks.get('wf_1')?.cursor).toBe('c2');
  });

  it('gives the previous cursor back to the service', async () => {
    const { poller } = setup([feed()]);
    const cursors: (string | undefined)[] = [];
    nextPoll = async (cursor) => {
      cursors.push(cursor);
      return { events: [], cursor: `after_${cursors.length}` };
    };

    await poller.tick();
    await poller.tick();

    expect(cursors).toEqual([undefined, 'after_1']);
  });

  it('keeps the cursor when the service returns none', async () => {
    const { poller, hooks } = setup([feed()]);
    await poller.tick();
    nextPoll = async () => ({ events: [] });

    await poller.tick();

    expect(hooks.get('wf_1')?.cursor).toBe('c1');
  });
});

describe('deduplication', () => {
  it('never runs the same event twice, even when the service sends it again', async () => {
    const { poller, executor, prisma } = setup([feed()]);
    await poller.tick();
    nextPoll = async () => ({ events: [event('b')], cursor: 'c1' }); // le service renvoie b à chaque poll

    await poller.tick();
    await poller.tick();
    await poller.tick();

    expect(prisma.hookEvent.create).toHaveBeenCalledTimes(3);
    expect(executor.run).toHaveBeenCalledTimes(1);
  });

  it('dedups per hook: the same id on two workflows runs both', async () => {
    const { poller, executor } = setup([feed('wf_1'), feed('wf_2')]);
    await poller.tick();
    nextPoll = async () => ({ events: [event('b')], cursor: 'c2' });

    await poller.tick();

    expect(executor.run.mock.calls.map(([workflowId]) => workflowId)).toEqual([
      'wf_1',
      'wf_2',
    ]);
  });

  it('rethrows any other database error', async () => {
    const { poller, prisma, executor, hooks } = setup([feed()]);
    await poller.tick();
    prisma.hookEvent.create.mockRejectedValueOnce(new Error('connection lost'));
    nextPoll = async () => ({ events: [event('b')], cursor: 'c2' });

    await poller.tick();

    expect(executor.run).not.toHaveBeenCalled();
    expect(hooks.get('wf_1')?.cursor).toBe('c1'); // le tour est abandonné pour ce hook
  });
});

describe('failures stay isolated', () => {
  it('a failing poll does not stop the other workflows nor move its cursor', async () => {
    const { poller, executor, hooks } = setup([
      {
        id: 'wf_bad',
        trigger: { type: 'timer.every_day', params: { time: '25:00' } },
      },
      feed('wf_good'),
    ]);
    await poller.tick();
    nextPoll = async () => ({ events: [event('b')], cursor: 'c2' });

    await poller.tick();

    expect(executor.run).toHaveBeenCalledWith(
      'wf_good',
      { title: 'item b' },
      'event_1',
    );
    expect(hooks.get('wf_bad')?.lastPolledAt).toBeNull();
  });

  it('does not poll a service disabled by an admin', async () => {
    const poll = vi.fn(async () => ({ events: [] }));
    nextPoll = poll;
    const { poller, hooks } = setup([feed()], { disabledService: 'feed' });

    await poller.tick();

    expect(poll).not.toHaveBeenCalled();
    expect(hooks.has('wf_1')).toBe(false);
  });

  it('does not poll when only a reaction uses a service disabled by an admin', async () => {
    const poll = vi.fn(async () => ({ events: [event('b')] }));
    nextPoll = poll;
    const paused = { ...feed('wf_paused'), reactions: ['mail.send_mail'] };
    const { poller, hooks } = setup([paused, feed('wf_free')], {
      disabledService: 'mail',
    });

    await poller.tick();

    expect(poll).toHaveBeenCalledTimes(1);
    expect(hooks.has('wf_paused')).toBe(false);
    expect(hooks.get('wf_free')?.lastPolledAt).toBeInstanceOf(Date);
  });

  it('does not poll the workflows of a disabled user', async () => {
    const { poller, prisma } = setup([{ ...feed(), userDisabled: true }]);

    await poller.tick();

    expect(prisma.hook.upsert).not.toHaveBeenCalled();
  });

  it('does not poll an oauth2 trigger whose account is not connected', async () => {
    const { poller, hooks } = setup([
      { id: 'wf_1', trigger: { type: 'mail.new_mail', params: {} } },
    ]);

    await poller.tick();

    expect(hooks.get('wf_1')?.lastPolledAt).toBeNull();
  });

  it('survives a database outage while loading workflows', async () => {
    const { poller, prisma } = setup([feed()]);
    prisma.workflow.findMany.mockRejectedValueOnce(
      new Error('database is down'),
    );

    await expect(poller.tick()).resolves.toBeUndefined();
  });
});

it('skips disabled workflows and workflows without trigger', async () => {
  const { poller, prisma } = setup([
    { id: 'wf_off', enabled: false, trigger: feed().trigger },
    { id: 'wf_empty' },
  ]);

  await poller.tick();

  expect(prisma.hook.upsert).not.toHaveBeenCalled();
});

describe('with the Timer service', () => {
  it('fires once per interval, then never again for the same slot', async () => {
    const { poller, executor } = setup([
      {
        id: 'wf_timer',
        trigger: { type: 'timer.every_interval', params: { minutes: 15 } },
      },
    ]);

    await poller.tick(new Date('2026-12-14T10:00:00Z')); // premier poll : rien
    await poller.tick(new Date('2026-12-14T10:05:00Z')); // même créneau : rien
    await poller.tick(new Date('2026-12-14T10:15:30Z')); // nouveau créneau : 1 run
    await poller.tick(new Date('2026-12-14T10:16:00Z')); // même créneau : rien

    expect(executor.run).toHaveBeenCalledTimes(1);
    expect(executor.run).toHaveBeenCalledWith(
      'wf_timer',
      {
        firedAt: '2026-12-14T10:15:30.000Z',
        date: '2026-12-14',
        time: '11:15',
      },
      'event_1',
    );
  });
});

describe('scheduling', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
    vi.useRealTimers();
  });

  it('does not start during tests', () => {
    vi.useFakeTimers();
    const { poller } = setup([]);
    const tick = vi.spyOn(poller, 'tick');

    poller.onApplicationBootstrap();
    vi.advanceTimersByTime(60_000);

    expect(tick).not.toHaveBeenCalled();
  });

  it('ticks at the configured interval, never overlapping, until stopped', async () => {
    vi.useFakeTimers();
    process.env.NODE_ENV = 'production';
    process.env.HOOK_POLL_INTERVAL_MS = '1000';
    const { poller } = setup([]);
    const tick = vi.spyOn(poller, 'tick');

    poller.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(3_500);
    expect(tick).toHaveBeenCalledTimes(3);

    poller.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(tick).toHaveBeenCalledTimes(3);
  });

  it('can be turned off with an interval of 0', () => {
    vi.useFakeTimers();
    process.env.NODE_ENV = 'production';
    process.env.HOOK_POLL_INTERVAL_MS = '0';
    const { poller } = setup([]);
    const tick = vi.spyOn(poller, 'tick');

    poller.onApplicationBootstrap();
    vi.advanceTimersByTime(60_000);

    expect(tick).not.toHaveBeenCalled();
  });
});
