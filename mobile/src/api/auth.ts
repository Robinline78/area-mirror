// Inscription et connexion : appels à POST /auth/register et POST /auth/login.
// Pas d'import de React Native ici : ce code se teste sans téléphone.

export type RegisterResult =
  | { ok: true; confirmationUrl?: string }
  | { ok: false; error: AuthError };

export type LoginResult = { ok: true; token: string } | { ok: false; error: AuthError };

export type AuthError =
  | 'invalid-input' // 422 : email mal écrit, ou mot de passe trop court
  | 'wrong-credentials' // 401 : mauvais mot de passe, ou compte pas encore confirmé
  | 'unreachable' // pas de réponse du serveur
  | 'server-error'; // toute autre réponse

export async function register(
  address: string,
  email: string,
  password: string,
): Promise<RegisterResult> {
  const response = await postJson(`${address}/auth/register`, { email, password });
  if (response === null) return { ok: false, error: 'unreachable' };

  // 202 : compte créé. En développement, sans email configuré, le serveur renvoie
  // directement le lien de confirmation.
  if (response.status === 202) {
    const url = response.body?.confirmationUrl;
    return { ok: true, confirmationUrl: typeof url === 'string' ? url : undefined };
  }
  if (response.status === 422) return { ok: false, error: 'invalid-input' };
  return { ok: false, error: 'server-error' };
}

export async function login(address: string, email: string, password: string): Promise<LoginResult> {
  const response = await postJson(`${address}/auth/login`, { email, password });
  if (response === null) return { ok: false, error: 'unreachable' };

  const token = response.body?.sessionToken;
  if (response.status === 200 && typeof token === 'string') return { ok: true, token };
  if (response.status === 401) return { ok: false, error: 'wrong-credentials' };
  if (response.status === 422) return { ok: false, error: 'invalid-input' };
  return { ok: false, error: 'server-error' };
}

const TIMEOUT_MS = 10000;

// Envoie du JSON au serveur. Renvoie null si le serveur ne répond pas.
async function postJson(
  url: string,
  data: unknown,
): Promise<{ status: number; body: Record<string, unknown> | null } | null> {
  // Sans délai maximum, une adresse injoignable fait attendre plusieurs minutes.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(data),
      signal: controller.signal,
    });
    const body: unknown = await response.json().catch(() => null);
    const isObject = typeof body === 'object' && body !== null;
    return { status: response.status, body: isObject ? (body as Record<string, unknown>) : null };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
