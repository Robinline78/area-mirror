import { Link, Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { deleteToken, loadToken } from '../api/session';
import { loadServerAddress } from '../api/storage';
import { listWorkflows, setWorkflowEnabled, type Workflow } from '../api/workflows';
import { formStyles } from '../styles';

export default function HomeScreen() {
  // undefined : pas encore lu. null : pas de token, donc pas connecté.
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [address, setAddress] = useState<string | null>(null);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [updating, setUpdating] = useState<string | null>(null);

  // Relu à chaque fois que l'écran revient au premier plan (après la connexion, les réglages…).
  useFocusEffect(
    useCallback(() => {
      void (async () => {
        const [savedToken, savedAddress] = await Promise.all([loadToken(), loadServerAddress()]);
        setToken(savedToken);
        setAddress(savedAddress);
        if (!savedToken || !savedAddress) return;
        setLoading(true);
        try {
          setWorkflows(await listWorkflows(savedAddress));
          setMessage(null);
        } catch (error) {
          setMessage(error instanceof Error ? error.message : 'Impossible de charger les workflows.');
        } finally {
          setLoading(false);
        }
      })();
    }, []),
  );

  async function logout() {
    await deleteToken();
    router.replace('/login');
  }

  async function toggle(workflow: Workflow) {
    if (!address) return;
    setUpdating(workflow.id);
    setMessage(null);
    try {
      const saved = await setWorkflowEnabled(address, workflow.id, !workflow.enabled);
      setWorkflows((current) => current.map((item) => item.id === saved.id ? saved : item));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Impossible de modifier ce workflow.');
    } finally {
      setUpdating(null);
    }
  }

  if (token === undefined) return null;
  if (token === null) return <Redirect href="/login" />;

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>
        AREA
      </Text>
      <Text style={styles.text}>Vous êtes connecté.</Text>
      <Text style={styles.text}>Serveur : {address ?? 'aucun'}</Text>

      <Text accessibilityRole="header" style={styles.sectionTitle}>Mes workflows</Text>
      {loading ? <ActivityIndicator accessibilityLabel="Chargement des workflows" /> : null}
      {message ? <Text accessibilityLiveRegion="polite" style={styles.error}>{message}</Text> : null}
      {!loading && workflows.length === 0 && !message ? (
        <Text style={styles.text}>Aucun workflow pour le moment.</Text>
      ) : null}
      {workflows.map((workflow) => (
        <View key={workflow.id} style={styles.workflow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Voir l’historique de ${workflow.name}`}
            onPress={() => router.push({ pathname: '/workflows/[id]', params: { id: workflow.id } })}
            style={styles.workflowInfo}
          >
            <Text style={styles.workflowName}>{workflow.name}</Text>
            <Text style={styles.text}>{workflow.enabled ? 'Actif' : 'Désactivé'} · Voir les exécutions</Text>
          </Pressable>
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel={`${workflow.enabled ? 'Désactiver' : 'Activer'} ${workflow.name}`}
            accessibilityState={{ checked: workflow.enabled, disabled: updating === workflow.id, busy: updating === workflow.id }}
            disabled={updating === workflow.id}
            onPress={() => void toggle(workflow)}
            style={[styles.toggle, workflow.enabled ? styles.toggleOn : styles.toggleOff]}
          >
            <Text style={styles.toggleText}>{updating === workflow.id ? '…' : workflow.enabled ? 'Désactiver' : 'Activer'}</Text>
          </Pressable>
        </View>
      ))}

      <Link href="/settings" style={formStyles.link}>
        Régler l'adresse du serveur
      </Link>

      <Pressable accessibilityRole="button" onPress={logout} style={formStyles.button}>
        <Text style={formStyles.buttonText}>Se déconnecter</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 16 },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 16 },
  text: { fontSize: 16, marginBottom: 8 },
  sectionTitle: { fontSize: 20, fontWeight: '700', marginTop: 16, marginBottom: 8 },
  error: { color: '#B91C1C', fontSize: 16, marginBottom: 8 },
  workflow: { borderWidth: 1, borderColor: '#9CA3AF', borderRadius: 8, padding: 12, marginBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  workflowInfo: { flex: 1, minHeight: 48, justifyContent: 'center' },
  workflowName: { fontSize: 17, fontWeight: '600', marginBottom: 4 },
  toggle: { minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12, borderRadius: 8 },
  toggleOn: { backgroundColor: '#B91C1C' },
  toggleOff: { backgroundColor: '#1D4ED8' },
  toggleText: { color: '#FFFFFF', fontWeight: '600' },
});
