// POC-1 : l'app fait ce que le sujet demande au client mobile.
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { SERVER, fakeServer, resetPhone, signIn, startApp } from '../test/helpers';

let server: ReturnType<typeof fakeServer>;
beforeEach(async () => {
  await resetPhone();
  server = fakeServer();
});

test("L'utilisateur choisit l'adresse du serveur ; une adresse fausse affiche une erreur", async () => {
  const user = await startApp();

  await signIn(user, 'pas une adresse');
  expect(await screen.findByRole('alert')).toHaveTextContent(/Adresse invalide/);
  expect(server.requests).toEqual([]); // aucune requête envoyée

  await signIn(user, 'http://serveur-eteint.test');
  expect(await screen.findByRole('alert')).toHaveTextContent(/Serveur injoignable/);

  await signIn(user, SERVER);
  expect(await screen.findByText('Mes workflows')).toBeOnTheScreen();
});

test('Les services affichés viennent du serveur (about.json) : rien n’est codé en dur dans l’app', async () => {
  server.services.push({ name: 'spotify', actions: [], reactions: [{ name: 'play', description: 'Lancer une playlist' }] });
  const user = await startApp();
  await signIn(user);

  expect(await screen.findByText('spotify : 0 actions, 1 réactions')).toBeOnTheScreen();
});

test('Les workflows sont listés avec leur dernière exécution, et l’interrupteur les active sur le serveur', async () => {
  const user = await startApp();
  await signIn(user);

  expect(await screen.findByText('Issue GitHub → message Discord')).toBeOnTheScreen();
  expect(screen.getByText(/Dernière exécution : réussie/)).toBeOnTheScreen();

  // fireEvent envoie l'événement que le vrai interrupteur Android envoie quand on le touche.
  await fireEvent(screen.getByRole('switch', { name: 'Activer « Mail important → notification »' }), 'valueChange', true);
  await waitFor(() => expect(server.workflows[1].enabled).toBe(true));
});
