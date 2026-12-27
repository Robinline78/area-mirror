import AsyncStorage from '@react-native-async-storage/async-storage';

import i18n, { loadSavedLanguage, setLanguage } from '.';

// Sur un PC il n'y a pas de téléphone : on fixe sa langue à l'allemand (non traduit),
// et AsyncStorage est remplacé par le faux fourni par la bibliothèque.
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'de' }],
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeEach(async () => {
  await AsyncStorage.clear();
});

test('sans choix enregistré ni langue du téléphone traduite, l’app est en français', async () => {
  await loadSavedLanguage();
  expect(i18n.language).toBe('fr');
  expect(i18n.t('login.title')).toBe('Se connecter');
});

test('la langue choisie est appliquée et retrouvée au lancement suivant', async () => {
  await setLanguage('en');
  expect(i18n.t('login.title')).toBe('Sign in');
  await expect(AsyncStorage.getItem('language')).resolves.toBe('en');

  await i18n.changeLanguage('fr'); // simule un redémarrage, avant lecture du choix
  await loadSavedLanguage();
  expect(i18n.language).toBe('en');
});

test('une adresse insérée dans un texte n’est pas échappée', async () => {
  await setLanguage('fr');
  expect(i18n.t('home.server', { address: 'http://192.168.1.10:3000' })).toBe(
    'Serveur : http://192.168.1.10:3000',
  );
});
