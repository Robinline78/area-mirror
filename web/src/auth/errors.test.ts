import { describe, expect, it } from 'vitest';
import { authErrorMessage } from './errors';

describe('authErrorMessage', () => {
  it('échec de connexion', () => {
    expect(authErrorMessage(401)).toContain('mot de passe incorrect');
  });

  it('compte désactivé', () => {
    expect(authErrorMessage(403)).toContain('désactivé par un administrateur');
  });

  it('longueur minimale du mot de passe', () => {
    expect(authErrorMessage(422)).toContain('12 caractères');
  });

  it('serveur ne répond pas', () => {
    expect(authErrorMessage(undefined)).toContain('Impossible de joindre le serveur');
  });

  it('message par défaut', () => {
    expect(authErrorMessage(500)).toBe('Une erreur est survenue. Réessayer plus tard.');
  });
});