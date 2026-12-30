import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import type { RunStatus } from '../api/runs';
import type { TranslationKey } from '../i18n';
import { formatDuration } from './format';

const STATUS: Record<RunStatus, TranslationKey> = {
  RUNNING: 'runs.status.running',
  SUSPENDED: 'runs.status.suspended',
  SUCCEEDED: 'runs.status.succeeded',
  FAILED: 'runs.status.failed',
  REJECTED: 'runs.status.rejected',
};

type Props = { status: RunStatus; durationMs: number | null; error: string | null };

// Résultat d'une exécution ou d'un nœud : état, durée et message d'erreur.
export function RunOutcome({ status, durationMs, error }: Props) {
  const { t, i18n } = useTranslation();
  const duration = durationMs === null ? '' : ` · ${formatDuration(durationMs, i18n.language)}`;

  return (
    <>
      {/* L'état est écrit en toutes lettres : la couleur ne fait que le renforcer. */}
      <Text
        style={[
          styles.text,
          status === 'SUCCEEDED' && styles.success,
          status === 'FAILED' && styles.failure,
        ]}
      >
        {t(STATUS[status]) + duration}
      </Text>
      {error !== null && <Text style={styles.text}>{t('runs.error', { error })}</Text>}
    </>
  );
}

// Contraste d'au moins 4,5:1 sur le fond des écrans (WCAG 1.4.3).
const styles = StyleSheet.create({
  text: { fontSize: 14, color: '#374151' },
  success: { color: '#166534' },
  failure: { color: '#B91C1C' },
});
