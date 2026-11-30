// Doublures des modules natifs, qui n'existent pas sous Node.
// Elles gardent les valeurs en mémoire pour que les tests puissent vérifier OÙ l'app écrit
// (SecureStore ou AsyncStorage). Le chiffrement réel par le Keystore se vérifie sur téléphone.

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    __store: store,
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void store.delete(k)),
  };
});

// Téléphone réglé en français : la langue de départ des tests est donc le français.
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'fr', languageTag: 'fr-FR' }],
}));

// Remet le fetch de Node (voir jest.env.js).
const node = (globalThis as any).__node;
Object.assign(globalThis, node);
