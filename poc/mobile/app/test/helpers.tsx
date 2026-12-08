// Outils communs aux tests des POC.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, screen, userEvent } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import App from '../App';
import i18n from '../src/i18n';

export const SERVER = 'http://area.test';
export const PASSWORD = 'mot-de-passe-de-test';
export const TOKEN = 'token-de-test-123';

// Faux serveur AREA : on remplace fetch, donc aucune requête ne sort de la machine.
// Il répond comme le vrai serveur le fera : about.json, login, liste et bascule des workflows.
export function fakeServer() {
  const server = {
    services: [
      { name: 'github', actions: [{ name: 'new_issue', description: 'Nouvelle issue' }], reactions: [] },
      { name: 'discord', actions: [], reactions: [{ name: 'send_message', description: 'Envoyer un message' }] },
    ],
    workflows: [
      { id: 1, name: 'Issue GitHub → message Discord', enabled: true, lastRun: { status: 'succeeded', at: '2026-11-30T14:00:00Z' } },
      { id: 2, name: 'Mail important → notification', enabled: false, lastRun: null },
    ],
    requests: [] as string[], // toutes les requêtes reçues, par exemple « GET http://area.test/about.json »
    tokenValid: true, // passer à false pour simuler un token refusé (401)
  };

  globalThis.fetch = jest.fn(async (url: string, options: any = {}) => {
    const method = options.method ?? 'GET';
    server.requests.push(`${method} ${url}`);
    const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });

    if (!url.startsWith(SERVER)) throw new TypeError('Network request failed'); // serveur injoignable
    if (url.endsWith('/about.json')) return reply(200, { server: { services: server.services } });
    if (url.endsWith('/api/auth/login')) {
      const { password } = JSON.parse(options.body);
      return password === PASSWORD ? reply(200, { token: TOKEN }) : reply(401, {});
    }
    if (!server.tokenValid || options.headers.Authorization !== `Bearer ${TOKEN}`) return reply(401, {});
    if (url.endsWith('/api/workflows')) return reply(200, server.workflows);
    const workflow = server.workflows.find((w) => url.endsWith(`/api/workflows/${w.id}`))!;
    workflow.enabled = JSON.parse(options.body).enabled;
    return reply(200, workflow);
  }) as any;

  return server;
}

// Remet le « téléphone » à zéro avant chaque test.
export async function resetPhone() {
  await AsyncStorage.clear();
  await SecureStore.deleteItemAsync('token');
  await i18n.changeLanguage('fr');
}

// Lance l'app. allowHttp = false simule l'APK de release.
export async function startApp(allowHttp = true) {
  const user = userEvent.setup();
  await render(<App allowHttp={allowHttp} />);
  return user;
}

// Remplit l'écran de connexion et appuie sur « Se connecter ».
export async function signIn(user: ReturnType<typeof userEvent.setup>, serverUrl = SERVER) {
  const fields = [
    ['Adresse du serveur', serverUrl],
    ['Adresse e-mail', 'demo@area.test'],
    ['Mot de passe', PASSWORD],
  ];
  for (const [label, value] of fields) {
    const field = await screen.findByLabelText(label);
    await user.clear(field);
    await user.type(field, value);
  }
  await user.press(screen.getByRole('button', { name: 'Se connecter' }));
}
