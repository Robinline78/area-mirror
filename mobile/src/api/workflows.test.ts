import { listWorkflows, setWorkflowEnabled } from './workflows';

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

const workflow = {
  id: 'w1',
  name: 'Rappel du matin',
  enabled: true,
  nodes: [],
  createdAt: '2026-12-14T10:00:00.000Z',
  updatedAt: '2026-12-14T10:00:00.000Z',
};

describe('listWorkflows', () => {
  test('200 : renvoie les workflows, avec le token de session', async () => {
    respond(200, [workflow, { ...workflow, id: 'w2', name: 'Veille', enabled: false }]);
    await expect(listWorkflows('http://host', 'abc')).resolves.toEqual({
      ok: true,
      workflows: [
        { id: 'w1', name: 'Rappel du matin', enabled: true },
        { id: 'w2', name: 'Veille', enabled: false },
      ],
    });
    expect(sentRequest().url).toBe('http://host/workflows');
    expect(sentRequest().method).toBe('GET');
    expect(sentRequest().headers.get('Authorization')).toBe('Bearer abc');
  });

  test('200 avec une liste vide : aucun workflow', async () => {
    respond(200, []);
    await expect(listWorkflows('http://host', 'abc')).resolves.toEqual({ ok: true, workflows: [] });
  });

  test('401 : session expirée', async () => {
    respond(401, { statusCode: 401, code: 'UNAUTHORIZED' });
    await expect(listWorkflows('http://host', 'abc')).resolves.toEqual({
      ok: false,
      error: 'expired',
    });
  });

  test('500 : erreur du serveur', async () => {
    respond(500, { statusCode: 500 });
    await expect(listWorkflows('http://host', 'abc')).resolves.toEqual({
      ok: false,
      error: 'server-error',
    });
  });

  test('pas de réponse : serveur injoignable', async () => {
    noResponse();
    await expect(listWorkflows('http://host', 'abc')).resolves.toEqual({
      ok: false,
      error: 'unreachable',
    });
  });
});

describe('setWorkflowEnabled', () => {
  test('200 : envoie PATCH /workflows/:id/enabled et renvoie le nouvel état', async () => {
    respond(200, { ...workflow, enabled: false });
    await expect(setWorkflowEnabled('http://host', 'abc', 'w1', false)).resolves.toEqual({
      ok: true,
      enabled: false,
    });
    expect(sentRequest().url).toBe('http://host/workflows/w1/enabled');
    expect(sentRequest().method).toBe('PATCH');
    expect(sentRequest().headers.get('Authorization')).toBe('Bearer abc');
    await expect(sentRequest().text()).resolves.toBe('{"enabled":false}');
  });

  test('401 : session expirée', async () => {
    respond(401, { statusCode: 401 });
    await expect(setWorkflowEnabled('http://host', 'abc', 'w1', true)).resolves.toEqual({
      ok: false,
      error: 'expired',
    });
  });

  test('404 : workflow supprimé entre-temps', async () => {
    respond(404, { statusCode: 404, code: 'NOT_FOUND' });
    await expect(setWorkflowEnabled('http://host', 'abc', 'w1', true)).resolves.toEqual({
      ok: false,
      error: 'not-found',
    });
  });

  test('pas de réponse : serveur injoignable', async () => {
    noResponse();
    await expect(setWorkflowEnabled('http://host', 'abc', 'w1', true)).resolves.toEqual({
      ok: false,
      error: 'unreachable',
    });
  });
});
