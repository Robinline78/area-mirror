// Outils partagés par les tests de la PoC : faux serveur, démarrage de l'app, parcours courants.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { cleanup, render, screen, userEvent } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import App from '../App';
import i18n from '../src/i18n';

const { createServer, DEMO_USER } = require('../../mock-server/server');

export { DEMO_USER };
export const secureStore: Map<string, string> = (SecureStore as any).__store;

export type Service = { name: string; actions: any[]; reactions: any[] };

export async function startServer(services: Service[] = defaultServices()) {
  const server = createServer({ services: () => services });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return { server, url: `http://127.0.0.1:${server.address().port}`, services };
}

export function defaultServices(): Service[] {
  return [
    { name: 'github', actions: [{ name: 'new_issue', description: 'Nouvelle issue' }], reactions: [] },
    { name: 'discord', actions: [], reactions: [{ name: 'send_message', description: 'Envoyer un message' }] },
  ];
}

export async function resetDevice() {
  await AsyncStorage.clear();
  secureStore.clear();
  jest.clearAllMocks();
  await i18n.changeLanguage('fr');
}

export async function startApp(allowHttp = true) {
  const user = userEvent.setup();
  await render(<App allowHttp={allowHttp} />);
  await screen.findByRole('tab', { name: /Réglages|Settings/ });
  return user;
}

export async function connectServer(user: ReturnType<typeof userEvent.setup>, url: string) {
  const field = screen.getByLabelText('Adresse du serveur');
  await user.clear(field);
  await user.type(field, url);
  await user.press(screen.getByRole('button', { name: 'Se connecter au serveur' }));
}

export async function login(user: ReturnType<typeof userEvent.setup>, password = DEMO_USER.password) {
  await user.type(screen.getByLabelText('Adresse e-mail'), DEMO_USER.email);
  await user.type(screen.getByLabelText('Mot de passe'), password);
  await user.press(screen.getByRole('button', { name: 'Se connecter' }));
}

/** Ferme l'app comme si on la quittait ; le stockage du « téléphone » est conservé. */
export async function quitApp() {
  await cleanup();
}
