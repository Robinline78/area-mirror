import { checkSession, login, logout, register } from './auth';

// Simule une réponse du serveur.
function respond(status: number, body: unknown) {
  globalThis.fetch = jest.fn(
    async () =>
      new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  );
}

// La requête envoyée par le client généré au dernier appel de fetch.
function sentRequest(): Request {
  return (globalThis.fetch as jest.Mock).mock.calls[0][0];
}

function noResponse() {
  globalThis.fetch = jest.fn(async () => {
    throw new TypeError('Network request failed');
  });
}

describe('login', () => {
  test('200 : renvoie le token de session', async () => {
    respond(200, { sessionToken: 'abc', tokenType: 'Bearer', expiresIn: 604800 });
    await expect(login('http://host', 'a@b.fr', 'secret')).resolves.toEqual({ ok: true, token: 'abc' });
    expect(sentRequest().url).toBe('http://host/auth/login');
    expect(sentRequest().method).toBe('POST');
    await expect(sentRequest().text()).resolves.toBe('{"email":"a@b.fr","password":"secret"}');
  });

  test('401 : mauvais identifiants ou compte non confirmé', async () => {
    respond(401, { statusCode: 401, message: 'Invalid credentials' });
    await expect(login('http://host', 'a@b.fr', 'faux')).resolves.toEqual({
      ok: false,
      error: 'wrong-credentials',
    });
  });

  test('403 : compte désactivé par un administrateur', async () => {
    respond(403, { statusCode: 403, message: 'This account has been disabled' });
    await expect(login('http://host', 'a@b.fr', 'secret')).resolves.toEqual({
      ok: false,
      error: 'disabled',
    });
  });

  test('422 : email ou mot de passe mal écrit', async () => {
    respond(422, { statusCode: 422 });
    await expect(login('http://host', 'pas-un-email', 'x')).resolves.toEqual({
      ok: false,
      error: 'invalid-input',
    });
  });

  test('200 sans token : réponse inattendue', async () => {
    respond(200, {});
    await expect(login('http://host', 'a@b.fr', 'secret')).resolves.toEqual({
      ok: false,
      error: 'server-error',
    });
  });

  test('pas de réponse : serveur injoignable', async () => {
    noResponse();
    await expect(login('http://host', 'a@b.fr', 'secret')).resolves.toEqual({
      ok: false,
      error: 'unreachable',
    });
  });
});

describe('register', () => {
  test('202 : compte créé', async () => {
    respond(202, { message: 'Confirmation instructions have been sent.' });
    await expect(register('http://host', 'a@b.fr', 'mot-de-passe-long')).resolves.toEqual({
      ok: true,
      confirmationUrl: undefined,
    });
    expect(sentRequest().url).toBe('http://host/auth/register');
  });

  test('202 en développement : renvoie le lien de confirmation', async () => {
    respond(202, { message: '…', confirmationUrl: 'http://localhost:8080/confirm-email?token=t' });
    await expect(register('http://host', 'a@b.fr', 'mot-de-passe-long')).resolves.toEqual({
      ok: true,
      confirmationUrl: 'http://localhost:8080/confirm-email?token=t',
    });
  });

  test('422 : mot de passe trop court', async () => {
    respond(422, { statusCode: 422 });
    await expect(register('http://host', 'a@b.fr', 'court')).resolves.toEqual({
      ok: false,
      error: 'invalid-input',
    });
  });

  test('503 : envoi des emails indisponible', async () => {
    respond(503, { statusCode: 503 });
    await expect(register('http://host', 'a@b.fr', 'mot-de-passe-long')).resolves.toEqual({
      ok: false,
      error: 'server-error',
    });
  });
});

describe('checkSession', () => {
  test('200 : session valide, renvoie l\'email', async () => {
    respond(200, { user: { id: 'u1', email: 'a@b.fr' } });
    await expect(checkSession('http://host', 'abc')).resolves.toEqual({ ok: true, email: 'a@b.fr' });
    expect(sentRequest().url).toBe('http://host/auth/me');
    expect(sentRequest().headers.get('Authorization')).toBe('Bearer abc');
  });

  test('401 : token expiré ou annulé', async () => {
    respond(401, { statusCode: 401, code: 'UNAUTHORIZED', message: 'Unauthorized' });
    await expect(checkSession('http://host', 'abc')).resolves.toEqual({ ok: false, error: 'expired' });
  });

  test('pas de réponse : serveur injoignable', async () => {
    noResponse();
    await expect(checkSession('http://host', 'abc')).resolves.toEqual({
      ok: false,
      error: 'unreachable',
    });
  });
});

describe('logout', () => {
  test('envoie le token au serveur pour annuler la session', async () => {
    globalThis.fetch = jest.fn(async () => new Response(null, { status: 204 }));
    await logout('http://host', 'abc');
    expect(sentRequest().url).toBe('http://host/auth/logout');
    expect(sentRequest().method).toBe('POST');
    expect(sentRequest().headers.get('Authorization')).toBe('Bearer abc');
  });

  test('pas de réponse : ne lève pas d\'erreur', async () => {
    noResponse();
    await expect(logout('http://host', 'abc')).resolves.toBeUndefined();
  });
});
