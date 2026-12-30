import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, Text } from 'react-native';

import { listRuns } from '../../../api/runs';
import { formatDate } from '../../../runs/format';
import { RunOutcome } from '../../../runs/RunOutcome';
import { runStyles as styles } from '../../../runs/styles';
import { useServerData } from '../../../runs/useServerData';

// Dernières exécutions d'un workflow, de la plus récente à la plus ancienne.
export default function RunsScreen() {
  const { t, i18n } = useTranslation();
  // name : transmis par l'accueil, pour l'afficher sans autre appel au serveur.
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const {
    data: runs,
    message,
    refreshing,
    onRefresh,
  } = useServerData(useCallback((address, token) => listRuns(address, token, id), [id]));

  return (
    <ScrollView
      contentContainerStyle={styles.screen}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <Stack.Screen options={{ title: t('runs.screenTitle') }} />
      <Text accessibilityRole="header" style={styles.title}>
        {name ?? t('runs.screenTitle')}
      </Text>
      <Text accessibilityLiveRegion="polite" style={styles.text}>
        {message === null ? '' : t(message)}
      </Text>
      {runs?.length === 0 && <Text style={styles.text}>{t('runs.empty')}</Text>}
      {runs?.map((run) => (
        <Link
          key={run.id}
          href={{ pathname: '/workflows/[id]/runs/[runId]', params: { id, runId: run.id } }}
          asChild
        >
          <Pressable accessibilityHint={t('runs.openHint')} style={styles.row}>
            <Text style={styles.link}>{formatDate(run.startedAt, i18n.language)}</Text>
            <RunOutcome status={run.status} durationMs={run.durationMs} error={run.error} />
          </Pressable>
        </Link>
      ))}
    </ScrollView>
  );
}
