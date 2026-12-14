// Les trois tests de la PoC, écrits avec Jest et React Native Testing Library.
// Ils tournent sur un PC, sans téléphone : l'écran est simulé en mémoire.
import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import App from '../App';
import { login } from '../session';

// Le Keystore Android n'existe pas sur un PC : on remplace expo-secure-store
// par un simple dictionnaire en mémoire.
jest.mock('expo-secure-store', () => {
  const coffre = new Map<string, string>();
  return {
    setItemAsync: async (cle: string, valeur: string) => void coffre.set(cle, valeur),
    getItemAsync: async (cle: string) => coffre.get(cle) ?? null,
    deleteItemAsync: async (cle: string) => void coffre.delete(cle),
  };
});

test("1. L'interrupteur a un nom lu par TalkBack et change d'état", async () => {
  await render(<App />);

  // On cherche l'interrupteur comme TalkBack le décrit : un « switch » nommé d'après le workflow.
  const interrupteur = screen.getByRole('switch', { name: 'Issue GitHub → Discord' });
  expect(interrupteur).toBeChecked();

  await fireEvent(interrupteur, 'valueChange', false); // l'utilisateur le désactive
  expect(interrupteur).not.toBeChecked();
});

test('2. Le bouton fait au moins 48 dp de haut', async () => {
  await render(<App />);

  // Sous Jest, React Native ne calcule pas la mise en page : on ne peut vérifier
  // que la hauteur demandée dans le style, pas la taille réelle à l'écran.
  const bouton = screen.getByRole('button', { name: 'Se déconnecter' });
  expect(bouton).toHaveStyle({ minHeight: 48 });
});

test('3. Le token est rangé dans le stockage chiffré, puis effacé à la déconnexion', async () => {
  await login('token-123');
  expect(await SecureStore.getItemAsync('token')).toBe('token-123');

  await render(<App />);
  await userEvent.setup().press(screen.getByRole('button', { name: 'Se déconnecter' }));

  expect(await SecureStore.getItemAsync('token')).toBeNull();
});
