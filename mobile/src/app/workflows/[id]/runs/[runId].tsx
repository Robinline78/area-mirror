import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, Text, View } from 'react-native';

import { getRun } from '../../../../api/runs';
import { formatDate } from '../../../../runs/format';
import { RunOutcome } from '../../../../runs/RunOutcome';
import { runStyles as styles } from '../../../../runs/styles';
import { useServerData } from '../../../../runs/useServerData';

// Détail d'une exécution : le résultat de chaque nœud, dans l'ordre où ils ont tourné.
export default function RunScreen() {
  const { t, i18n } = useTranslation();
  const { id, runId } = useLocalSearchParams<{ id: string; runId: string }>();
  const {
    data: run,
    message,
    refreshing,
    onRefresh,
  } = useServerData(
    useCallback((address, token) => getRun(address, token, id, runId), [id, runId]),
  );

  return (
    <ScrollView
      contentContainerStyle={styles.screen}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <Stack.Screen options={{ title: t('runs.detailTitle') }} />
      <Text accessibilityLiveRegion="polite" style={styles.text}>
        {message === null ? '' : t(message)}
      </Text>
      {run && (
        <>
          <Text accessibilityRole="header" style={styles.title}>
            {formatDate(run.startedAt, i18n.language)}
          </Text>
          <RunOutcome status={run.status} durationMs={run.durationMs} error={run.error} />

          <Text accessibilityRole="header" style={styles.subtitle}>
            {t('runs.steps')}
          </Text>
          {run.stepsPurged && <Text style={styles.text}>{t('runs.stepsPurged')}</Text>}
          {run.steps.map((step) => (
            <View key={step.key} accessible style={styles.row}>
              <Text style={styles.name}>
                {step.key} · {step.type}
              </Text>
              <RunOutcome status={step.status} durationMs={step.durationMs} error={step.error} />
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}
