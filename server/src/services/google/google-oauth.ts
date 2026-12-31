import type { OAuthProviderConfig } from '../catalog/service-definition.js';

/**
 * Configuration OAuth commune aux services Google (Drive, Gmail...) : un seul client OAuth,
 * une URI de retour et des portées par service. Lue à chaque accès, comme pour GitHub.
 */
export function googleOAuth(
  serviceId: string,
  scopes: readonly string[],
): OAuthProviderConfig {
  return {
    // Sans access_type=offline, Google ne donne pas de refresh token : les workflows
    // s'arrêteraient au bout d'une heure. prompt=consent en redonne un à chaque reconnexion.
    authorizationUrl:
      'https://accounts.google.com/o/oauth2/v2/auth?access_type=offline&prompt=consent',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    get clientId() {
      return process.env.GOOGLE_OAUTH_CLIENT_ID ?? '';
    },
    get clientSecret() {
      return process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? '';
    },
    get redirectUri() {
      return (
        process.env[`${serviceId.toUpperCase()}_OAUTH_REDIRECT_URI`] ||
        `http://localhost:3000/services/oauth/callback/${serviceId}`
      );
    },
    scopes,
    pkce: true,
    tokenAuthMethod: 'client_secret_post',
    revocation: { url: 'https://oauth2.googleapis.com/revoke' },
  };
}
