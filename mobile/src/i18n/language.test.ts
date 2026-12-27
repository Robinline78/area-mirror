import en from './en.json';
import fr from './fr.json';
import { DEFAULT_LANGUAGE, pickLanguage } from './language';

// Aplatit { login: { title: '…' } } en { 'login.title': '…' }.
function flatten(tree: object, prefix = ''): Record<string, string> {
  const flat: Record<string, string> = {};
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix + key;
    if (typeof value === 'string') flat[path] = value;
    else Object.assign(flat, flatten(value as object, `${path}.`));
  }
  return flat;
}

// Variables {{…}} d'un texte, triées.
const variables = (text: string) => [...text.matchAll(/{{\s*(\w+)\s*}}/g)].map((m) => m[1]).sort();

describe('traductions', () => {
  const frFlat = flatten(fr);
  const enFlat = flatten(en);

  test('le français et l’anglais ont exactement les mêmes clés', () => {
    expect(Object.keys(enFlat).sort()).toEqual(Object.keys(frFlat).sort());
  });

  test('aucun texte n’est vide', () => {
    for (const text of [...Object.values(frFlat), ...Object.values(enFlat)]) {
      expect(text.trim()).not.toBe('');
    }
  });

  test('chaque texte a les mêmes variables {{…}} dans les deux langues', () => {
    for (const key of Object.keys(frFlat)) {
      expect({ key, vars: variables(enFlat[key] ?? '') }).toEqual({ key, vars: variables(frFlat[key]) });
    }
  });
});

describe('pickLanguage', () => {
  test('le choix enregistré passe avant la langue du téléphone', () => {
    expect(pickLanguage('en', ['fr'])).toBe('en');
  });

  test('sans choix enregistré, suit la première langue connue du téléphone', () => {
    expect(pickLanguage(null, ['de', 'EN', 'fr'])).toBe('en');
  });

  test('un choix enregistré inconnu est ignoré', () => {
    expect(pickLanguage('es', ['fr'])).toBe('fr');
  });

  test('sans langue connue, utilise la langue par défaut', () => {
    expect(pickLanguage(null, ['de', null])).toBe(DEFAULT_LANGUAGE);
    expect(pickLanguage(null, [])).toBe(DEFAULT_LANGUAGE);
  });
});
