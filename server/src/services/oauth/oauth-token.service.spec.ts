import type { PrismaService } from '../../prisma/prisma.service.js';
import { ServiceCatalog } from '../catalog/service-catalog.js';
import type { ServiceDefinition } from '../catalog/service-definition.js';
import { OAuthTokenService } from './oauth-token.service.js';

const catalog = new ServiceCatalog([
  {
    id: 'test',
    name: 'Test',
    auth: 'oauth2',
    oauth: {
      authorizationUrl: 'https://provider.example/authorize',
      tokenUrl: 'https://provider.example/token',
      clientId: 'client-id',
      clientSecret: 'client-secret',
      redirectUri: 'http://localhost:3000/services/oauth/callback/test',
    },
    actions: [],
    reactions: [],
  } satisfies ServiceDefinition,
]);

function setup(tokenOverrides: Record<string, unknown> = {}) {
  const subscription = {
    id: 'subscription-1',
    status: 'ACTIVE',
    token: {
      subscriptionId: 'subscription-1',
      accessToken: 'old-access',
      refreshToken: 'old-refresh',
      expiresAt: new Date(Date.now() - 1000),
      refreshExpiresAt: new Date(Date.now() + 3_600_000),
      scope: 'read',
      revokedAt: null,
      ...tokenOverrides,
    },
  };
  const prisma = {
    serviceSubscription: {
      findUnique: vi.fn(async (_args: unknown) => subscription),
      update: vi.fn(async (_args: unknown) => ({})),
    },
    oAuthApiToken: {
      update: vi.fn(async (_args: unknown) => ({})),
    },
    $transaction: vi.fn(async (operations: unknown) =>
      Promise.all(operations as unknown[]),
    ),
  };
  return {
    prisma,
    subscription,
    service: new OAuthTokenService(prisma as unknown as PrismaService, catalog),
  };
}

afterEach(() => vi.restoreAllMocks());

describe('OAuthTokenService', () => {
  it('returns a valid access token without contacting the provider', async () => {
    const { service } = setup({ expiresAt: new Date(Date.now() + 3_600_000) });
    const fetchMock = vi.spyOn(globalThis, 'fetch');

    await expect(service.accessTokenFor('user-1', 'test')).resolves.toBe(
      'old-access',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refreshes an expired token and stores token rotation', async () => {
    const { prisma, service } = setup();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          access_token: 'new-access',
          refresh_token: 'new-refresh',
          expires_in: 3600,
          scope: 'write',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await expect(service.accessTokenFor('user-1', 'test')).resolves.toBe(
      'new-access',
    );

    const [, init] = fetchMock.mock.calls[0];
    const body = init?.body as URLSearchParams;
    expect(body.get('grant_type')).toBe('refresh_token');
    expect(body.get('refresh_token')).toBe('old-refresh');
    expect(body.get('client_id')).toBe('client-id');
    expect(body.get('client_secret')).toBe('client-secret');
    expect(prisma.oAuthApiToken.update).toHaveBeenCalledWith({
      where: { subscriptionId: 'subscription-1' },
      data: expect.objectContaining({
        accessToken: 'new-access',
        refreshToken: 'new-refresh',
        scope: 'write',
        revokedAt: null,
        expiresAt: expect.any(Date),
      }),
    });
  });

  it('marks the subscription as needing reauthorization on invalid_grant', async () => {
    const { prisma, service } = setup();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: 'invalid_grant' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(service.accessTokenFor('user-1', 'test')).rejects.toThrow(
      'Reconnect your test account',
    );
    expect(prisma.serviceSubscription.update).toHaveBeenCalledWith({
      where: { id: 'subscription-1' },
      data: { status: 'NEEDS_REAUTH' },
    });
    expect(prisma.oAuthApiToken.update).toHaveBeenCalledWith({
      where: { subscriptionId: 'subscription-1' },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('requires a new authorization when no refresh token is available', async () => {
    const { prisma, service } = setup({ refreshToken: null });
    const fetchMock = vi.spyOn(globalThis, 'fetch');

    await expect(service.accessTokenFor('user-1', 'test')).rejects.toThrow(
      'Reconnect your test account',
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(prisma.serviceSubscription.update).toHaveBeenCalledWith({
      where: { id: 'subscription-1' },
      data: { status: 'NEEDS_REAUTH' },
    });
  });

  it('shares one refresh between concurrent callers', async () => {
    const { service } = setup();
    let resolveFetch!: (response: Response) => void;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const first = service.accessTokenFor('user-1', 'test');
    const second = service.accessTokenFor('user-1', 'test');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    resolveFetch(
      new Response(
        JSON.stringify({ access_token: 'shared-access', expires_in: 3600 }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await expect(Promise.all([first, second])).resolves.toEqual([
      'shared-access',
      'shared-access',
    ]);
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
