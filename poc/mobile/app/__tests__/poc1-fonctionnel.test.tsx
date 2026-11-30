// POC-1 : ce que le sujet demande au client mobile, vérifié contre un vrai serveur HTTP.
//   - adresse du serveur configurable ;
//   - catalogue lu depuis le serveur, rien de codé en dur ;
//   - workflows listés, activés / désactivés, avec ce qu'ils ont fait.
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { connectServer, login, quitApp, resetDevice, startApp, startServer } from '../test/helpers';

describe('POC-1 Fonctionnel', () => {
  let ctx: Awaited<ReturnType<typeof startServer>>;
  beforeEach(async () => {
    await resetDevice();
    ctx = await startServer();
  });
  afterEach(() => ctx.server.close());

  test("L'adresse du serveur se configure dans l'app ; une adresse fausse affiche une erreur", async () => {
    const user = await startApp();
    await connectServer(user, 'pas une adresse');
    expect(await screen.findByRole('alert')).toHaveTextContent(/Adresse invalide/);
    await connectServer(user, 'http://127.0.0.1:1'); // port fermé
    expect(await screen.findByRole('alert')).toHaveTextContent(/Serveur injoignable/);
    await connectServer(user, ctx.url);
    expect(await screen.findByText('Connecté : 2 services disponibles')).toBeOnTheScreen();
  });

  test("Un service ajouté côté serveur apparaît sans modifier l'app (about.json)", async () => {
    const user = await startApp();
    await connectServer(user, ctx.url);
    await screen.findByText(/Connecté :/);
    ctx.services.push({ name: 'spotify', actions: [], reactions: [{ name: 'play', description: 'Lancer une playlist' }] });
    await user.press(screen.getByRole('button', { name: 'Se connecter au serveur' }));
    await screen.findByText('Connecté : 3 services disponibles');
    await user.press(screen.getByRole('tab', { name: 'Services' }));
    expect(screen.getByText('spotify')).toBeOnTheScreen();
    expect(screen.getByText(/Lancer une playlist/)).toBeOnTheScreen();
  });

  test('Après login, la liste des workflows montre leur dernière exécution et l’interrupteur agit sur le serveur', async () => {
    const user = await startApp();
    await connectServer(user, ctx.url);
    await screen.findByText(/Connecté :/);
    await login(user);
    expect(await screen.findByText('Issue GitHub → message Discord')).toBeOnTheScreen();
    expect(screen.getAllByText(/Dernière exécution : réussie/).length).toBeGreaterThan(0);

    const sw = screen.getByRole('switch', { name: 'Activer « Issue GitHub → message Discord »' });
    expect(sw).toBeChecked();
    await fireEvent(sw, 'valueChange', false); // ce qu'émet le Switch natif quand on le bascule
    await waitFor(() => expect(ctx.server.state.workflows[0].enabled).toBe(false));
  });

  test("L'adresse du serveur et la session sont conservées au redémarrage de l'app", async () => {
    const user = await startApp();
    await connectServer(user, ctx.url);
    await screen.findByText(/Connecté :/);
    await login(user);
    await screen.findByText('Issue GitHub → message Discord');
    await quitApp();

    await startApp(); // même « téléphone » : le stockage est conservé
    expect(await screen.findByText('Issue GitHub → message Discord')).toBeOnTheScreen();
  });
});
