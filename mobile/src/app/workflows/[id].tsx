import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { getWorkflowRun, listWorkflowRuns, type RunDetail, type RunSummary } from '../../api/workflows';
import { loadServerAddress } from '../../api/storage';

const statusNames: Record<string, string> = {
  RUNNING: 'En cours',
  SUSPENDED: 'En pause',
  SUCCEEDED: 'Réussie',
  FAILED: 'Échouée',
  REJECTED: 'Refusée',
};

export default function WorkflowHistoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [selected, setSelected] = useState<RunDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    let active = true;
    void (async () => {
      setLoading(true);
      try {
        const address = await loadServerAddress();
        if (!address) throw new Error('Adresse du serveur non configurée.');
        const results = await listWorkflowRuns(address, id);
        if (active) {
          setRuns(results);
          setSelected(null);
          setMessage(null);
        }
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : 'Impossible de charger les exécutions.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [id]));

  async function showRun(runId: string) {
    try {
      const address = await loadServerAddress();
      if (!address) throw new Error('Adresse du serveur non configurée.');
      setSelected(await getWorkflowRun(address, id, runId));
      setMessage(null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Impossible de charger cette exécution.');
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Stack.Screen options={{ title: 'Exécutions du workflow' }} />
      <Text accessibilityRole="header" style={styles.title}>Historique des exécutions</Text>
      <Text style={styles.help}>Sélectionnez une exécution pour voir le résultat de chaque nœud.</Text>
      {loading ? <ActivityIndicator accessibilityLabel="Chargement des exécutions" /> : null}
      {message ? <Text accessibilityLiveRegion="polite" style={styles.error}>{message}</Text> : null}
      {!loading && runs.length === 0 && !message ? <Text style={styles.help}>Aucune exécution enregistrée.</Text> : null}
      {runs.map((run) => (
        <Pressable
          key={run.id}
          accessibilityRole="button"
          accessibilityLabel={`Exécution ${statusNames[run.status] ?? run.status}, ${new Date(run.startedAt).toLocaleString()}`}
          onPress={() => void showRun(run.id)}
          style={[styles.run, selected?.id === run.id && styles.selectedRun]}
        >
          <Text style={styles.runTitle}>{statusNames[run.status] ?? run.status}</Text>
          <Text>{new Date(run.startedAt).toLocaleString()}</Text>
          {run.durationMs !== null ? <Text>{run.durationMs} ms</Text> : null}
          {run.error ? <Text style={styles.error}>{run.error}</Text> : null}
        </Pressable>
      ))}

      {selected ? (
        <View style={styles.details}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Résultat des nœuds</Text>
          {selected.stepsPurged ? <Text style={styles.help}>Le détail des nœuds a expiré selon la durée de conservation.</Text> : null}
          {selected.steps.length === 0 && !selected.stepsPurged ? <Text style={styles.help}>Aucun détail de nœud enregistré.</Text> : null}
          {selected.steps.map((step) => (
            <View key={step.nodeKey} style={styles.step}>
              <Text style={styles.runTitle}>{step.nodeKey} · {statusNames[step.status] ?? step.status}</Text>
              <Text style={styles.muted}>{step.nodeType}{step.durationMs !== null ? ` · ${step.durationMs} ms` : ''}</Text>
              {step.error ? <Text style={styles.error}>{step.error}</Text> : null}
              {step.output !== null ? <Text selectable style={styles.json}>Résultat : {formatValue(step.output)}</Text> : null}
            </View>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

function formatValue(value: unknown): string {
  try { return JSON.stringify(value); } catch { return String(value); }
}

const styles = StyleSheet.create({
  screen: { padding: 16, paddingBottom: 32 },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 8 },
  sectionTitle: { fontSize: 20, fontWeight: '700', marginTop: 16, marginBottom: 8 },
  help: { fontSize: 16, color: '#374151', marginBottom: 12 },
  run: { borderWidth: 1, borderColor: '#9CA3AF', borderRadius: 8, padding: 12, marginBottom: 8 },
  selectedRun: { borderColor: '#1D4ED8', borderWidth: 2 },
  runTitle: { fontSize: 16, fontWeight: '700', marginBottom: 4 },
  details: { marginTop: 8 },
  step: { borderLeftWidth: 3, borderLeftColor: '#6B7280', paddingLeft: 12, marginBottom: 12 },
  muted: { color: '#374151', marginBottom: 4 },
  json: { fontFamily: 'monospace', color: '#111827', marginTop: 4 },
  error: { color: '#B91C1C', fontSize: 15, marginBottom: 8 },
});
