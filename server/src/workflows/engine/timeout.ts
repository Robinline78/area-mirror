export const DEFAULT_TIMEOUT_MS = 30_000;

/** Rejette après `timeoutMs` et annule le signal, pour arrêter aussi l'appel HTTP en cours. */
export async function withTimeout<T>(
  task: (signal: AbortSignal) => Promise<T>,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`Timed out after ${timeoutMs} ms`));
    }, timeoutMs);
  });
  try {
    return await Promise.race([task(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

const MAX_ERROR_LENGTH = 500;

// Seulement le message : un objet d'erreur HTTP peut contenir le header Authorization.
export function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : 'Unknown error';
  return message.slice(0, MAX_ERROR_LENGTH);
}
