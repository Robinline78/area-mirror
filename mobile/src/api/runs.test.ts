import { getRun, listRuns } from './runs';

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

const succeeded = {
  id: 'r1',
  status: 'SUCCEEDED',
  error: null,
  startedAt: '2026-12-30T08:00:00.000Z',
  finishedAt: '2026-12-30T08:00:01.200Z',
  durationMs: 1200,
};
const running = { id: 'r2', status: 'RUNNING', startedAt: '2026-12-30T09:00:00.000Z' };

// Les deux routes traitent les erreurs de la même façon.
const calls = {
  listRuns: () => listRuns('http://host', 'abc', 'w1'),
  getRun: () => getRun('http://host', 'abc', 'w1', 'r1'),
};

describe.each(Object.entries(calls))('%s, erreurs', (_name, call) => {
  test.each([
    [401, 'expired'],
    [404, 'not-found'],
    [500, 'server-error'],
  ])('%i : %s', async (status, error) => {
    respond(status, { statusCode: status });
    await expect(call()).resolves.toEqual({ ok: false, error });
  });

  test('200 avec une réponse inattendue : erreur du serveur', async () => {
    respond(200, {});
    await expect(call()).resolves.toEqual({ ok: false, error: 'server-error' });
  });

  test('pas de réponse : serveur injoignable', async () => {
    noResponse();
    await expect(call()).resolves.toEqual({ ok: false, error: 'unreachable' });
  });
});

describe('listRuns', () => {
  test('200 : renvoie les exécutions, avec le token de session', async () => {
    respond(200, [running, succeeded]);
    await expect(calls.listRuns()).resolves.toEqual({
      ok: true,
      data: [
        { ...running, error: null, durationMs: null },
        {
          id: 'r1',
          status: 'SUCCEEDED',
          error: null,
          startedAt: '2026-12-30T08:00:00.000Z',
          durationMs: 1200,
        },
      ],
    });
    expect(sentRequest().url).toBe('http://host/workflows/w1/runs?limit=20');
    expect(sentRequest().method).toBe('GET');
    expect(sentRequest().headers.get('Authorization')).toBe('Bearer abc');
  });

  test('200 avec une liste vide : aucune exécution', async () => {
    respond(200, []);
    await expect(calls.listRuns()).resolves.toEqual({ ok: true, data: [] });
  });
});

describe('getRun', () => {
  const step = {
    nodeKey: 'node_2',
    nodeType: 'discord.send_webhook_message',
    status: 'FAILED',
    input: { content: 'Bonjour' },
    output: null,
    error: 'Webhook refused',
    startedAt: '2026-12-30T08:00:00.000Z',
    finishedAt: '2026-12-30T08:00:00.300Z',
    durationMs: 300,
  };

  test('200 : renvoie le résultat de chaque nœud, avec le token de session', async () => {
    respond(200, {
      ...succeeded,
      status: 'FAILED',
      error: 'node_2: Webhook refused',
      workflowId: 'w1',
      steps: [step],
      stepsPurged: false,
    });
    await expect(calls.getRun()).resolves.toEqual({
      ok: true,
      data: {
        id: 'r1',
        status: 'FAILED',
        error: 'node_2: Webhook refused',
        startedAt: '2026-12-30T08:00:00.000Z',
        durationMs: 1200,
        steps: [
          {
            key: 'node_2',
            type: 'discord.send_webhook_message',
            status: 'FAILED',
            error: 'Webhook refused',
            durationMs: 300,
          },
        ],
        stepsPurged: false,
      },
    });
    expect(sentRequest().url).toBe('http://host/workflows/w1/runs/r1');
    expect(sentRequest().headers.get('Authorization')).toBe('Bearer abc');
  });

  test('200 : signale un détail supprimé par le serveur', async () => {
    respond(200, { ...succeeded, workflowId: 'w1', steps: [], stepsPurged: true });
    await expect(calls.getRun()).resolves.toMatchObject({
      ok: true,
      data: { steps: [], stepsPurged: true },
    });
  });
});
