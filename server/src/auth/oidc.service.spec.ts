import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import { OidcService } from './oidc.service.js';

function setup() {
  const prisma = {
    oidcAuthorizationState: {
      deleteMany: vi.fn(async () => ({ count: 0 })),
      create: vi.fn(async (args: { data: Record<string, unknown> }) => args.data),
      findUnique: vi.fn(async () => null),
    },
    oidcLoginCode: {
      create: vi.fn(async (args: { data: Record<string, unknown> }) => args.data),
      findUnique: vi.fn(async () => ({
        codeHash: 'hash',
        userId: 'user-1',
        expiresAt: new Date(Date.now() + 60_000),
      })),
      deleteMany: vi.fn(async () => ({ count: 1 })),
    },
    user: {
      findUnique: vi.fn(async () => ({
        id: 'user-1',
        email: 'google@example.com',
        role: 'USER',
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
});
