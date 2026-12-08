// Les modules natifs du téléphone n'existent pas sous Node : on les remplace par des versions
// en mémoire. Les tests peuvent ainsi vérifier OÙ l'app range le token (SecureStore ou AsyncStorage).

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: async (key: string) => store.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void store.set(key, value),
    deleteItemAsync: async (key: string) => void store.delete(key),
  };
});

// Le « téléphone » des tests est réglé en français.
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'fr' }] }));
