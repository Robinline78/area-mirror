// Typage des clés de traduction : t('login.titre') (clé inconnue) ne compile pas.
import 'i18next';

import type fr from './fr.json';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: typeof fr };
  }
}
