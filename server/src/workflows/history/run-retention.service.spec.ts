import { vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { RunRetention, retentionCutoff } from './run-retention.service.js';

function setup() {
  const prisma = {
    runStep: { deleteMany: vi.fn(async () => ({ count: 4 })) },
    workflowRun: {
      update: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
  };
  return {
    prisma,
    retention: new RunRetention(prisma as unknown as PrismaService),
  };
}

const env = { ...process.env };
afterEach(() => {
  process.env = { ...env };
  vi.useRealTimers();
});

it('deletes only the steps of runs finished more than 7 days ago', async () => {
  const { prisma, retention } = setup();

  await expect(retention.purge(new Date('2026-12-14T12:00:00Z'))).resolves.toBe(
    4,
  );

  expect(prisma.runStep.deleteMany).toHaveBeenCalledWith({
    where: {
      run: {
        finishedAt: { lt: new Date('2026-12-07T12:00:00Z') },
        status: { notIn: ['RUNNING', 'SUSPENDED'] },
      },
    },
  });
});

it('never modifies nor deletes the runs themselves (the metrics source)', async () => {
  const { prisma, retention } = setup();

  await retention.purge();

  for (const method of Object.values(prisma.workflowRun)) {
    expect(method).not.toHaveBeenCalled();
  }
});

it('uses RUN_RETENTION_DAYS, and falls back to 7 days on an invalid value', () => {
  const now = new Date('2026-12-14T12:00:00Z');
  process.env.RUN_RETENTION_DAYS = '30';
  expect(retentionCutoff(now)).toEqual(new Date('2026-11-14T12:00:00Z'));
  for (const invalid of ['0', '-3', 'abc']) {
    process.env.RUN_RETENTION_DAYS = invalid;
    expect(retentionCutoff(now)).toEqual(new Date('2026-12-07T12:00:00Z'));
  }
});

it('survives a database error', async () => {
  const { prisma, retention } = setup();
  prisma.runStep.deleteMany.mockRejectedValueOnce(
    new Error('database is down'),
  );

  await expect(retention.purge()).resolves.toBe(0);
});

it('purges at startup then every hour, but not during tests', async () => {
  vi.useFakeTimers();
  const { retention } = setup();
  const purge = vi.spyOn(retention, 'purge');

  retention.onApplicationBootstrap();
  await vi.advanceTimersByTimeAsync(3 * 60 * 60 * 1000);
  expect(purge).not.toHaveBeenCalled();

  process.env.NODE_ENV = 'production';
  retention.onApplicationBootstrap();
  await vi.advanceTimersByTimeAsync(2 * 60 * 60 * 1000 + 1000);
  expect(purge).toHaveBeenCalledTimes(3);

  retention.onModuleDestroy();
  await vi.advanceTimersByTimeAsync(5 * 60 * 60 * 1000);
  expect(purge).toHaveBeenCalledTimes(3);
});
