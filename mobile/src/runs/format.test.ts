import { formatDate, formatDuration } from './format';

test.each([
  [0, 'fr', '0 ms'],
  [999, 'fr', '999 ms'],
  [1000, 'fr', '1,0 s'],
  [1249, 'fr', '1,2 s'],
  [1249, 'en', '1.2 s'],
])('durée de %i ms en %s : %s', (ms, language, text) => {
  expect(formatDuration(ms, language)).toBe(text);
});

// Heure sans « Z » : lue dans le fuseau du PC, le test passe donc partout.
test('la date suit la langue de l’app', () => {
  expect(formatDate('2026-12-30T17:05:09', 'fr')).toMatch(/30 déc\. 2026.*17:05:09/);
  expect(formatDate('2026-12-30T17:05:09', 'en')).toMatch(/Dec 30, 2026.*5:05:09/);
});
