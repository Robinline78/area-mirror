import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, StyleSheet, Switch, Text, View } from 'react-native';

import { Api, ApiError, Workflow } from '../api';
import { Button, Heading, Message, colors, styles as ui } from '../ui';

type Props = {
  api: Api | null;
  loggedIn: boolean;
  onUnauthorized: () => void;
};

export function WorkflowsScreen({ api, loggedIn, onUnauthorized }: Props) {
  const { t, i18n } = useTranslation();
  const [items, setItems] = useState<Workflow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const fail = useCallback(
    (e: unknown, fallback: string) => {
      if (e instanceof ApiError && e.kind === 'unauthorized') {
        onUnauthorized();
        return setError(t('errors.unauthorized'));
      }
      setError(fallback);
    },
    [onUnauthorized, t],
  );

  const load = useCallback(async () => {
    if (!api || !loggedIn) return;
    setLoading(true);
    try {
      setItems(await api.workflows());
      setError(null);
    } catch (e) {
      fail(e, e instanceof ApiError ? t(`errors.${e.kind}`, { status: e.status }) : t('errors.network'));
    } finally {
      setLoading(false);
    }
  }, [api, loggedIn, fail, t]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggle(wf: Workflow, enabled: boolean) {
    if (!api) return;
    // Mise à jour optimiste, annulée si le serveur refuse.
    setItems((list) => list?.map((w) => (w.id === wf.id ? { ...w, enabled } : w)) ?? null);
    try {
      const saved = await api.setEnabled(wf.id, enabled);
      setItems((list) => list?.map((w) => (w.id === wf.id ? saved : w)) ?? null);
      setError(null);
    } catch (e) {
      setItems((list) => list?.map((w) => (w.id === wf.id ? { ...w, enabled: !enabled } : w)) ?? null);
      fail(e, t('errors.toggle', { name: wf.name }));
    }
  }

  if (!api) return <Centered text={t('workflows.needServer')} />;
  if (!loggedIn) return <Centered text={t('workflows.needLogin')} error={error} />;

  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <View style={s.container}>
      <Heading>{t('workflows.title')}</Heading>
      {error && <Message kind="error">{error}</Message>}
      {loading && !items && <ActivityIndicator accessibilityLabel={t('workflows.loading')} color={colors.primary} />}
      <FlatList
        data={items ?? []}
        keyExtractor={(w) => String(w.id)}
        ListEmptyComponent={items ? <Text style={ui.body}>{t('workflows.empty')}</Text> : undefined}
        renderItem={({ item }) => (
          <View style={s.row}>
            <View style={s.texts}>
              <Text style={ui.body}>{item.name}</Text>
              <Text style={ui.muted}>
                {item.lastRun
                  ? t('workflows.lastRun', {
                      status: t(`workflows.status.${item.lastRun.status}`),
                      date: date.format(new Date(item.lastRun.at)),
                    })
                  : t('workflows.neverRun')}
              </Text>
            </View>
            <Switch
              accessibilityLabel={t('workflows.toggle', { name: item.name })}
              value={item.enabled}
              onValueChange={(v) => toggle(item, v)}
              trackColor={{ true: colors.primary, false: colors.border }}
            />
          </View>
        )}
      />
      <Button label={t('workflows.refresh')} variant="secondary" onPress={load} disabled={loading} />
    </View>
  );
}

function Centered({ text, error }: { text: string; error?: string | null }) {
  return (
    <View style={[s.container, s.centered]}>
      {error && <Message kind="error">{error}</Message>}
      <Text style={ui.body}>{text}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  centered: { justifyContent: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  texts: { flex: 1, paddingRight: 12 },
});
