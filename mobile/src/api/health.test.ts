import { checkServerHealth } from './health';

// Simule une réponse du serveur à GET /health.
function respond(status: number, body: unknown) {
  globalThis.fetch = jest.fn(
    async () =>
      new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  );
}

test('200 avec status ok : serveur joignable', async () => {
  respond(200, { status: 'ok', database: 'ok' });
  await expect(checkServerHealth('http://192.168.1.10:3000')).resolves.toBe('ok');
  const request: Request = (globalThis.fetch as jest.Mock).mock.calls[0][0];
  expect(request.url).toBe('http://192.168.1.10:3000/health');
});

test('503 du serveur AREA : base de données indisponible', async () => {
  respond(503, { statusCode: 503, code: 'SERVICE_UNAVAILABLE', message: 'Service unavailable' });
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
    (request: RequestInfo | URL) =>
      new Promise<Response>((_resolve, reject) => {
        (request as Request).signal.addEventListener('abort', () => reject(new Error('aborted')));
      }),
  );
  await expect(checkServerHealth('http://host', 10)).resolves.toBe('timeout');
});
