// POC-3 : où l'app garde le token, quand elle le supprime, et refus du HTTP en release.
// Sous Node, SecureStore est une version en mémoire : on vérifie OÙ l'app écrit le token,
// pas que le Keystore Android le chiffre vraiment.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import { PASSWORD, SERVER, TOKEN, fakeServer, resetPhone, signIn, startApp } from '../test/helpers';

let server: ReturnType<typeof fakeServer>;
beforeEach(async () => {
  await resetPhone();
  server = fakeServer();
});

// Tout ce que l'app a écrit dans AsyncStorage (le stockage NON chiffré), en un seul texte.
async function everythingInAsyncStorage() {
  const keys = await AsyncStorage.getAllKeys();
  return JSON.stringify(await AsyncStorage.multiGet(keys));
}

test('Le token est dans SecureStore, jamais dans AsyncStorage ; le mot de passe n’est stocké nulle part', async () => {
  const user = await startApp();
  await signIn(user);
  await screen.findByText('Mes workflows');

  expect(await SecureStore.getItemAsync('token')).toBe(TOKEN);
  const stored = await everythingInAsyncStorage();
  expect(stored).toContain(SERVER); // l'adresse du serveur, elle, est bien dans AsyncStorage
  expect(stored).not.toContain(TOKEN);
  expect(stored).not.toContain(PASSWORD);
});

test('Se déconnecter supprime le token du téléphone', async () => {
  const user = await startApp();
  await signIn(user);
  await user.press(await screen.findByRole('button', { name: 'Se déconnecter' }));

  expect(await screen.findByText('Connexion à AREA')).toBeOnTheScreen();
  expect(await SecureStore.getItemAsync('token')).toBeNull();
});

test('Un token refusé par le serveur (401) est supprimé et on revient à la connexion', async () => {
  await SecureStore.setItemAsync('token', TOKEN); // session d'un lancement précédent
  await AsyncStorage.setItem('serverUrl', SERVER);
  server.tokenValid = false; // ... mais le serveur ne l'accepte plus

  await startApp();
  expect(await screen.findByText('Connexion à AREA')).toBeOnTheScreen();
  await waitFor(async () => expect(await SecureStore.getItemAsync('token')).toBeNull());
});

test('Dans l’APK de release, une adresse http:// est refusée avant toute requête', async () => {
  const user = await startApp(false); // allowHttp = false, comme en release
  await signIn(user, SERVER); // SERVER est en http://

  expect(await screen.findByRole('alert')).toHaveTextContent(/pas sécurisée/);
  expect(server.requests).toEqual([]);
});
