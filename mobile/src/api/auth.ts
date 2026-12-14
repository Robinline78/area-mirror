// Inscription, connexion, session et déconnexion : appels à /auth/register, /auth/login,
// /auth/me et /auth/logout, avec le client généré depuis l'OpenAPI du serveur (npm run api).
// Pas d'import de React Native ici : ce code se teste sans téléphone.
import {
  authControllerLogin,
  authControllerLogout,
  authControllerMe,
  authControllerRegister,
} from './generated';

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
  const { data, response } = await withTimeout((signal) =>
    authControllerRegister({ baseUrl: address, body: { email, password }, signal }),
  );
  if (!response) return { ok: false, error: 'unreachable' };

  // 202 : compte créé. En développement, sans email configuré, le serveur renvoie
  // directement le lien de confirmation.
  if (response.status === 202) return { ok: true, confirmationUrl: data?.confirmationUrl };
  if (response.status === 422) return { ok: false, error: 'invalid-input' };
  return { ok: false, error: 'server-error' };
}

export async function login(address: string, email: string, password: string): Promise<LoginResult> {
  const { data, response } = await withTimeout((signal) =>
    authControllerLogin({ baseUrl: address, body: { email, password }, signal }),
  );
  if (!response) return { ok: false, error: 'unreachable' };

  const token = data?.sessionToken;
  if (response.status === 200 && typeof token === 'string') return { ok: true, token };
  if (response.status === 401) return { ok: false, error: 'wrong-credentials' };
  if (response.status === 422) return { ok: false, error: 'invalid-input' };
  return { ok: false, error: 'server-error' };
}

export type SessionResult =
  | { ok: true; email: string }
  | { ok: false; error: 'expired' | 'unreachable' | 'server-error' };

// Le serveur accepte-t-il encore ce token ? 401 : expiré (7 jours) ou annulé par une déconnexion.
export async function checkSession(address: string, token: string): Promise<SessionResult> {
  const { data, response } = await withTimeout((signal) =>
    authControllerMe({ baseUrl: address, headers: bearer(token), signal }),
  );
  if (!response) return { ok: false, error: 'unreachable' };

  const email = data?.user?.email;
  if (response.status === 200 && typeof email === 'string') return { ok: true, email };
  if (response.status === 401) return { ok: false, error: 'expired' };
  return { ok: false, error: 'server-error' };
}

// Demande au serveur d'annuler la session : le token ne marchera plus, même s'il a été copié.
// Si le serveur ne répond pas, on ne fait rien de plus : l'app efface le token quand même.
export async function logout(address: string, token: string): Promise<void> {
  await withTimeout((signal) =>
    authControllerLogout({ baseUrl: address, headers: bearer(token), signal }),
  );
}

// Le token de session s'envoie dans l'en-tête « Authorization: Bearer <token> » (ADR-0003).
function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}

const TIMEOUT_MS = 10000;

// Sans délai maximum, une adresse injoignable fait attendre plusieurs minutes.
// Le client généré ne lève pas d'erreur : sans réponse, `response` est vide.
async function withTimeout<T>(call: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await call(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}
