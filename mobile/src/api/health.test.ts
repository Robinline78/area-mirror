import { checkServerHealth } from './health';

// Simule une réponse du serveur à GET /health.
function respond(status: number, body: unknown) {
  globalThis.fetch = jest.fn(async () => ({ status, json: async () => body }) as unknown as Response);
}

test('200 avec status ok : serveur joignable', async () => {
  respond(200, { status: 'ok', database: 'ok' });
  await expect(checkServerHealth('http://192.168.1.10:3000')).resolves.toBe('ok');
  expect(globalThis.fetch).toHaveBeenCalledWith('http://192.168.1.10:3000/health', expect.anything());
});

test('503 du serveur AREA : base de données indisponible', async () => {
  respond(503, { status: 'error', database: 'unavailable' });
  await expect(checkServerHealth('http://host')).resolves.toBe('database-down');
});

test("autre réponse : ce n'est pas le serveur AREA", async () => {
  respond(404, { message: 'Cannot GET /health' });
  await expect(checkServerHealth('http://host')).resolves.toBe('unexpected');
});

test('aucune réponse : serveur injoignable', async () => {
  globalThis.fetch = jest.fn(async () => {
    throw new TypeError('Network request failed');
  });
  await expect(checkServerHealth('http://host')).resolves.toBe('unreachable');
});

test('pas de réponse dans le délai : timeout', async () => {
  // Ne répond jamais, sauf pour signaler l'abandon de la requête.
  globalThis.fetch = jest.fn(
    (_url: unknown, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      }),
  );
  await expect(checkServerHealth('http://host', 10)).resolves.toBe('timeout');
});
