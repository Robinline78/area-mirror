import {
  BadRequestException,
  ForbiddenException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import type { PrismaService } from '../prisma/prisma.service.js';
import { OidcService } from './oidc.service.js';

const VERIFIER = 'secret-value-kept-by-the-app'.padEnd(64, 'x');
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');

/** Fait répondre Google avec un jeton d'identité signé, comme lors d'une vraie connexion. */
function mockGoogle(claims: Record<string, unknown>) {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const content = [
    encode({ alg: 'RS256', kid: 'key-1' }),
    encode({
      iss: 'https://accounts.google.com',
      aud: 'google-client',
      iat: now,
      exp: now + 600,
      ...claims,
    }),
  ].join('.');
  const signature = sign('RSA-SHA256', Buffer.from(content), privateKey).toString('base64url');
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'key-1' };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      Response.json(
        url.includes('/certs') ? { keys: [jwk] } : { id_token: `${content}.${signature}` },
      ),
    ),
  );
}

function setup() {
  const prisma = {
    oidcAuthorizationState: {
      deleteMany: vi.fn(async () => ({ count: 0 })),
      create: vi.fn(async (args: { data: Record<string, unknown> }) => args.data),
      findUnique: vi.fn(async (): Promise<unknown> => null),
    },
    externalIdentity: {
      findUnique: vi.fn(async () => ({ user: { id: 'user-1' } })),
    },
    oidcLoginCode: {
      create: vi.fn(async (args: { data: Record<string, unknown> }) => args.data),
      findUnique: vi.fn(async () => ({
        codeHash: 'hash',
        userId: 'user-1',
        appChallenge: null as string | null,
        expiresAt: new Date(Date.now() + 60_000),
      })),
      deleteMany: vi.fn(async () => ({ count: 1 })),
    },
    user: {
      findUnique: vi.fn(async () => ({
        id: 'user-1',
        email: 'google@example.com',
        role: 'USER',
        disabledAt: null as Date | null,
      })),
    },
    authSession: {
      create: vi.fn(async () => ({})),
    },
  };
  return {
    prisma,
    oidc: new OidcService(prisma as unknown as PrismaService),
  };
}

describe('OidcService', () => {
  const oldClientId = process.env.GOOGLE_OIDC_CLIENT_ID;
  const oldClientSecret = process.env.GOOGLE_OIDC_CLIENT_SECRET;

  beforeEach(() => {
    process.env.GOOGLE_OIDC_CLIENT_ID = 'google-client';
    process.env.GOOGLE_OIDC_CLIENT_SECRET = 'google-secret';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  afterAll(() => {
    if (oldClientId === undefined) delete process.env.GOOGLE_OIDC_CLIENT_ID;
    else process.env.GOOGLE_OIDC_CLIENT_ID = oldClientId;
    if (oldClientSecret === undefined) delete process.env.GOOGLE_OIDC_CLIENT_SECRET;
    else process.env.GOOGLE_OIDC_CLIENT_SECRET = oldClientSecret;
  });

  it('creates a short-lived hashed state and PKCE Google authorization URL', async () => {
    const { prisma, oidc } = setup();
    const url = new URL(await oidc.authorizationUrl());

    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(url.searchParams.get('client_id')).toBe('google-client');
    expect(url.searchParams.get('scope')).toBe('openid email profile');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('state')).toBeTruthy();
    expect(url.searchParams.get('nonce')).toBeTruthy();
    expect(prisma.oidcAuthorizationState.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        stateHash: expect.not.stringContaining(url.searchParams.get('state')!),
        nonce: url.searchParams.get('nonce'),
        codeVerifier: expect.any(String),
        linkUserId: null,
        expiresAt: expect.any(Date),
      }),
    });
  });

  it('exchanges a short-lived login code once for an AREA session', async () => {
    const { prisma, oidc } = setup();
    const result = await oidc.exchangeLoginCode('x'.repeat(43));

    expect(result).toMatchObject({
      tokenType: 'Bearer',
      expiresIn: 604800,
      user: { id: 'user-1', email: 'google@example.com', role: 'USER' },
      sessionToken: expect.any(String),
    });
    expect(prisma.oidcLoginCode.deleteMany).toHaveBeenCalledWith({
      where: { codeHash: expect.any(String), expiresAt: { gt: expect.any(Date) } },
    });
    expect(prisma.authSession.create).toHaveBeenCalledOnce();
  });

  it('rejects a login code that another callback already consumed', async () => {
    const { prisma, oidc } = setup();
    prisma.oidcLoginCode.deleteMany.mockResolvedValue({ count: 0 });

    await expect(oidc.exchangeLoginCode('x'.repeat(43))).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.authSession.create).not.toHaveBeenCalled();
  });

  it('opens no session for a disabled account', async () => {
    const { prisma, oidc } = setup();
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'google@example.com',
      role: 'USER',
      disabledAt: new Date(),
    });

    await expect(oidc.exchangeLoginCode('x'.repeat(43))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(prisma.authSession.create).not.toHaveBeenCalled();
  });

  describe('from the mobile app', () => {
    it('keeps the return address and the challenge of the app', async () => {
      const { prisma, oidc } = setup();
      const url = new URL(await oidc.mobileAuthorizationUrl('area://login', CHALLENGE));

      expect(url.origin).toBe('https://accounts.google.com');
      // Google reçoit le défi du serveur, pas celui de l'app.
      expect(url.searchParams.get('code_challenge')).not.toBe(CHALLENGE);
      expect(prisma.oidcAuthorizationState.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          returnUrl: 'area://login',
          appChallenge: CHALLENGE,
          linkUserId: null,
        }),
      });
    });

    it.each([
      ['no return address', undefined, CHALLENGE],
      ['a website as return address', 'https://evil.example', CHALLENGE],
      ['no challenge', 'area://login', undefined],
      ['a challenge of the wrong size', 'area://login', 'abc'],
      ['a challenge that is not text', 'area://login', { length: 43 }],
    ])('refuses %s', async (_case, returnUrl, challenge) => {
      const { prisma, oidc } = setup();
      await expect(oidc.mobileAuthorizationUrl(returnUrl, challenge)).rejects.toBeInstanceOf(
        UnprocessableEntityException,
      );
      expect(prisma.oidcAuthorizationState.create).not.toHaveBeenCalled();
    });

    it.each([
      ['the app', CHALLENGE],
      ['the web client', null],
    ])('ties the login code to %s that asked for it', async (_client, appChallenge) => {
      const { prisma, oidc } = setup();
      prisma.oidcAuthorizationState.findUnique.mockResolvedValue({
        nonce: 'nonce-1',
        codeVerifier: 'server-verifier',
        linkUserId: null,
        appChallenge,
        expiresAt: new Date(Date.now() + 60_000),
      });
      prisma.oidcAuthorizationState.deleteMany.mockResolvedValue({ count: 1 });
      mockGoogle({
        sub: 'google-1',
        email: 'google@example.com',
        email_verified: true,
        nonce: 'nonce-1',
      });

      const result = await oidc.completeAuthorization('state', 'code', undefined);

      expect(result).toEqual({ linked: false, loginCode: expect.any(String) });
      expect(prisma.oidcLoginCode.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ userId: 'user-1', appChallenge }),
      });
    });

    it.each([
      ['accepts the value of the app', CHALLENGE, VERIFIER, true],
      ['refuses another value', CHALLENGE, 'another-value', false],
      ['refuses a missing value', CHALLENGE, undefined, false],
      ['refuses a value that is not text', CHALLENGE, [VERIFIER], false],
      ['refuses a web code sent by the app', null, VERIFIER, false],
    ])('%s', async (_case, appChallenge, verifier, accepted) => {
      const { prisma, oidc } = setup();
      prisma.oidcLoginCode.findUnique.mockResolvedValue({
        codeHash: 'hash',
        userId: 'user-1',
        appChallenge,
        expiresAt: new Date(Date.now() + 60_000),
      });
      const exchange = oidc.exchangeLoginCode('x'.repeat(43), verifier);

      if (accepted) {
        await expect(exchange).resolves.toMatchObject({ sessionToken: expect.any(String) });
        return;
      }
      await expect(exchange).rejects.toBeInstanceOf(BadRequestException);
      // Le code reste utilisable par l'app qui l'a demandé.
      expect(prisma.oidcLoginCode.deleteMany).not.toHaveBeenCalled();
      expect(prisma.authSession.create).not.toHaveBeenCalled();
    });
  });
});
