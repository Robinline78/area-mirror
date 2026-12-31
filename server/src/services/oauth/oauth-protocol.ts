import type { OAuthProviderConfig } from '../catalog/service-definition.js';

export interface OAuthTokenResponse {
  access_token?: unknown;
  refresh_token?: unknown;
  expires_in?: unknown;
  refresh_token_expires_in?: unknown;
  scope?: unknown;
  error?: unknown;
}

export type OAuthTokenRequestResult =
  { ok: true; data: OAuthTokenResponse } | { ok: false; error?: string };

export async function requestOAuthToken(
  config: OAuthProviderConfig,
  grant: Record<string, string>,
  fetchFn: typeof fetch = fetch,
): Promise<OAuthTokenRequestResult> {
  const body = new URLSearchParams(grant);
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/x-www-form-urlencoded',
  };
  const authMethod = config.tokenAuthMethod ?? 'client_secret_post';
  if (authMethod === 'client_secret_post') {
    body.set('client_id', config.clientId);
    if (config.clientSecret) body.set('client_secret', config.clientSecret);
  } else if (config.clientSecret) {
    headers.Authorization = basicAuth(config);
  } else {
    body.set('client_id', config.clientId);
  }

  let response: Response;
  try {
    response = await fetchFn(config.tokenUrl, {
      method: 'POST',
      headers,
      body,
      redirect: 'error',
    });
  } catch {
    return { ok: false };
  }
  const result: unknown = await response.json().catch(() => null);
  const data = isRecord(result) ? (result as OAuthTokenResponse) : {};
  if (
    response.ok &&
    typeof data.access_token === 'string' &&
    data.access_token.length > 0
  ) {
    return { ok: true, data };
  }
  return {
    ok: false,
    error: typeof data.error === 'string' ? data.error : undefined,
  };
}

export async function revokeOAuthToken(
  config: OAuthProviderConfig,
  accessToken: string,
  fetchFn: typeof fetch = fetch,
): Promise<boolean> {
  const revoke = config.revocation;
  if (!revoke?.url) return false;

  const tokenField = revoke.tokenField ?? 'token';
  const values: Record<string, string> = { [tokenField]: accessToken };
  const headers: Record<string, string> = { Accept: 'application/json' };
  const authMethod = revoke.clientAuth ?? 'client_secret_post';
  if (authMethod === 'client_secret_post') {
    values.client_id = config.clientId;
    if (config.clientSecret) values.client_secret = config.clientSecret;
  } else if (config.clientSecret) {
    headers.Authorization = basicAuth(config);
  } else {
    values.client_id = config.clientId;
  }

  let body: string | URLSearchParams;
  if (revoke.bodyFormat === 'json') {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(values);
  } else {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams(values);
  }
  try {
    const response = await fetchFn(revoke.url, {
      method: revoke.method ?? 'POST',
      headers,
      body,
      redirect: 'error',
    });
    return response.ok;
  } catch {
    return false;
  }
}

export function dateAfterSeconds(
  seconds: unknown,
  now = new Date(),
): Date | null {
  const value =
    typeof seconds === 'number'
      ? seconds
      : typeof seconds === 'string' && seconds.trim()
        ? Number(seconds)
        : Number.NaN;
  if (!Number.isFinite(value) || value <= 0) return null;
  const date = new Date(now.getTime() + value * 1000);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function nonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export function isInvalidGrant(error: string | undefined): boolean {
  return error === 'invalid_grant' || error === 'bad_refresh_token';
}

function basicAuth(config: OAuthProviderConfig): string {
  const credentials = `${config.clientId}:${config.clientSecret ?? ''}`;
  return `Basic ${Buffer.from(credentials).toString('base64')}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
