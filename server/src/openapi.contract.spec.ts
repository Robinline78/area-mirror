import { INestApplication, ServiceUnavailableException, UnauthorizedException, UnprocessableEntityException, BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import OpenAPIResponseValidator from 'openapi-response-validator';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiExceptionFilter } from './common/filters/api-exception.filter.js';
import { AuthService } from './auth/auth.service.js';
import { HealthService } from './health/health.service.js';
import { AuthController } from './auth/auth.controller.js';
import { HealthController } from './health/health.controller.js';
import { AuthGuard } from './auth/auth.guard.js';
import { AboutController } from './services/about/about.controller.js';
import { ServiceCatalog } from './services/catalog/service-catalog.js';
import { echoService } from './services/examples/echo.service.js';
import { WorkflowsController } from './workflows/workflows.controller.js';
import { WorkflowsService } from './workflows/workflows.service.js';
import { RunHistory } from './workflows/history/run-history.service.js';

describe('OpenAPI response contract', () => {
  let app: INestApplication;
  let document: ReturnType<typeof SwaggerModule.createDocument>;
  const auth = {
    register: vi.fn(),
    confirmEmail: vi.fn(),
    login: vi.fn(),
    getSessionUser: vi.fn(),
    logout: vi.fn(),
  };
  const health = { check: vi.fn() };
  const workflows = { create: vi.fn(), list: vi.fn(), setEnabled: vi.fn() };
  const runHistory = { listRuns: vi.fn(), getRun: vi.fn() };
  const serviceCatalog = new ServiceCatalog([echoService, {
    id: 'test_service',
    name: 'Test service',
    auth: 'none',
    actions: [{
      type: 'test_service.changed',
      name: 'Changed',
      parameters: [{ name: 'field', type: 'string', required: true }],
      outputs: ['value'],
      async poll() { return { events: [] }; },
    }],
    reactions: [],
  }]);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController, HealthController, AboutController, WorkflowsController],
      providers: [
        { provide: AuthService, useValue: auth },
        AuthGuard,
        { provide: HealthService, useValue: health },
        { provide: ServiceCatalog, useValue: serviceCatalog },
        { provide: WorkflowsService, useValue: workflows },
        { provide: RunHistory, useValue: runHistory },
      ],
    })
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new ApiExceptionFilter());
    const config = new DocumentBuilder().setTitle('Contract test').setVersion('1').build();
    document = SwaggerModule.createDocument(app, config);
    await app.init();
  });

  afterAll(async () => app?.close());

  function assertContract(path: string, method: 'get' | 'post' | 'patch', status: number, body: unknown) {
    const operation = document.paths[path]?.[method];
    expect(operation, `Missing OpenAPI operation ${method.toUpperCase()} ${path}`).toBeDefined();
    const responses = operation!.responses as Record<string, { content?: Record<string, { schema: object }> }>;
    const schemas: Record<string, { schema: object }> = {};
    for (const [code, response] of Object.entries(responses)) {
      const schema = response.content?.['application/json']?.schema;
      if (schema) schemas[code] = { schema };
    }
    const components = structuredClone(document.components ?? {});
    for (const schema of Object.values(components.schemas ?? {})) {
      if (schema && typeof schema === 'object' && 'properties' in schema) {
        schema.additionalProperties = false;
      }
    }
    const validator = new OpenAPIResponseValidator({
      responses: schemas as never,
      components: components as never,
    });
    const validation = validator.validateResponse(String(status), body);
    expect(validation, `${method.toUpperCase()} ${path} ${status} violates OpenAPI: ${JSON.stringify(validation)}`).toBeUndefined();
  }

  it('validates health success and database failure responses', async () => {
    health.check.mockResolvedValueOnce({ status: 'ok', database: 'ok' });
    const ok = await request(app.getHttpServer()).get('/health').expect(200);
    assertContract('/health', 'get', ok.status, ok.body);

    health.check.mockRejectedValueOnce(new ServiceUnavailableException('database unavailable'));
    const failed = await request(app.getHttpServer()).get('/health').expect(503);
    assertContract('/health', 'get', failed.status, failed.body);
  });

  it('validates registration success and documented validation error', async () => {
    auth.register.mockResolvedValueOnce({ message: 'Confirmation sent' });
    const ok = await request(app.getHttpServer()).post('/auth/register').send({ email: 'a@b.com', password: 'a-long-password' }).expect(202);
    assertContract('/auth/register', 'post', ok.status, ok.body);

    auth.register.mockRejectedValueOnce(new UnprocessableEntityException('Invalid registration'));
    const failed = await request(app.getHttpServer()).post('/auth/register').send({}).expect(422);
    assertContract('/auth/register', 'post', failed.status, failed.body);
  });

  it('validates email confirmation success, invalid token and malformed token responses', async () => {
    auth.confirmEmail.mockResolvedValueOnce({ message: 'Account confirmed' });
    const ok = await request(app.getHttpServer()).post('/auth/confirm-email').send({ token: 'valid-token' }).expect(200);
    assertContract('/auth/confirm-email', 'post', ok.status, ok.body);

    auth.confirmEmail.mockRejectedValueOnce(new BadRequestException('Invalid token'));
    const invalid = await request(app.getHttpServer()).post('/auth/confirm-email').send({ token: 'bad-token' }).expect(400);
    assertContract('/auth/confirm-email', 'post', invalid.status, invalid.body);

    auth.confirmEmail.mockRejectedValueOnce(new UnprocessableEntityException('Malformed token'));
    const malformed = await request(app.getHttpServer()).post('/auth/confirm-email').send({}).expect(422);
    assertContract('/auth/confirm-email', 'post', malformed.status, malformed.body);
  });

  it('validates login success, unauthorized and malformed request responses', async () => {
    auth.login.mockResolvedValueOnce({ sessionToken: 'opaque', tokenType: 'Bearer', expiresIn: 604800, user: { id: 'user-id', email: 'a@b.com' } });
    const ok = await request(app.getHttpServer()).post('/auth/login').send({ email: 'a@b.com', password: 'password' }).expect(200);
    assertContract('/auth/login', 'post', ok.status, ok.body);

    auth.login.mockRejectedValueOnce(new UnauthorizedException('Invalid credentials'));
    const unauthorized = await request(app.getHttpServer()).post('/auth/login').send({ email: 'a@b.com', password: 'wrong' }).expect(401);
    assertContract('/auth/login', 'post', unauthorized.status, unauthorized.body);

    auth.login.mockRejectedValueOnce(new UnprocessableEntityException('Invalid request'));
    const malformed = await request(app.getHttpServer()).post('/auth/login').send({}).expect(422);
    assertContract('/auth/login', 'post', malformed.status, malformed.body);
  });

  it('refuses unauthenticated access to the protected route and accepts a valid session', async () => {
    const anonymous = await request(app.getHttpServer()).get('/auth/me').expect(401);
    assertContract('/auth/me', 'get', anonymous.status, anonymous.body);

    auth.getSessionUser.mockResolvedValueOnce({ id: 'user-id', email: 'a@b.com' });
    const authenticated = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${'a'.repeat(43)}`)
      .expect(200);
    assertContract('/auth/me', 'get', authenticated.status, authenticated.body);
    expect(auth.getSessionUser).toHaveBeenCalledWith('a'.repeat(43));
  });

  it('requires a valid session to logout and revokes that session', async () => {
    await request(app.getHttpServer()).post('/auth/logout').expect(401);
    auth.getSessionUser.mockResolvedValueOnce({ id: 'user-id', email: 'a@b.com' });
    auth.logout.mockResolvedValueOnce(undefined);
    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${'b'.repeat(43)}`)
      .expect(204);
    expect(auth.logout).toHaveBeenCalledWith('b'.repeat(43));
  });

  it('serves a versioned about.json generated from registered services', async () => {
    const result = await request(app.getHttpServer()).get('/about.json').expect(200);
    assertContract('/about.json', 'get', result.status, result.body);
    expect(result.body.schemaVersion).toBe('1.0.0');
    expect(result.body.services).toContainEqual(expect.objectContaining({
      id: 'test_service',
      actions: [expect.objectContaining({
        kind: 'trigger',
        type: 'test_service.changed',
        parameters: [expect.objectContaining({ name: 'field', type: 'string', required: true })],
        outputs: ['value'],
      })],
    }));
  });

  it('documents workflow activation and execution history, including node outcomes', async () => {
    expect(document.paths['/workflows/{id}/enabled']?.patch).toBeDefined();
    expect(document.paths['/workflows/{id}/runs']?.get).toBeDefined();
    expect(document.paths['/workflows/{id}/runs/{runId}']?.get).toBeDefined();

    auth.getSessionUser.mockResolvedValue({ id: 'user-id', email: 'a@b.com' });
    workflows.setEnabled.mockResolvedValueOnce({
      id: 'workflow-id', name: 'Daily', enabled: false,
      createdAt: new Date('2026-12-14T10:00:00Z'),
      updatedAt: new Date('2026-12-14T10:00:00Z'),
      nodes: [],
    });
    const disabled = await request(app.getHttpServer())
      .patch('/workflows/workflow-id/enabled')
      .set('Authorization', `Bearer ${'c'.repeat(43)}`)
      .send({ enabled: false })
      .expect(200);
    assertContract('/workflows/{id}/enabled', 'patch', disabled.status, disabled.body);

    runHistory.listRuns.mockResolvedValueOnce([{
      id: 'run-id', status: 'FAILED', error: 'node_1: failed',
      startedAt: '2026-12-13T10:00:00.000Z', finishedAt: '2026-12-13T10:00:01.000Z', durationMs: 1000,
    }]);
    const runs = await request(app.getHttpServer())
      .get('/workflows/workflow-id/runs')
      .set('Authorization', `Bearer ${'c'.repeat(43)}`)
      .expect(200);
    assertContract('/workflows/{id}/runs', 'get', runs.status, runs.body);

    runHistory.getRun.mockResolvedValueOnce({
      workflowId: 'workflow-id', workflowName: 'Daily mail', id: 'run-id', status: 'FAILED', error: null,
      startedAt: '2026-12-13T10:00:00.000Z', finishedAt: '2026-12-13T10:00:01.000Z', durationMs: 1000,
      stepsPurged: false,
      steps: [{
        nodeKey: 'reaction', nodeType: 'echo.repeat_message', status: 'SUCCEEDED',
        input: {}, output: { message: 'ok' }, error: null,
        startedAt: '2026-12-13T10:00:00.000Z', finishedAt: '2026-12-13T10:00:01.000Z', durationMs: 1000,
      }],
    });
    const detail = await request(app.getHttpServer())
      .get('/workflows/workflow-id/runs/run-id')
      .set('Authorization', `Bearer ${'c'.repeat(43)}`)
      .expect(200);
    assertContract('/workflows/{id}/runs/{runId}', 'get', detail.status, detail.body);
    expect(detail.body.steps[0]).toMatchObject({ nodeKey: 'reaction', output: { message: 'ok' } });
  });

  it('serves authenticated workflow routes and documents structured validation errors', async () => {
    expect(document.paths['/workflows']).toHaveProperty('get');
    expect(document.paths['/workflows']).toHaveProperty('post');
    auth.getSessionUser.mockResolvedValue({ id: 'user-id', email: 'a@b.com' });
    workflows.list.mockResolvedValueOnce([{
      id: 'workflow-id', name: 'Daily', enabled: false, createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(), nodes: [],
    }]);

    const listed = await request(app.getHttpServer())
      .get('/workflows')
      .set('Authorization', `Bearer ${'c'.repeat(43)}`)
      .expect(200);
    assertContract('/workflows', 'get', listed.status, listed.body);
    expect(workflows.list).toHaveBeenCalledWith('user-id');

    workflows.create.mockRejectedValueOnce(new BadRequestException({
      message: 'Workflow is invalid',
      errors: [{ rule: 'unknown_param', nodeKey: 'node_3', message: 'Unknown parameter "x"' }],
    }));
    const invalid = await request(app.getHttpServer())
      .post('/workflows')
      .set('Authorization', `Bearer ${'c'.repeat(43)}`)
      .send({ name: 'Daily', nodes: [] })
      .expect(400);
    assertContract('/workflows', 'post', invalid.status, invalid.body);
    expect(invalid.body.errors).toEqual([
      { rule: 'unknown_param', nodeKey: 'node_3', message: 'Unknown parameter "x"' },
    ]);
  });
});
