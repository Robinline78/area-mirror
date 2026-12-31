import type { ServiceDefinition } from '../catalog/service-definition.js';

/** GitHub OAuth registration; connector nodes can use the stored delegated token. */
export const githubService: ServiceDefinition = {
  id: 'github',
  name: 'GitHub',
  description: 'Connect a GitHub account to authorize AREA.',
  auth: 'oauth2',
  oauth: {
    authorizationUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    get clientId() {
      return process.env.GITHUB_OAUTH_CLIENT_ID ?? '';
    },
    get clientSecret() {
      return process.env.GITHUB_OAUTH_CLIENT_SECRET ?? '';
    },
    get redirectUri() {
      return (
        process.env.GITHUB_OAUTH_REDIRECT_URI ??
        'http://localhost:3000/services/oauth/callback/github'
      );
    },
    pkce: true,
    tokenAuthMethod: 'client_secret_post',
    revocation: {
      get url() {
        return `https://api.github.com/applications/${process.env.GITHUB_OAUTH_CLIENT_ID ?? ''}/grant`;
      },
      method: 'DELETE',
      clientAuth: 'client_secret_basic',
      bodyFormat: 'json',
      tokenField: 'access_token',
    },
  },
  actions: [],
  reactions: [],
};
