// Connexion avec un compte Google : appels à /auth/oidc, avec le client généré (npm run api).
// Pas d'import de React Native ici : ce code se teste sans téléphone.
import { oidcControllerAuthorize, oidcControllerExchange } from './generated';
import { withTimeout } from './request';

export type GoogleLoginError =
  | 'not-finished' // navigateur fermé, accès refusé, ou demande expirée
  | 'link-required' // un compte AREA avec mot de passe existe déjà pour cet email
  | 'not-configured' // le serveur n'a pas les identifiants Google
  | 'disabled' // compte désactivé par un administrateur
  | 'unreachable'
  | 'server-error';

export type GoogleLoginResult = { ok: true; token: string } | { ok: false; error: GoogleLoginError };

// PKCE : "verifier" est une valeur secrète, "challenge" son empreinte (voir src/pkce.ts).
export type Pkce = { verifier: string; challenge: string };

// Ouvre Google dans le navigateur, puis échange le code reçu au retour contre une session.
// Une autre app pourrait recevoir ou imiter le lien de retour. Le code seul ne sert donc à rien :
// le serveur demande aussi "verifier", qui ne quitte l'app que pour cet échange.
export async function loginWithGoogle(
  address: string,
  returnUrl: string,
  pkce: Pkce,
  openBrowser: (url: string) => Promise<string | null>, // adresse de retour, null si fermé
): Promise<GoogleLoginResult> {
  const start = await withTimeout((signal) =>
    oidcControllerAuthorize({
      baseUrl: address,
      body: { returnUrl, codeChallenge: pkce.challenge },
      signal,
    }),
  );
  if (!start.response) return failure('unreachable');
  if (start.response.status === 503) return failure('not-configured');
  const authorizationUrl = start.data?.authorizationUrl;
  if (start.response.status !== 200 || typeof authorizationUrl !== 'string') {
    return failure('server-error');
  }

  const returnedUrl = await openBrowser(authorizationUrl);
  if (returnedUrl === null) return failure('not-finished');
  const params = new URL(returnedUrl).searchParams;
  if (params.get('oidc') === 'link_required') return failure('link-required');
  const code = params.get('oidc_code');
  if (!code) return failure('not-finished');

  const { data, response } = await withTimeout((signal) =>
    oidcControllerExchange({
      baseUrl: address,
      body: { code, codeVerifier: pkce.verifier },
      signal,
    }),
  );
  if (!response) return failure('unreachable');
  const token = data?.sessionToken;
  if (response.status === 200 && typeof token === 'string') return { ok: true, token };
  if (response.status === 400) return failure('not-finished');
  if (response.status === 403) return failure('disabled');
  return failure('server-error');
}

function failure(error: GoogleLoginError) {
  return { ok: false, error } as const;
}
