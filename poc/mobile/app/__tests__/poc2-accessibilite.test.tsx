// POC-2 : accessibilité (WCAG AA, ce qui se vérifie sans téléphone) et deux langues.
// TalkBack sur un vrai téléphone est dans le protocole manuel (README).
import { screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import en from '../src/locales/en.json';
import fr from '../src/locales/fr.json';
import { MIN_TOUCH } from '../src/ui';
import { connectServer, login, quitApp, resetDevice, startApp, startServer } from '../test/helpers';

type Node = { type: string; props: Record<string, any>; children: (Node | string)[] | null };

function keys(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]));
}

function text(n: Node | string): string {
  return typeof n === 'string' ? n : (n.children ?? []).map(text).join('');
}

/** Liste ce qu'un lecteur d'écran peut focaliser sur l'écran affiché, et ce qui pose problème. */
function auditScreen(label: string) {
  const items: { type: string; role?: string; name: string; style: any }[] = [];
  const walk = (n: Node | string) => {
    if (typeof n === 'string') return;
    const p = n.props;
    if (p.accessible === true || n.type === 'TextInput' || /Switch/i.test(n.type)) {
      items.push({ type: n.type, role: p.accessibilityRole ?? p.role, name: (p.accessibilityLabel ?? text(n)).trim(), style: p.style });
    }
    (n.children ?? []).forEach(walk);
  };
  const root = screen.toJSON() as any;
  (Array.isArray(root) ? root : [root]).forEach(walk);

  const tooSmall = (i: (typeof items)[number]) => {
    const st = StyleSheet.flatten(i.style) ?? {};
    return (st.minHeight ?? st.height ?? 0) < MIN_TOUCH || (st.minWidth ?? st.width ?? 0) < MIN_TOUCH;
  };
  return {
    label,
    count: items.length,
    unnamed: items.filter((i) => !i.name),
    noRole: items.filter((i) => i.type !== 'TextInput' && !i.role),
    small: items.filter((i) => (i.role === 'button' || i.role === 'tab') && tooSmall(i)),
  };
}

describe('POC-2 Accessibilité et langues', () => {
  let ctx: Awaited<ReturnType<typeof startServer>>;
  beforeEach(async () => {
    await resetDevice();
    ctx = await startServer();
  });
  afterEach(() => ctx.server.close());

  test('Les fichiers de traduction fr et en ont exactement les mêmes clés', () => {
    expect(keys(en).sort()).toEqual(keys(fr).sort());
  });

  test("La bascule FR → EN traduit l'écran sans redémarrer, et le choix est conservé", async () => {
    const user = await startApp();
    await user.press(screen.getByRole('button', { name: 'English' }));
    expect(await screen.findByRole('tab', { name: 'Settings' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Server address')).toBeOnTheScreen();
    expect(screen.queryByText(/Réglages|Adresse du serveur/)).toBeNull();
    await quitApp();
    await startApp();
    expect(await screen.findByRole('tab', { name: 'Settings' })).toBeOnTheScreen();
  });

  test('Sur les 4 écrans, chaque élément interactif a un nom, un rôle et une zone tactile de 48 dp', async () => {
    const user = await startApp();
    const audits = [auditScreen('Réglages (déconnecté)')];
    await connectServer(user, ctx.url);
    await screen.findByText(/Connecté :/);
    await login(user);
    await screen.findByText('Issue GitHub → message Discord');
    audits.push(auditScreen('Workflows'));
    await user.press(screen.getByRole('tab', { name: 'Services' }));
    audits.push(auditScreen('Services'));
    await user.press(screen.getByRole('tab', { name: 'Réglages' }));
    audits.push(auditScreen('Réglages (connecté)'));

    // Inventaire recopié dans le rapport POC-2 (base du futur rapport d'audit d'accessibilité).
    const lines = audits.map(
      (a) => `${a.label.padEnd(22)} : ${String(a.count).padStart(2)} éléments, ${a.unnamed.length} sans nom, ${a.noRole.length} sans rôle, ${a.small.length} trop petit(s)`,
    );
    if (process.env.POC_AUDIT_FILE) require('node:fs').writeFileSync(process.env.POC_AUDIT_FILE, lines.join('\n') + '\n');
    for (const a of audits) {
      expect(a.count).toBeGreaterThan(0);
      expect(a.unnamed).toEqual([]);
      expect(a.noRole).toEqual([]);
      expect(a.small).toEqual([]);
    }
  });
});
