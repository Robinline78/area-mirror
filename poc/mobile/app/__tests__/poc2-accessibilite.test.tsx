// POC-2 : accessibilité (ce qui se vérifie sans téléphone) et deux langues.
import { screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import en from '../src/locales/en.json';
import fr from '../src/locales/fr.json';
import { fakeServer, resetPhone, signIn, startApp } from '../test/helpers';

beforeEach(async () => {
  await resetPhone();
  fakeServer();
});

// Vérifie que chaque bouton affiché fait au moins 48 dp de haut.
function expectBigEnoughButtons() {
  for (const button of screen.getAllByRole('button')) {
    expect(StyleSheet.flatten(button.props.style).minHeight).toBeGreaterThanOrEqual(48);
  }
}

test('Les fichiers de traduction fr et en contiennent les mêmes textes', () => {
  for (const section of Object.keys(fr) as (keyof typeof fr)[]) {
    expect(Object.keys(en[section])).toEqual(Object.keys(fr[section]));
  }
});

test("Le bouton « English » traduit l'écran sans redémarrer l'app", async () => {
  const user = await startApp();
  await user.press(await screen.findByRole('button', { name: 'English' }));

  expect(screen.getByLabelText('Server address')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeOnTheScreen();
});

test('Champs, boutons et interrupteurs ont un nom lu par TalkBack, et les boutons font 48 dp', async () => {
  const user = await startApp();

  // Écran de connexion : getByLabelText échoue si un champ n'a pas de nom.
  expect(await screen.findByLabelText('Adresse du serveur')).toBeOnTheScreen();
  expect(screen.getByLabelText('Adresse e-mail')).toBeOnTheScreen();
  expect(screen.getByLabelText('Mot de passe')).toBeOnTheScreen();
  expectBigEnoughButtons();

  // Écran d'accueil : chaque interrupteur dit quel workflow il active.
  await signIn(user);
  expect(await screen.findByRole('switch', { name: 'Activer « Issue GitHub → message Discord »' })).toBeOnTheScreen();
  expect(screen.getByRole('switch', { name: 'Activer « Mail important → notification »' })).toBeOnTheScreen();
  expectBigEnoughButtons();
});
