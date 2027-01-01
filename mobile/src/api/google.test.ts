import { loginWithGoogle } from './google';

const PKCE = { verifier: 'secret', challenge: 'empreinte' };
const GOOGLE = 'https://accounts.google.com/o/oauth2/v2/auth?state=s';

type Reply = { status: number; body: unknown } | 'no-response';

// Simule les réponses du serveur, dans l'ordre des appels.
function respond(...replies: Reply[]) {
  const mock = jest.fn(async () => {
    const reply = replies.shift();
    if (reply === undefined || reply === 'no-response') throw new TypeError('Network request failed');
    return new Response(JSON.stringify(reply.body), {
      status: reply.status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  globalThis.fetch = mock as unknown as typeof fetch;
  return mock;
}

const started = { status: 200, body: { authorizationUrl: GOOGLE } };

function sentRequest(index: number): Request {
  return (globalThis.fetch as jest.Mock).mock.calls[index][0];
}

function run(returnedUrl: string | null) {
  const openBrowser = jest.fn(async () => returnedUrl);
  return { openBrowser, result: loginWithGoogle('http://host', 'area://login', PKCE, openBrowser) };
}

test('ouvre Google puis échange le code contre une session', async () => {
  respond(started, { status: 200, body: { sessionToken: 'abc' } });
  const { openBrowser, result } = run('area://login?oidc_code=code-1');

  await expect(result).resolves.toEqual({ ok: true, token: 'abc' });
  expect(openBrowser).toHaveBeenCalledWith(GOOGLE);
  expect(sentRequest(0).url).toBe('http://host/auth/oidc/google/authorize');
  // La valeur secrète ne part pas avec la demande : seulement son empreinte.
  await expect(sentRequest(0).json()).resolves.toEqual({
    returnUrl: 'area://login',
    codeChallenge: 'empreinte',
  });
  expect(sentRequest(1).url).toBe('http://host/auth/oidc/exchange');
  await expect(sentRequest(1).json()).resolves.toEqual({ code: 'code-1', codeVerifier: 'secret' });
});

test.each([
  ['navigateur fermé', null, 'not-finished'],
  ['accès refusé chez Google', 'area://login?oidc=error', 'not-finished'],
  ['email déjà utilisé par un compte AREA', 'area://login?oidc=link_required', 'link-required'],
  ['retour sans code', 'area://login', 'not-finished'],
])('%s : aucun échange', async (_cas, returnedUrl, error) => {
  const fetchMock = respond(started);
  await expect(run(returnedUrl).result).resolves.toEqual({ ok: false, error });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test.each<[string, Reply, string]>([
  ['503 : Google non configuré', { status: 503, body: {} }, 'not-configured'],
  ['404 : serveur trop ancien', { status: 404, body: {} }, 'server-error'],
  ['réponse inattendue', { status: 200, body: {} }, 'server-error'],
  ['pas de réponse', 'no-response', 'unreachable'],
])("demande refusée, %s : le navigateur ne s'ouvre pas", async (_cas, reply, error) => {
  respond(reply);
  const { openBrowser, result } = run('area://login?oidc_code=code-1');
  await expect(result).resolves.toEqual({ ok: false, error });
  expect(openBrowser).not.toHaveBeenCalled();
});

test.each<[string, Reply, string]>([
  ['400 : code expiré ou demandé par une autre app', { status: 400, body: {} }, 'not-finished'],
  ['403 : compte désactivé', { status: 403, body: {} }, 'disabled'],
  ['200 sans token', { status: 200, body: {} }, 'server-error'],
  ['pas de réponse', 'no-response', 'unreachable'],
])('échange refusé, %s', async (_cas, reply, error) => {
  respond(started, reply);
  await expect(run('area://login?oidc_code=code-1').result).resolves.toEqual({ ok: false, error });
});
