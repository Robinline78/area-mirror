// Appelle GET /health pour vérifier que l'adresse mène bien au serveur AREA,
// avec le client généré depuis l'OpenAPI du serveur (npm run api).
// Pas d'import de React Native ici : ce code se teste sans téléphone.
import { healthControllerCheck } from './generated';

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
    const { data, error, response } = await healthControllerCheck({
      baseUrl: address,
      signal: controller.signal,
    });
    // Le client généré ne lève pas d'erreur : sans réponse, `response` est vide.
    if (!response) return controller.signal.aborted ? 'timeout' : 'unreachable';

    if (response.status === 200 && data?.status === 'ok') return 'ok';
    if (response.status === 503 && error?.code === 'SERVICE_UNAVAILABLE') return 'database-down';
    return 'unexpected';
  } finally {
    clearTimeout(timer);
  }
}
