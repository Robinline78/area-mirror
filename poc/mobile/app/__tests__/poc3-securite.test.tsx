// POC-3 : où l'app garde le token, quand elle l'efface, et refus du HTTP en release.
// Sous Node, SecureStore est une doublure : on vérifie OÙ l'app écrit, pas que le Keystore chiffre.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { screen, waitFor } from '@testing-library/react-native';

import { KEYS } from '../src/storage';
import { connectServer, login, resetDevice, secureStore, startApp, startServer } from '../test/helpers';

async function asyncStorageDump(): Promise<string> {
  return JSON.stringify(await AsyncStorage.multiGet(await AsyncStorage.getAllKeys()));
}

describe('POC-3 Sécurité', () => {
  let ctx: Awaited<ReturnType<typeof startServer>>;
  beforeEach(async () => {
    await resetDevice();
    ctx = await startServer();
  });
  afterEach(() => ctx.server.close());

  async function loggedIn() {
    const user = await startApp();
    await connectServer(user, ctx.url);
    await screen.findByText(/Connecté :/);
    await login(user);
    await screen.findByText('Issue GitHub → message Discord');
    return user;
  }

  test('Le token est dans SecureStore (Keystore), jamais dans AsyncStorage ; le mot de passe nulle part', async () => {
    await loggedIn();
    const token = secureStore.get(KEYS.token);
    expect(token).toBeTruthy();
    const dump = await asyncStorageDump();
    expect(dump).toContain(ctx.url); // témoin : l'adresse du serveur, non sensible, est bien là
    expect(dump).not.toContain(token);
    expect(dump + JSON.stringify([...secureStore])).not.toContain('area-poc-only');
  });

  test('La déconnexion efface le token', async () => {
    const user = await loggedIn();
    await user.press(screen.getByRole('tab', { name: 'Réglages' }));
    await user.press(screen.getByRole('button', { name: 'Se déconnecter' }));
    await screen.findByLabelText('Mot de passe');
    expect(secureStore.has(KEYS.token)).toBe(false);
  });

  test('Un token refusé par le serveur (401) est effacé', async () => {
    const user = await loggedIn();
    ctx.server.reset(); // le serveur oublie les sessions : le token devient invalide
    await user.press(screen.getByRole('button', { name: 'Actualiser' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Session expirée/);
    await waitFor(() => expect(secureStore.has(KEYS.token)).toBe(false));
  });

  test('En release, une adresse http:// est refusée sans qu’aucune requête parte', async () => {
    const user = await startApp(false); // allowHttp = false, comme un build de production
    await connectServer(user, ctx.url);
    expect(await screen.findByRole('alert')).toHaveTextContent(/pas sécurisée/);
    expect(ctx.server.state.requests).toHaveLength(0);
  });
});
