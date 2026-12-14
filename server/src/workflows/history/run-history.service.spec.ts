import { vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { RunHistory } from './run-history.service.js';

const t = (iso: string) => new Date(iso);

const runRow = {
  id: 'run_1',
  workflowId: 'wf_1',
  workflowName: 'Daily mail',
  userId: 'user_1',
  status: 'FAILED',
  error: 'node_2: Reconnect your mail account',
  startedAt: t('2026-12-14T10:00:00.000Z'),
  finishedAt: t('2026-12-14T10:00:02.500Z'),
  steps: [
    {
      nodeKey: 'trigger',
      nodeType: 'timer.every_day',
      status: 'SUCCEEDED',
      input: null,
      output: { date: '2026-12-14' },
      error: null,
      startedAt: t('2026-12-14T10:00:00.000Z'),
      finishedAt: t('2026-12-14T10:00:00.010Z'),
    },
    {
      nodeKey: 'node_2',
      nodeType: 'mail.send',
      status: 'FAILED',
      input: { params: { to: 'x' }, values: {} },
      output: null,
      error: 'Reconnect your mail account',
      startedAt: t('2026-12-14T10:00:00.010Z'),
      finishedAt: t('2026-12-14T10:00:02.500Z'),
    },
  ],
};

function setup() {
  const prisma = {
    workflow: { findFirst: vi.fn() },
    workflowRun: { findMany: vi.fn(), findFirst: vi.fn() },
  };
  return {
    prisma,
    history: new RunHistory(prisma as unknown as PrismaService),
  };
}

describe('listRuns', () => {
  it('lists the runs of a workflow of the user, newest first, with their duration', async () => {
    const { prisma, history } = setup();
    prisma.workflow.findFirst.mockResolvedValue({ id: 'wf_1' });
    prisma.workflowRun.findMany.mockResolvedValue([
      {
        id: 'run_2',
        status: 'RUNNING',
        error: null,
        startedAt: t('2026-12-14T11:00:00Z'),
        finishedAt: null,
      },
      {
        id: 'run_1',
        status: 'FAILED',
        error: 'x',
        startedAt: runRow.startedAt,
        finishedAt: runRow.finishedAt,
      },
    ]);

    const runs = await history.listRuns('user_1', 'wf_1');

    expect(prisma.workflow.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'wf_1', userId: 'user_1' } }),
    );
    expect(prisma.workflowRun.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { startedAt: 'desc' }, take: 50 }),
    );
    expect(runs?.map((run) => [run.id, run.durationMs])).toEqual([
      ['run_2', null],
      ['run_1', 2500],
    ]);
  });

  it('returns null for a workflow of another user', async () => {
    const { prisma, history } = setup();
    prisma.workflow.findFirst.mockResolvedValue(null);

    await expect(history.listRuns('user_2', 'wf_1')).resolves.toBeNull();
    expect(prisma.workflowRun.findMany).not.toHaveBeenCalled();
  });
});

describe('getRun', () => {
  it('returns the final status and, for each node, its result, duration and error', async () => {
    const { prisma, history } = setup();
    prisma.workflowRun.findFirst.mockResolvedValue(runRow);

    const run = await history.getRun(
      'user_1',
      'run_1',
      t('2026-12-15T00:00:00Z'),
    );

    expect(prisma.workflowRun.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'run_1', userId: 'user_1' },
      }),
    );
    expect(run).toMatchObject({
      id: 'run_1',
      workflowId: 'wf_1',
      workflowName: 'Daily mail',
      status: 'FAILED',
      error: 'node_2: Reconnect your mail account',
      durationMs: 2500,
      stepsPurged: false,
    });
    expect(
      run?.steps.map((s) => [s.nodeKey, s.status, s.durationMs, s.error]),
    ).toEqual([
      ['trigger', 'SUCCEEDED', 10, null],
      ['node_2', 'FAILED', 2490, 'Reconnect your mail account'],
    ]);
  });

  it('returns null for a run of another user', async () => {
    const { prisma, history } = setup();
    prisma.workflowRun.findFirst.mockResolvedValue(null);

    await expect(history.getRun('user_2', 'run_1')).resolves.toBeNull();
  });

  it('still returns a run of the user after its workflow was deleted', async () => {
    const { prisma, history } = setup();
    prisma.workflowRun.findFirst.mockResolvedValue({
      ...runRow,
      workflowId: null,
    });

    await expect(history.getRun('user_1', 'run_1')).resolves.toMatchObject({
      id: 'run_1',
      workflowId: null,
      workflowName: 'Daily mail',
    });
  });

  it('says when the detail of the nodes was purged by the retention policy', async () => {
    const { prisma, history } = setup();
    prisma.workflowRun.findFirst.mockResolvedValue({ ...runRow, steps: [] });

    const old = await history.getRun(
      'user_1',
      'run_1',
      t('2026-12-30T00:00:00Z'),
    );
    const recent = await history.getRun(
      'user_1',
      'run_1',
      t('2026-12-15T00:00:00Z'),
    );

    expect(old).toMatchObject({ steps: [], stepsPurged: true });
    expect(recent?.stepsPurged).toBe(false);
  });
});
