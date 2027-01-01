import { connectService, disconnectService, listServices } from './services';

type Reply = { status: number; body?: unknown };

// Simule le serveur : une réponse par « MÉTHODE /chemin ». Une route absente ne répond pas.
function serve(replies: Record<string, Reply>) {
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const request = input as Request;
    const reply = replies[`${request.method} ${new URL(request.url).pathname}`];
    if (!reply) throw new TypeError('Network request failed');
    return new Response(JSON.stringify(reply.body ?? {}), {
      status: reply.status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
}

const sentRequests = () =>
  (globalThis.fetch as jest.Mock).mock.calls.map(([request]) => request as Request);

const node = { type: 'x.y', name: 'Y', parameters: [], outputs: [] };
const timer = { id: 'timer', name: 'Timer', auth: 'none', actions: [node], reactions: [] };
const drive = {
  id: 'drive',
  name: 'Google Drive',
  description: 'Watch a folder.',
  auth: 'oauth2',
  actions: [node],
  reactions: [node],
};
const empty = { id: 'github', name: 'GitHub', auth: 'oauth2', actions: [], reactions: [] };
const about = (...services: unknown[]) => ({ status: 200, body: { schemaVersion: '1.0.0', services } });
const subscription = (status: string, connected = false) => ({
  status: 200,
  body: { serviceId: 'drive', status, connected, expiresAt: null },
});

const SUBSCRIPTION = 'GET /services/drive/subscription';
const AUTHORIZE = 'POST /services/drive/oauth/authorize';
const DISCONNECT = 'DELETE /services/drive/subscription';

describe('listServices', () => {
  test('renvoie les services utilisables, avec l’état de ceux qui demandent un compte', async () => {
    serve({
      'GET /about.json': about(timer, empty, drive),
      [SUBSCRIPTION]: subscription('ACTIVE', true),
    });
    await expect(listServices('http://host', 'abc')).resolves.toEqual({
      ok: true,
      data: [
        { id: 'timer', name: 'Timer', description: null, status: 'notNeeded' },
        { id: 'drive', name: 'Google Drive', description: 'Watch a folder.', status: 'connected' },
      ],
    });
    // Le catalogue, puis seulement le service qui demande un compte.
    expect(sentRequests()).toHaveLength(2);
    expect(sentRequests()[1].headers.get('Authorization')).toBe('Bearer abc');
  });

  test.each([
    ['jamais connecté', subscription('DISCONNECTED'), 'disconnected'],
    ['déconnecté', subscription('REVOKED'), 'disconnected'],
    ['accès expiré', subscription('NEEDS_REAUTH'), 'reconnect'],
    ['non configuré sur le serveur', { status: 503 }, 'notConfigured'],
  ])('%s', async (_name, reply, status) => {
    serve({ 'GET /about.json': about(drive), [SUBSCRIPTION]: reply });
    await expect(listServices('http://host', 'abc')).resolves.toMatchObject({
      ok: true,
      data: [{ id: 'drive', status }],
    });
  });

  test.each([
    ['session expirée', { status: 401 }, 'expired'],
    ['erreur du serveur', { status: 500 }, 'server-error'],
  ])('%s : renvoie l’erreur', async (_name, reply, error) => {
    serve({ 'GET /about.json': about(timer, drive), [SUBSCRIPTION]: reply });
    await expect(listServices('http://host', 'abc')).resolves.toEqual({ ok: false, error });
  });

  test('pas de réponse : serveur injoignable', async () => {
    serve({});
    await expect(listServices('http://host', 'abc')).resolves.toEqual({
      ok: false,
      error: 'unreachable',
    });
  });
});

describe('connectService', () => {
  const authorize = { status: 200, body: { authorizationUrl: 'https://provider/authorize' } };
  const connect = (openBrowser: jest.Mock) =>
    connectService('http://host', 'abc', 'drive', 'area://services', openBrowser);

  test('envoie l’adresse de retour, ouvre le navigateur, puis vérifie auprès du serveur', async () => {
    serve({ [AUTHORIZE]: authorize, [SUBSCRIPTION]: subscription('ACTIVE', true) });
    const openBrowser = jest.fn(async () => {
      expect(sentRequests()).toHaveLength(1); // l'état n'est lu qu'au retour
    });
    await expect(connect(openBrowser)).resolves.toEqual({ ok: true, data: 'connected' });
    expect(openBrowser).toHaveBeenCalledWith('https://provider/authorize');
    await expect(sentRequests()[0].json()).resolves.toEqual({ returnUrl: 'area://services' });
  });

  test('ne croit pas l’adresse de retour : seul le serveur dit si le service est connecté', async () => {
    serve({ [AUTHORIZE]: authorize, [SUBSCRIPTION]: subscription('DISCONNECTED') });
    const openBrowser = jest.fn(async () => ({
      type: 'success',
      url: 'area://services?oauth=connected&service=drive',
    }));
    await expect(connect(openBrowser)).resolves.toEqual({ ok: true, data: 'disconnected' });
  });

  test.each([
    ['service non configuré', { status: 503 }, { ok: true, data: 'notConfigured' }],
    ['session expirée', { status: 401 }, { ok: false, error: 'expired' }],
    ['adresse de retour refusée', { status: 422 }, { ok: false, error: 'server-error' }],
  ])('%s : le navigateur ne s’ouvre pas', async (_name, reply, expected) => {
    serve({ [AUTHORIZE]: reply });
    const openBrowser = jest.fn();
    await expect(connect(openBrowser)).resolves.toEqual(expected);
    expect(openBrowser).not.toHaveBeenCalled();
  });
});

describe('disconnectService', () => {
  test.each([true, false])('200 : dit si le fournisseur a confirmé (%s)', async (providerRevoked) => {
    serve({ [DISCONNECT]: { status: 200, body: { disconnected: true, providerRevoked } } });
    await expect(disconnectService('http://host', 'abc', 'drive')).resolves.toEqual({
      ok: true,
      data: { revoked: providerRevoked },
    });
  });

  test('401 : session expirée', async () => {
    serve({ [DISCONNECT]: { status: 401 } });
    await expect(disconnectService('http://host', 'abc', 'drive')).resolves.toEqual({
      ok: false,
      error: 'expired',
    });
  });
});
