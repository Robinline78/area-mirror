// Traductions : l'app démarre dans la langue du téléphone (français, sinon anglais).
import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';
import fr from './locales/fr.json';

i18n.use(initReactI18next).init({
  resources: { fr: { translation: fr }, en: { translation: en } },
  lng: getLocales()[0]?.languageCode === 'fr' ? 'fr' : 'en',
  fallbackLng: 'en',
  initAsync: false,
});

export default i18n;
