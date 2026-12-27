import { vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { INTERRUPTED_ERROR, RunRecovery } from './run-recovery.service.js';

const at = (time: string) => new Date(`2026-12-27T${time}Z`);

function setup(runs: unknown[] = []) {
  const calls: string[] = [];
  const prisma = {
    workflowRun: {
      findMany: vi.fn(async () => runs),
      updateMany: vi.fn(() => calls.push('run')),
    },
    runStep: { updateMany: vi.fn(() => calls.push('steps')) },
    $transaction: vi.fn(async () => []),
  };
  return {
    calls,
    prisma,
    recovery: new RunRecovery(prisma as unknown as PrismaService),
  };
}

const interrupted = {
  id: 'run-1',
  startedAt: at('10:00:00'),
  steps: [
    { startedAt: at('10:00:01'), finishedAt: at('10:00:02') },
    { startedAt: at('10:00:03'), finishedAt: null },
  ],
};

it('fails an interrupted run and its current step, dated from its last activity', async () => {
  const { prisma, recovery } = setup([interrupted]);

  await expect(recovery.recover()).resolves.toBe(1);

  const data = {
    status: 'FAILED',
    error: INTERRUPTED_ERROR,
    finishedAt: at('10:00:03'),
  };
  expect(prisma.runStep.updateMany).toHaveBeenCalledWith({
    where: { runId: 'run-1', status: 'RUNNING' },
    data,
  });
  expect(prisma.workflowRun.updateMany).toHaveBeenCalledWith({
    where: { id: 'run-1', status: 'RUNNING' },
    data,
  });
});

it('closes the steps before the run, which the database freezes once finished', async () => {
  const { calls, prisma, recovery } = setup([interrupted]);
  await recovery.recover();
  expect(calls).toEqual(['steps', 'run']);
  expect(prisma.$transaction).toHaveBeenCalledTimes(1);
});

it('uses the start date of a run interrupted before its first step', async () => {
  const { prisma, recovery } = setup([{ ...interrupted, steps: [] }]);
  await recovery.recover();
  expect(prisma.workflowRun.updateMany).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({ finishedAt: at('10:00:00') }),
    }),
  );
});

it('only looks for RUNNING runs: a SUSPENDED run survives a restart', async () => {
  const { prisma, recovery } = setup();
  await expect(recovery.recover()).resolves.toBe(0);
  expect(prisma.workflowRun.findMany).toHaveBeenCalledWith(
    expect.objectContaining({ where: { status: 'RUNNING' } }),
  );
  expect(prisma.$transaction).not.toHaveBeenCalled();
});

it('does not prevent the server from starting when the database fails', async () => {
  const { prisma, recovery } = setup();
  prisma.workflowRun.findMany.mockRejectedValueOnce(
    new Error('database is down'),
  );
  await expect(recovery.recover()).resolves.toBe(0);
});
