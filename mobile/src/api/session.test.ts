import * as SecureStore from 'expo-secure-store';

import { deleteToken, loadToken, saveToken } from './session';

// Sur un PC il n'y a pas de Keystore : on remplace expo-secure-store par un faux en mémoire.
// Le test vérifie donc où l'app range le token, pas que le téléphone le chiffre.
jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => void store.set(key, value)),
    deleteItemAsync: jest.fn(async (key: string) => void store.delete(key)),
  };
});
// AsyncStorage (utilisé seulement dans le navigateur) n'existe pas non plus sur un PC : faux fourni
// par la bibliothèque.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

test('le token est rangé dans le stockage chiffré, puis effacé à la déconnexion', async () => {
  await expect(loadToken()).resolves.toBeNull();

  await saveToken('abc');
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith('sessionToken', 'abc');
  await expect(loadToken()).resolves.toBe('abc');

  await deleteToken();
  await expect(loadToken()).resolves.toBeNull();
});
