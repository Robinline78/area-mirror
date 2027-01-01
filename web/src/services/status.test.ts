import { describe, expect, it } from 'vitest';
import type { OAuthSubscriptionDto } from '../api/client';
import { serviceError, subscriptionStatus } from './status';

function subscription(status: OAuthSubscriptionDto['status'], connected = false): OAuthSubscriptionDto {
  return { serviceId: 'drive', status, connected };
}

describe('subscriptionStatus', () => {
  it('connected account', () => {
    expect(subscriptionStatus(200, subscription('ACTIVE', true))).toBe('connected');
  });

  it('access expired or removed by provider', () => {
    expect(subscriptionStatus(200, subscription('NEEDS_REAUTH'))).toBe('reconnect');
  });

  it('never connected, or disconnected by the user', () => {
    expect(subscriptionStatus(200, subscription('DISCONNECTED'))).toBe('disconnected');
    expect(subscriptionStatus(200, subscription('REVOKED'))).toBe('disconnected');
  });

  it('server without the OAuth keys of service', () => {
    expect(subscriptionStatus(503, undefined)).toBe('notConfigured');
  });

  it('no status when the request failed', () => {
    expect(subscriptionStatus(401, undefined)).toBeUndefined();
    expect(subscriptionStatus(undefined, undefined)).toBeUndefined();
  });
});

describe('serviceError', () => {
  it('log in again on 401', () => {
    expect(serviceError(401)).toBe('Session expirée : reconnecte-toi.');
  });

  it('server unreachable', () => {
    expect(serviceError(undefined)).toBe('Impossible de joindre le serveur. Réessaie plus tard.');
  });
});