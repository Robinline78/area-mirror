import { BadRequestException, ConflictException, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { OidcController } from './oidc.controller.js';
import { OidcService } from './oidc.service.js';

describe('OidcController', () => {
  let app: INestApplication;
  const oidc = {
    mobileAuthorizationUrl: vi.fn(),
    returnUrlOf: vi.fn(),
    completeAuthorization: vi.fn(),
    exchangeLoginCode: vi.fn(),
  };
  const oldWebUrl = process.env.WEB_APP_URL;

  beforeAll(async () => {
    process.env.WEB_APP_URL = 'http://localhost:8080';
    const moduleRef = await Test.createTestingModule({
      controllers: [OidcController],
      providers: [
        AuthGuard,
        { provide: AuthService, useValue: {} },
        { provide: OidcService, useValue: oidc },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    if (oldWebUrl === undefined) delete process.env.WEB_APP_URL;
    else process.env.WEB_APP_URL = oldWebUrl;
    await app?.close();
  });

  beforeEach(() => {
    vi.resetAllMocks();
  });

  async function callbackLocation(): Promise<string> {
    const response = await request(app.getHttpServer())
      .get('/auth/oidc/callback/google?state=state&code=code')
      .expect(302);
    return response.headers.location;
  }

  it('gives the Google address to the mobile app', async () => {
    oidc.mobileAuthorizationUrl.mockResolvedValue('https://accounts.google.com/x');
    const response = await request(app.getHttpServer())
      .post('/auth/oidc/google/authorize')
      .send({ returnUrl: 'area://login', codeChallenge: 'challenge' })
      .expect(200);

    expect(response.body).toEqual({ authorizationUrl: 'https://accounts.google.com/x' });
    expect(oidc.mobileAuthorizationUrl).toHaveBeenCalledWith('area://login', 'challenge');
  });

  it.each([
    ['the web client', null, 'http://localhost:8080/login'],
    ['the mobile app', 'area://login', 'area://login'],
    ['Expo Go', 'exp://192.168.1.10:8081/--/login', 'exp://192.168.1.10:8081/--/login'],
  ])('returns to %s with a code or the reason of the failure', async (_client, returnUrl, login) => {
    oidc.returnUrlOf.mockResolvedValue(returnUrl);

    oidc.completeAuthorization.mockResolvedValue({ linked: false, loginCode: 'login-code' });
    expect(await callbackLocation()).toBe(`${login}?oidc_code=login-code`);

    oidc.completeAuthorization.mockRejectedValue(new BadRequestException('refused'));
    expect(await callbackLocation()).toBe(`${login}?oidc=error`);

    oidc.completeAuthorization.mockRejectedValue(
      new ConflictException('An AREA account already uses this email; sign in first'),
    );
    expect(await callbackLocation()).toBe(`${login}?oidc=link_required`);

    // Lue avant que la demande soit effacée.
    expect(oidc.returnUrlOf.mock.invocationCallOrder[0]).toBeLessThan(
      oidc.completeAuthorization.mock.invocationCallOrder[0],
    );
  });

  it('returns to the web home page after linking Google', async () => {
    oidc.returnUrlOf.mockResolvedValue(null);
    oidc.completeAuthorization.mockResolvedValue({ linked: true });
    expect(await callbackLocation()).toBe('http://localhost:8080/?oidc=linked');
  });

  it('passes on the secret value of the app with the login code', async () => {
    oidc.exchangeLoginCode.mockResolvedValue({ sessionToken: 'token' });
    await request(app.getHttpServer())
      .post('/auth/oidc/exchange')
      .send({ code: 'login-code', codeVerifier: 'verifier' })
      .expect(200);
    expect(oidc.exchangeLoginCode).toHaveBeenCalledWith('login-code', 'verifier');
  });
});
