// Choix de la langue de l'app.
// Pas d'import de React Native ici : ce code se teste sans téléphone.

export const LANGUAGES = ['fr', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

// Langue utilisée quand ni le choix enregistré ni le téléphone ne donnent une langue connue.
export const DEFAULT_LANGUAGE: Language = 'fr';

export function isLanguage(value: string | null | undefined): value is Language {
  return LANGUAGES.some((language) => language === value);
}

// Le choix fait dans les réglages passe avant la langue du téléphone.
// deviceLanguages : codes de langue du téléphone, du préféré au moins préféré (« fr », « en »…).
export function pickLanguage(
  saved: string | null,
  deviceLanguages: readonly (string | null)[],
): Language {
  if (isLanguage(saved)) return saved;
  for (const code of deviceLanguages) {
    const language = code?.toLowerCase();
    if (isLanguage(language)) return language;
  }
  return DEFAULT_LANGUAGE;
}
