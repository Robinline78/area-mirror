import { BadRequestException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { ServiceCatalog } from '../catalog/service-catalog.js';
import type { ServiceDefinition } from '../catalog/service-definition.js';
import { OAuthService } from './oauth.service.js';

const testService: ServiceDefinition = {
  id: 'test',
  name: 'Test',
  auth: 'oauth2',
  oauth: {
    authorizationUrl: 'https://provider.example/authorize',
    tokenUrl: 'https://provider.example/token',
    clientId: 'client-id',
    clientSecret: 'client-secret',
    redirectUri: 'http://localhost:3000/services/oauth/callback/test',
    scopes: ['read', 'write'],
    pkce: true,
    revocation: {
      url: 'https://provider.example/revoke',
      tokenField: 'token',
    },
  },
  actions: [],
  reactions: [],
};

const catalog = new ServiceCatalog([testService]);

function setup() {
  const transaction = {
    serviceSubscription: {
      upsert: vi.fn(async (_args: unknown) => ({ id: 'subscription-1' })),
    },
    oAuthApiToken: {
      upsert: vi.fn(async (_args: unknown) => ({})),
    },
  };
  const prisma = {
    oAuthAuthorizationState: {
      deleteMany: vi.fn(async (_args: unknown) => ({ count: 1 })),
      create: vi.fn(
        async (args: { data: Record<string, unknown> }) => args.data,
      ),
      findUnique: vi.fn(async (_args: unknown): Promise<unknown> => null),
    },
    service: {
      upsert: vi.fn(async (_args: unknown) => ({})),
    },
    serviceSubscription: {
      upsert: vi.fn(async (_args: unknown) => ({})),
      findUnique: vi.fn(async (_args: unknown): Promise<unknown> => null),
      update: vi.fn(async (_args: unknown) => ({})),
    },
    oAuthApiToken: {
      upsert: vi.fn(async (_args: unknown) => ({})),
      update: vi.fn(async (_args: unknown) => ({})),
      deleteMany: vi.fn(async (_args: unknown) => ({ count: 1 })),
    },
    $transaction: vi.fn(async (operation: unknown) => {
      if (typeof operation === 'function') {
        return operation(transaction);
      }
      return Promise.all(operation as unknown[]);
    }),
  };
  return {
    prisma,
    transaction,
    service: new OAuthService(prisma as unknown as PrismaService, catalog),
  };
}

afterEach(() => vi.restoreAllMocks());

describe('OAuthService authorization', () => {
  it('creates a hashed single-use state and a PKCE authorization URL', async () => {
    const { prisma, service } = setup();

    const authorizationUrl = new URL(
      await service.authorizationUrl('user-1', 'test'),
    );

    expect(authorizationUrl.origin + authorizationUrl.pathname).toBe(
      'https://provider.example/authorize',
    );
    expect(authorizationUrl.searchParams.get('response_type')).toBe('code');
    expect(authorizationUrl.searchParams.get('client_id')).toBe('client-id');
    expect(authorizationUrl.searchParams.get('scope')).toBe('read write');
    expect(authorizationUrl.searchParams.get('code_challenge_method')).toBe(
      'S256',
    );
    const state = authorizationUrl.searchParams.get('state');
    expect(state).toBeTruthy();
    const stored = prisma.oAuthAuthorizationState.create.mock.calls[0][0].data;
    expect(stored.stateHash).toBe(
      createHash('sha256').update(state!).digest('hex'),
    );
    expect(stored.stateHash).not.toBe(state);
    expect(stored).toMatchObject({
      userId: 'user-1',
      serviceId: 'test',
      codeVerifier: expect.any(String),
    });
    expect(stored.expiresAt).toBeInstanceOf(Date);
    expect(prisma.service.upsert).toHaveBeenCalledWith({
      where: { id: 'test' },
      create: { id: 'test' },
      update: {},
    });
  });

  describe('return address', () => {
    afterEach(() => vi.unstubAllEnvs());
    const storedBy = async (returnUrl: unknown) => {
      const { prisma, service } = setup();
      await service.authorizationUrl('user-1', 'test', returnUrl);
      return prisma.oAuthAuthorizationState.create.mock.calls[0][0].data
        .returnUrl;
    };

    it('keeps an address of the mobile app', async () => {
      expect(await storedBy('area://services')).toBe('area://services');
      expect(await storedBy(undefined)).toBeUndefined();
    });

    it('accepts Expo Go only outside production', async () => {
      const expoGo = 'exp://192.168.1.10:8081/--/services';
      vi.stubEnv('NODE_ENV', 'development');
      expect(await storedBy(expoGo)).toBe(expoGo);
      vi.stubEnv('NODE_ENV', 'production');
      await expect(storedBy(expoGo)).rejects.toThrow('returnUrl');
      expect(await storedBy('area://services')).toBe('area://services');
    });

    it.each([
      'https://evil.example/',
      'http://localhost:8080',
      'javascript:alert(1)',
      '//evil.example',
      '/services',
      '',
      42,
      `area://${'a'.repeat(500)}`,
    ])('refuses %s', async (returnUrl) => {
      await expect(storedBy(returnUrl)).rejects.toMatchObject({ status: 422 });
    });

    it('falls back to the web client', async () => {
      vi.stubEnv('WEB_APP_URL', 'http://localhost:8080');
      const { prisma, service } = setup();
      expect(await service.returnUrlOf(undefined)).toBe('http://localhost:8080');
      expect(await service.returnUrlOf('unknown')).toBe('http://localhost:8080');
      prisma.oAuthAuthorizationState.findUnique.mockResolvedValue({
        returnUrl: 'area://services',
      });
      expect(await service.returnUrlOf('state')).toBe('area://services');
    });
  });

  it('exchanges the callback code and stores an active subscription and tokens', async () => {
    const { prisma, transaction, service } = setup();
    const state = 'state-123';
    const stateHash = createHash('sha256').update(state).digest('hex');
    prisma.oAuthAuthorizationState.findUnique.mockResolvedValue({
      stateHash,
      userId: 'user-1',
      serviceId: 'test',
      codeVerifier: 'verifier-123',
      expiresAt: new Date(Date.now() + 60_000),
    });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          access_token: 'access-123',
          refresh_token: 'refresh-123',
          expires_in: 3600,
          refresh_token_expires_in: 7200,
          scope: 'read',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await service.completeAuthorization('test', state, 'code-123', undefined);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://provider.example/token');
    const body = init?.body as URLSearchParams | undefined;
    expect(body?.get('grant_type')).toBe('authorization_code');
    expect(body?.get('code')).toBe('code-123');
    expect(body?.get('code_verifier')).toBe('verifier-123');
    expect(body?.get('client_id')).toBe('client-id');
    expect(body?.get('client_secret')).toBe('client-secret');
    expect(transaction.serviceSubscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: { userId: 'user-1', serviceId: 'test', status: 'ACTIVE' },
        update: { status: 'ACTIVE' },
      }),
    );
    expect(transaction.oAuthApiToken.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          subscriptionId: 'subscription-1',
          accessToken: 'access-123',
          refreshToken: 'refresh-123',
          scope: 'read',
          revokedAt: null,
        }),
        update: expect.objectContaining({
          accessToken: 'access-123',
          refreshToken: 'refresh-123',
        }),
      }),
    );
  });

  it('rejects a callback when the state was already consumed', async () => {
    const { prisma, service } = setup();
    const state = 'state-used';
    prisma.oAuthAuthorizationState.findUnique.mockResolvedValue({
      stateHash: createHash('sha256').update(state).digest('hex'),
      userId: 'user-1',
      serviceId: 'test',
      codeVerifier: null,
      expiresAt: new Date(Date.now() + 60_000),
    });
    prisma.oAuthAuthorizationState.deleteMany.mockResolvedValue({ count: 0 });
    const fetchMock = vi.spyOn(globalThis, 'fetch');

    await expect(
      service.completeAuthorization('test', state, 'code-123', undefined),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('consumes the state but does not exchange a denied authorization', async () => {
    const { prisma, service } = setup();
    const state = 'state-denied';
    prisma.oAuthAuthorizationState.findUnique.mockResolvedValue({
      stateHash: createHash('sha256').update(state).digest('hex'),
      userId: 'user-1',
      serviceId: 'test',
      codeVerifier: null,
      expiresAt: new Date(Date.now() + 60_000),
    });
    const fetchMock = vi.spyOn(globalThis, 'fetch');

    await expect(
      service.completeAuthorization('test', state, undefined, 'access_denied'),
    ).rejects.toThrow('denied');
    expect(prisma.oAuthAuthorizationState.deleteMany).toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('OAuthService subscription', () => {
  it('revokes the provider token and removes the local delegated token', async () => {
    const { prisma, service } = setup();
    prisma.serviceSubscription.findUnique.mockResolvedValue({
      id: 'subscription-1',
      status: 'ACTIVE',
      token: {
        subscriptionId: 'subscription-1',
        accessToken: 'access-123',
        refreshToken: 'refresh-123',
        expiresAt: null,
        refreshExpiresAt: null,
        scope: 'read',
        revokedAt: null,
      },
    });
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 200 }));

    await expect(service.unsubscribe('user-1', 'test')).resolves.toEqual({
      disconnected: true,
      providerRevoked: true,
    });

    const [, init] = fetchMock.mock.calls[0];
    expect(init?.method).toBe('POST');
    const body = init?.body as URLSearchParams | undefined;
    expect(body?.get('token')).toBe('access-123');
    expect(prisma.serviceSubscription.update).toHaveBeenCalledWith({
      where: { id: 'subscription-1' },
      data: { status: 'REVOKED' },
    });
    expect(prisma.oAuthApiToken.deleteMany).toHaveBeenCalledWith({
      where: { subscriptionId: 'subscription-1' },
    });
  });

  it('is idempotent when the user has no subscription', async () => {
    const { prisma, service } = setup();

    await expect(service.unsubscribe('user-1', 'test')).resolves.toEqual({
      disconnected: true,
      providerRevoked: false,
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
