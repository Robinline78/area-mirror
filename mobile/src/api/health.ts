// Appelle GET /health pour vérifier que l'adresse mène bien au serveur AREA.
// Pas d'import de React Native ici : ce code se teste sans téléphone.

export type HealthResult =
  | 'ok'
  | 'database-down'
  | 'unexpected'
  | 'unreachable'
  | 'timeout';

export const HEALTH_TIMEOUT_MS = 5000;

export async function checkServerHealth(
  address: string,
  timeoutMs = HEALTH_TIMEOUT_MS,
): Promise<HealthResult> {
  // Sans délai maximum, une adresse IP qui n'existe pas fait attendre plusieurs minutes.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${address}/health`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    const body: unknown = await response.json().catch(() => null);

    if (response.status === 200 && field(body, 'status') === 'ok') return 'ok';
    if (response.status === 503 && field(body, 'database') === 'unavailable') return 'database-down';
    return 'unexpected';
  } catch {
    return controller.signal.aborted ? 'timeout' : 'unreachable';
  } finally {
    clearTimeout(timer);
  }
}

function field(body: unknown, key: string): unknown {
  return typeof body === 'object' && body !== null ? (body as Record<string, unknown>)[key] : undefined;
}
