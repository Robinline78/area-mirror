import { describe, expect, it } from 'vitest';
import { formatDuration, requestError } from './format';

describe('format Duration', () => {
  it('shows milliseconds under one second', () => {
    expect(formatDuration(40)).toBe('40 ms');
  });

  it('shows seconds from one second', () => {
    expect(formatDuration(1500)).toBe('1.5 s');
  });

  it('shows dash while running', () => {
    expect(formatDuration(null)).toBe('—');
  });
});

describe('requestError', () => {
  it('log in again on 401', () => {
    expect(requestError(401)).toBe('Session expirée : reconnecte-toi.');
  });

  it('default message when server not answer', () => {
    expect(requestError(undefined)).toBe("Impossible de joindre le serveur. Réessaie plus tard.");
  });
});