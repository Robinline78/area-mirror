import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import request from 'supertest';
import { AuthService } from '../../auth/auth.service.js';
import { AuthGuard } from '../../auth/auth.guard.js';
import { OAuthController } from './oauth.controller.js';
import { OAuthService } from './oauth.service.js';

describe('OAuthController', () => {
  let app: INestApplication;
  const oauth = {
    authorizationUrl: vi.fn(),
    returnUrlOf: vi.fn(),
    completeAuthorization: vi.fn(),
    subscription: vi.fn(),
    unsubscribe: vi.fn(),
  };
  const auth = { getSessionUser: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [OAuthController],
      providers: [
        AuthGuard,
        { provide: AuthService, useValue: auth },
        { provide: OAuthService, useValue: oauth },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    auth.getSessionUser.mockResolvedValue({ id: 'user-1', email: 'a@b.com' });
    oauth.returnUrlOf.mockResolvedValue('http://localhost:8080');
  });

  function authenticate() {
    return `Bearer ${'a'.repeat(43)}`;
  }

  it('protects authorization and returns the provider URL', async () => {
    await request(app.getHttpServer())
      .post('/services/test/oauth/authorize')
      .expect(401);

    oauth.authorizationUrl.mockResolvedValue(
      'https://provider.example/authorize?state=state',
    );
    const response = await request(app.getHttpServer())
      .post('/services/test/oauth/authorize')
      .set('Authorization', authenticate())
      .expect(200);

    expect(response.body).toEqual({
      authorizationUrl: 'https://provider.example/authorize?state=state',
    });
    expect(oauth.authorizationUrl).toHaveBeenCalledWith(
      'user-1',
      'test',
      undefined,
    );
  });

  it('passes on the return address of the mobile app', async () => {
    oauth.authorizationUrl.mockResolvedValue('https://provider.example/');
    await request(app.getHttpServer())
      .post('/services/test/oauth/authorize')
      .set('Authorization', authenticate())
      .send({ returnUrl: 'area://services' })
      .expect(200);

    expect(oauth.authorizationUrl).toHaveBeenCalledWith(
      'user-1',
      'test',
      'area://services',
    );
  });

  it.each([
    ['area://services', 'area://services?oauth='],
    ['area:///services', 'area:///services?oauth='],
    ['exp://192.168.1.10:8081/--/services', 'exp://192.168.1.10:8081/--/services?oauth='],
  ])('returns to the mobile app at %s, on success and on refusal', async (returnUrl, expected) => {
    oauth.returnUrlOf.mockResolvedValue(returnUrl);
    oauth.completeAuthorization.mockResolvedValue(undefined);
    const connected = await request(app.getHttpServer())
      .get('/services/oauth/callback/test?state=state&code=code')
      .expect(302);
    expect(connected.headers.location).toBe(`${expected}connected&service=test`);

    oauth.completeAuthorization.mockRejectedValue(new Error('denied'));
    const refused = await request(app.getHttpServer())
      .get('/services/oauth/callback/test?state=state&error=access_denied')
      .expect(302);
    expect(refused.headers.location).toBe(`${expected}error&service=test`);
    // Lue avant que la demande soit effacée.
    expect(oauth.returnUrlOf.mock.invocationCallOrder[1]).toBeLessThan(
      oauth.completeAuthorization.mock.invocationCallOrder[1],
    );
  });

  it('handles the public callback and redirects with a safe result', async () => {
    oauth.completeAuthorization.mockResolvedValue(undefined);
    const connected = await request(app.getHttpServer())
      .get('/services/oauth/callback/test?state=state&code=code')
      .expect(302);
    expect(connected.headers.location).toBe(
      'http://localhost:8080/?oauth=connected&service=test',
    );
    expect(oauth.completeAuthorization).toHaveBeenCalledWith(
      'test',
      'state',
      'code',
      undefined,
    );

    oauth.completeAuthorization.mockRejectedValue(new Error('invalid state'));
    const failed = await request(app.getHttpServer())
      .get('/services/oauth/callback/test?state=bad&error=access_denied')
      .expect(302);
    expect(failed.headers.location).toBe(
      'http://localhost:8080/?oauth=error&service=test',
    );
  });

  it('returns subscription state without tokens and unsubscribes', async () => {
    oauth.subscription.mockResolvedValue({
      serviceId: 'test',
      status: 'ACTIVE',
      connected: true,
      expiresAt: null,
    });
    const subscription = await request(app.getHttpServer())
      .get('/services/test/subscription')
      .set('Authorization', authenticate())
      .expect(200);
    expect(subscription.body).toEqual({
      serviceId: 'test',
      status: 'ACTIVE',
      connected: true,
      expiresAt: null,
    });
    expect(subscription.body).not.toHaveProperty('accessToken');
    expect(subscription.body).not.toHaveProperty('refreshToken');

    oauth.unsubscribe.mockResolvedValue({
      disconnected: true,
      providerRevoked: false,
    });
    const unsubscribed = await request(app.getHttpServer())
      .delete('/services/test/subscription')
      .set('Authorization', authenticate())
      .expect(200);
    expect(unsubscribed.body).toEqual({
      disconnected: true,
      providerRevoked: false,
    });
    expect(oauth.unsubscribe).toHaveBeenCalledWith('user-1', 'test');
  });

  it('publishes all OAuth routes in OpenAPI', () => {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('test').setVersion('1').build(),
    );
    expect(
      document.paths['/services/{serviceId}/oauth/authorize']?.post,
    ).toBeDefined();
    expect(
      document.paths['/services/oauth/callback/{serviceId}']?.get,
    ).toBeDefined();
    expect(
      document.paths['/services/{serviceId}/subscription']?.get,
    ).toBeDefined();
    expect(
      document.paths['/services/{serviceId}/subscription']?.delete,
    ).toBeDefined();
  });
});
