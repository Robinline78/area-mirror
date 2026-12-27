// Initialise i18next avec les traductions FR/EN de l'app.
// Les clés sont rangées par écran (login.*, settings.*…) pour pouvoir être reprises par le web.
import { getLocales } from 'expo-localization';
import i18n, { type ParseKeys } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { loadLanguage, saveLanguage } from '../api/storage';
import en from './en.json';
import fr from './fr.json';
import { DEFAULT_LANGUAGE, type Language, pickLanguage } from './language';

// Une clé de fr.json, par exemple 'login.title'. Les écrans gardent la clé d'un message plutôt que
// son texte : il change de langue avec le reste de l'écran.
export type TranslationKey = ParseKeys;

export const resources = {
  fr: { translation: fr },
  en: { translation: en },
} as const;

const deviceLanguages = () => getLocales().map((locale) => locale.languageCode);

void i18n.use(initReactI18next).init({
  resources,
  // Langue du téléphone en attendant de lire le choix enregistré (voir loadSavedLanguage).
  lng: pickLanguage(null, deviceLanguages()),
  fallbackLng: DEFAULT_LANGUAGE,
  // Traductions déjà en mémoire : t() est utilisable dès la fin de ce fichier.
  initAsync: false,
  // React échappe déjà le texte : sans ça, le « / » d'une adresse deviendrait « &#x2F; ».
  interpolation: { escapeValue: false },
});

// Applique la langue choisie dans les réglages, s'il y en a une.
export async function loadSavedLanguage(): Promise<void> {
  const saved = await loadLanguage().catch(() => null);
  const language = pickLanguage(saved, deviceLanguages());
  if (language !== i18n.language) await i18n.changeLanguage(language);
}

// Change la langue de l'app et la garde pour les prochains lancements.
export async function setLanguage(language: Language): Promise<void> {
  await i18n.changeLanguage(language);
  await saveLanguage(language);
}

export default i18n;
