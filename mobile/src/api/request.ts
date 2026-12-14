// Outils communs aux appels qui demandent une session (auth.ts, workflows.ts).

// Le token de session s'envoie dans l'en-tête « Authorization: Bearer <token> » (ADR-0003).
export function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}

const TIMEOUT_MS = 10000;

// Sans délai maximum, une adresse injoignable fait attendre plusieurs minutes.
// Le client généré ne lève pas d'erreur : sans réponse, `response` est vide.
export async function withTimeout<T>(call: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await call(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}
