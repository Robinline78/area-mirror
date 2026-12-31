import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { ApiExceptionFilter } from '../common/filters/api-exception.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MetricsModule } from './metrics.module.js';
import {
  DURATION_BUCKETS,
  formatRunMetrics,
  type RunTotals,
} from './run-metrics.js';

/** Totals of runs that all last `seconds`. */
function runs(status: string, count: number, seconds = 0): RunTotals {
  return {
    status,
    count,
    seconds: count * seconds,
    buckets: DURATION_BUCKETS.map((limit) => (seconds <= limit ? count : 0)),
  };
}

describe('formatRunMetrics', () => {
  it('publishes the run count by status, with 0 for an unused status', () => {
    const text = formatRunMetrics([
      runs('SUCCEEDED', 6),
      runs('FAILED', 2),
      runs('SUSPENDED', 1),
    ]);

    expect(text).toContain('area_workflow_runs_total{status="succeeded"} 6\n');
    expect(text).toContain('area_workflow_runs_total{status="failed"} 2\n');
    expect(text).toContain('area_workflow_runs_total{status="rejected"} 0\n');
    expect(text).toContain('area_workflow_runs_active{status="running"} 0\n');
    expect(text).toContain('area_workflow_runs_active{status="suspended"} 1\n');
  });

  it('does not count a rejected or unfinished run in the failure ratio', () => {
    const text = formatRunMetrics([
      runs('SUCCEEDED', 6),
      runs('FAILED', 2),
      runs('REJECTED', 5),
      runs('RUNNING', 5),
    ]);
    expect(text).toContain('area_workflow_runs_failure_ratio 0.25\n');
  });

  it('publishes NaN instead of a misleading 0 % without any run', () => {
    expect(formatRunMetrics([])).toContain(
      'area_workflow_runs_failure_ratio NaN\n',
    );
  });

  it('publishes a cumulative duration histogram of the finished runs only', () => {
    const text = formatRunMetrics([
      runs('SUCCEEDED', 3, 0.2),
      runs('FAILED', 1, 400),
      runs('RUNNING', 9),
    ]);
    const duration = 'area_workflow_run_duration_seconds';

    expect(text).toContain(`${duration}_bucket{le="0.1"} 0\n`);
    expect(text).toContain(`${duration}_bucket{le="0.25"} 3\n`);
    expect(text).toContain(`${duration}_bucket{le="300"} 3\n`);
    expect(text).toContain(`${duration}_bucket{le="+Inf"} 4\n`);
    expect(text).toContain(`${duration}_count 4\n`);
    expect(Number(/_sum (\S+)/.exec(text)?.[1])).toBeCloseTo(400.6);
  });
});

describe('GET /metrics', () => {
  const env = { ...process.env };
  const queryRaw = vi.fn();
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [MetricsModule],
    })
      .useMocker((token) =>
        token === PrismaService ? { $queryRaw: queryRaw } : undefined,
      )
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
  });

  beforeEach(() => {
    process.env.METRICS_TOKEN = 'metrics-secret';
    queryRaw.mockReset().mockResolvedValue([runs('SUCCEEDED', 1)]);
  });

  afterAll(async () => {
    process.env = env;
    await app?.close();
  });

  const read = (authorization?: string) => {
    const call = request(app.getHttpServer()).get('/metrics');
    return authorization ? call.set('Authorization', authorization) : call;
  };

  it('answers in the Prometheus text format with the token', async () => {
    const response = await read('Bearer metrics-secret').expect(200);
    expect(response.headers['content-type']).toContain('text/plain');
    expect(response.headers['content-type']).toContain('version=0.0.4');
    expect(response.text).toContain(
      'area_workflow_runs_total{status="succeeded"} 1',
    );
  });

  it.each([undefined, 'Bearer wrong', 'Basic metrics-secret'])(
    'refuses "%s" without reading the database',
    async (authorization) => {
      await read(authorization).expect(401);
      expect(queryRaw).not.toHaveBeenCalled();
    },
  );

  it('is disabled, not public, when no token is configured', async () => {
    process.env.METRICS_TOKEN = '';
    await read('Bearer metrics-secret').expect(404);
    await read().expect(404);
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it('does not expose the database error', async () => {
    queryRaw.mockRejectedValueOnce(
      new Error('connect postgresql://area:secret@db'),
    );
    const response = await read('Bearer metrics-secret').expect(500);
    expect(response.text).not.toContain('secret@db');
  });
});
