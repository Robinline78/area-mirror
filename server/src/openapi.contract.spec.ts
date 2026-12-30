import { ForbiddenException, INestApplication, ServiceUnavailableException, UnauthorizedException, UnprocessableEntityException, BadRequestException } from '@nestjs/common';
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
import { AdminController } from './admin/admin.controller.js';
import { AdminLogService } from './admin/admin-log.service.js';
import { AdminServicesService } from './admin/admin-services.service.js';
import { AdminUsersService } from './admin/admin-users.service.js';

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
  const adminUsers = { list: vi.fn(), get: vi.fn(), setEnabled: vi.fn(), workflows: vi.fn() };
  const adminServices = { list: vi.fn(), setEnabled: vi.fn() };
  const adminLog = { list: vi.fn() };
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
      controllers: [AuthController, HealthController, AboutController, WorkflowsController, AdminController],
      providers: [
        { provide: AuthService, useValue: auth },
        AuthGuard,
        { provide: HealthService, useValue: health },
        { provide: ServiceCatalog, useValue: serviceCatalog },
        { provide: WorkflowsService, useValue: workflows },
        { provide: RunHistory, useValue: runHistory },
        { provide: AdminUsersService, useValue: adminUsers },
        { provide: AdminServicesService, useValue: adminServices },
        { provide: AdminLogService, useValue: adminLog },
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
    auth.login.mockResolvedValueOnce({ sessionToken: 'opaque', tokenType: 'Bearer', expiresIn: 604800, user: { id: 'user-id', email: 'a@b.com', role: 'USER' } });
    const ok = await request(app.getHttpServer()).post('/auth/login').send({ email: 'a@b.com', password: 'password' }).expect(200);
    assertContract('/auth/login', 'post', ok.status, ok.body);

    auth.login.mockRejectedValueOnce(new UnauthorizedException('Invalid credentials'));
    const unauthorized = await request(app.getHttpServer()).post('/auth/login').send({ email: 'a@b.com', password: 'wrong' }).expect(401);
    assertContract('/auth/login', 'post', unauthorized.status, unauthorized.body);

    auth.login.mockRejectedValueOnce(new ForbiddenException('This account has been disabled'));
    const disabled = await request(app.getHttpServer()).post('/auth/login').send({ email: 'a@b.com', password: 'password' }).expect(403);
    assertContract('/auth/login', 'post', disabled.status, disabled.body);

    auth.login.mockRejectedValueOnce(new UnprocessableEntityException('Invalid request'));
    const malformed = await request(app.getHttpServer()).post('/auth/login').send({}).expect(422);
    assertContract('/auth/login', 'post', malformed.status, malformed.body);
  });

  it('refuses unauthenticated access to the protected route and accepts a valid session', async () => {
    const anonymous = await request(app.getHttpServer()).get('/auth/me').expect(401);
    assertContract('/auth/me', 'get', anonymous.status, anonymous.body);

    auth.getSessionUser.mockResolvedValueOnce({ id: 'user-id', email: 'a@b.com', role: 'USER' });
    const authenticated = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${'a'.repeat(43)}`)
      .expect(200);
    assertContract('/auth/me', 'get', authenticated.status, authenticated.body);
    expect(auth.getSessionUser).toHaveBeenCalledWith('a'.repeat(43));
  });

  it('requires a valid session to logout and revokes that session', async () => {
    await request(app.getHttpServer()).post('/auth/logout').expect(401);
    auth.getSessionUser.mockResolvedValueOnce({ id: 'user-id', email: 'a@b.com', role: 'USER' });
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

    auth.getSessionUser.mockResolvedValue({ id: 'user-id', email: 'a@b.com', role: 'USER' });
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
    auth.getSessionUser.mockResolvedValue({ id: 'user-id', email: 'a@b.com', role: 'USER' });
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

  describe('admin space', () => {
    const date = '2026-12-30T10:00:00.000Z';
    const user = {
      id: 'u1', email: 'user@b.com', role: 'USER', createdAt: date, confirmedAt: date, disabledAt: null, workflowCount: 1,
    };
    const detail = { ...user, disabledAt: date, subscriptions: [{ serviceId: 'github', status: 'ACTIVE', createdAt: date }] };
    const service = {
      id: 'github', name: 'GitHub', auth: 'oauth2', disabledAt: date, disabledBy: 'admin@b.com', activeWorkflows: 2, connectedAccounts: 1,
    };
    const run = { id: 'r1', status: 'SUCCEEDED', error: null, startedAt: date, finishedAt: date, durationMs: 0 };
    const send = (method: 'get' | 'patch', url: string, body?: object) => {
      const call = request(app.getHttpServer())[method](url).set('Authorization', `Bearer ${'d'.repeat(43)}`);
      return body ? call.send(body) : call;
    };
    const asRole = (role: 'USER' | 'ADMIN') =>
      auth.getSessionUser.mockResolvedValue({ id: 'admin-id', email: 'admin@b.com', role });

    const routes = [
      ['get', '/admin/users', '/admin/users'],
      ['get', '/admin/users/u1', '/admin/users/{id}'],
      ['patch', '/admin/users/u1/enabled', '/admin/users/{id}/enabled'],
      ['get', '/admin/users/u1/workflows', '/admin/users/{id}/workflows'],
      ['get', '/admin/users/u1/workflows/w1/runs', '/admin/users/{id}/workflows/{workflowId}/runs'],
      ['get', '/admin/users/u1/workflows/w1/runs/r1', '/admin/users/{id}/workflows/{workflowId}/runs/{runId}'],
      ['get', '/admin/services', '/admin/services'],
      ['patch', '/admin/services/github/enabled', '/admin/services/{id}/enabled'],
      ['get', '/admin/log', '/admin/log'],
    ] as const;

    it('lists every admin route in the access test below', () => {
      const documented = Object.entries(document.paths)
        .filter(([path]) => path.startsWith('/admin'))
        .flatMap(([path, operations]) => Object.keys(operations).map((method) => `${method} ${path}`));
      expect(routes.map(([method, , path]) => `${method} ${path}`).sort()).toEqual(documented.sort());
    });

    it.each(routes)('refuses %s %s without a session, and to a regular user', async (method, url, path) => {
      const anonymous = await request(app.getHttpServer())[method](url).expect(401);
      assertContract(path, method, anonymous.status, anonymous.body);

      asRole('USER');
      const refused = await send(method, url, method === 'patch' ? { enabled: false } : undefined).expect(403);
      assertContract(path, method, refused.status, refused.body);
      for (const mock of [adminUsers, adminServices, adminLog].flatMap((group) => Object.values(group))) {
        expect(mock).not.toHaveBeenCalled();
      }
    });

    it('answers an administrator as documented', async () => {
      asRole('ADMIN');
      adminUsers.list.mockResolvedValueOnce({ total: 1, users: [user] });
      adminUsers.get.mockResolvedValueOnce(detail);
      adminUsers.setEnabled.mockResolvedValueOnce(detail);
      adminUsers.workflows.mockResolvedValueOnce([{
        id: 'w1', name: 'Daily', enabled: true, createdAt: date, updatedAt: date,
        nodes: [{ key: 'trigger', kind: 'TRIGGER', type: 'timer.every_day', branch: 'MAIN', position: 0, params: { time: '09:00' } }],
      }]);
      runHistory.listRuns.mockResolvedValueOnce([run]);
      runHistory.getRun.mockResolvedValueOnce({ ...run, workflowId: 'w1', workflowName: 'Daily', stepsPurged: true, steps: [] });
      adminServices.list.mockResolvedValueOnce([service]);
      adminServices.setEnabled.mockResolvedValueOnce(service);
      adminLog.list.mockResolvedValueOnce({
        total: 2,
        entries: [
          { id: 'e2', action: 'USER_DISABLED', targetId: 'u1', targetLabel: 'user@b.com', createdAt: date, actorId: 'admin-id', actorEmail: 'admin@b.com' },
          { id: 'e1', action: 'ADMIN_GRANTED', targetId: 'admin-id', targetLabel: 'admin@b.com', createdAt: date, actorId: null, actorEmail: null },
        ],
      });

      for (const [method, url, path] of routes) {
        const response = await send(method, url, method === 'patch' ? { enabled: false } : undefined).expect(200);
        assertContract(path, method, response.status, response.body);
      }

      expect(adminUsers.setEnabled).toHaveBeenCalledWith('admin-id', 'u1', false);
      expect(adminServices.setEnabled).toHaveBeenCalledWith('admin-id', 'github', false);
      expect(runHistory.listRuns).toHaveBeenLastCalledWith('u1', 'w1', 50);
    });

    it('refuses a run that belongs to another workflow', async () => {
      asRole('ADMIN');
      for (const found of [null, { ...run, workflowId: 'w2' }]) {
        runHistory.getRun.mockResolvedValueOnce(found);
        await send('get', '/admin/users/u1/workflows/w1/runs/r1').expect(404);
      }
    });

    it('refuses invalid input', async () => {
      asRole('ADMIN');
      for (const query of ['limit=0', 'limit=101', 'limit=abc', 'offset=-1', 'offset=1.5', 'search=a&search=b']) {
        const response = await send('get', `/admin/users?${query}`).expect(400);
        assertContract('/admin/users', 'get', response.status, response.body);
      }
      for (const body of [{}, { enabled: 'false' }]) {
        await send('patch', '/admin/users/u1/enabled', body).expect(422);
        await send('patch', '/admin/services/github/enabled', body).expect(422);
      }
    });
  });
});
