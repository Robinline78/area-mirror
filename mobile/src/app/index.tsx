import { Link, Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { checkSession, logout } from '../api/auth';
import { deleteToken, loadToken } from '../api/session';
import { loadServerAddress } from '../api/storage';
import { listWorkflows, setWorkflowEnabled, type Workflow, type WorkflowError } from '../api/workflows';
import type { TranslationKey } from '../i18n';
import { BLUE, formStyles } from '../styles';

const MESSAGES: Record<Exclude<WorkflowError, 'expired'>, TranslationKey> = {
  'not-found': 'home.errors.notFound',
  unreachable: 'home.errors.unreachable',
  'server-error': 'home.errors.serverError',
};

export default function HomeScreen() {
  const { t } = useTranslation();
  // undefined : pas encore lu. null : pas de token, donc pas connecté.
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [address, setAddress] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // null : liste pas encore chargée.
  const [workflows, setWorkflows] = useState<Workflow[] | null>(null);
  const [message, setMessage] = useState<TranslationKey | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null); // workflow en cours de modification
  const [refreshing, setRefreshing] = useState(false);

  // Session expirée ou annulée : on efface le token, ce qui renvoie vers la connexion.
  async function onExpired() {
    await deleteToken();
    setToken(null);
  }

  async function loadWorkflows(savedAddress: string, savedToken: string) {
    const result = await listWorkflows(savedAddress, savedToken);
    if (result.ok) {
      setWorkflows(result.workflows);
      setMessage(null);
    } else if (result.error === 'expired') {
      await onExpired();
    } else {
      setMessage(MESSAGES[result.error]);
    }
  }

  // Relu à chaque fois que l'écran revient au premier plan (après la connexion, les réglages…).
  useFocusEffect(
    useCallback(() => {
      void (async () => {
        const savedToken = await loadToken();
        const savedAddress = await loadServerAddress();
        setToken(savedToken);
        setAddress(savedAddress);
        if (savedToken === null || savedAddress === null) return;

        // Le token peut avoir expiré ou été annulé : on demande au serveur.
        // S'il ne répond pas, on reste connecté (pas de réseau ne veut pas dire déconnecté).
        const session = await checkSession(savedAddress, savedToken);
        if (session.ok) {
          setEmail(session.email);
        } else if (session.error === 'expired') {
          await onExpired();
          return;
        }
        await loadWorkflows(savedAddress, savedToken);
      })();
    }, []),
  );

  // Tirer la liste vers le bas la recharge (par exemple après avoir créé un workflow sur le web).
  async function onRefresh() {
    if (!token || !address) return;
    setRefreshing(true);
    await loadWorkflows(address, token);
    setRefreshing(false);
  }

  async function onToggle(workflow: Workflow, enabled: boolean) {
    if (!token || !address) return;
    setPendingId(workflow.id);
    const result = await setWorkflowEnabled(address, token, workflow.id, enabled);
    setPendingId(null);
    if (result.ok) {
      setWorkflows((list) =>
        list ? list.map((w) => (w.id === workflow.id ? { ...w, enabled: result.enabled } : w)) : list,
      );
      setMessage(null);
    } else if (result.error === 'expired') {
      await onExpired();
    } else {
      setMessage(MESSAGES[result.error]);
    }
  }

  async function onLogout() {
    setBusy(true);
    if (token && address) await logout(address, token);
    await deleteToken();
    router.replace('/login');
  }

  if (token === undefined) return null;
  if (token === null) return <Redirect href="/login" />;

  return (
    <ScrollView
      contentContainerStyle={styles.screen}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <Text accessibilityRole="header" style={styles.title}>
        AREA
      </Text>
      <Text style={styles.text}>
        {email ? t('home.connectedAs', { email }) : t('home.connected')}
      </Text>
      <Text style={styles.text}>{t('home.server', { address: address ?? t('home.noServer') })}</Text>

      <Text accessibilityRole="header" style={styles.subtitle}>
        {t('home.workflowsTitle')}
      </Text>
      <Text accessibilityLiveRegion="polite" style={styles.text}>
        {message === null ? '' : t(message)}
      </Text>
      {workflows?.length === 0 && <Text style={styles.text}>{t('home.empty')}</Text>}
      {workflows?.map((workflow) => (
        <View key={workflow.id} style={styles.row}>
          <Link
            href={{ pathname: '/workflows/[id]', params: { id: workflow.id, name: workflow.name } }}
            asChild
          >
            <Pressable style={styles.rowText}>
              <Text style={styles.name}>{workflow.name}</Text>
              {/* L'état est écrit en toutes lettres, pas seulement montré par la couleur. */}
              <Text style={styles.state}>
                {workflow.enabled ? t('home.enabled') : t('home.disabled')}
              </Text>
              <Text style={styles.open}>{t('home.openRuns')}</Text>
            </Pressable>
          </Link>
          <Switch
            accessibilityLabel={workflow.name}
            disabled={pendingId === workflow.id}
            value={workflow.enabled}
            onValueChange={(value) => onToggle(workflow, value)}
          />
        </View>
      ))}

      <Link href="/services" style={formStyles.link}>
        {t('home.servicesLink')}
      </Link>
      <Link href="/settings" style={formStyles.link}>
        {t('common.settingsLink')}
      </Link>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: busy, busy }}
        disabled={busy}
        onPress={onLogout}
        style={formStyles.button}
      >
        <Text style={formStyles.buttonText}>{busy ? t('home.logoutPending') : t('home.logout')}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 16 },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 16 },
  subtitle: { fontSize: 20, fontWeight: '700', marginTop: 16 },
  text: { fontSize: 16, marginBottom: 8 },
  // 48 dp : taille minimale d'une zone tactile recommandée par Android.
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#6B7280',
  },
  rowText: { flex: 1, minHeight: 48, justifyContent: 'center', marginRight: 12 },
  name: { fontSize: 16, fontWeight: '600' },
  state: { fontSize: 14, color: '#374151' },
  open: { fontSize: 14, color: BLUE, textDecorationLine: 'underline' },
});
