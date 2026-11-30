import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { About } from '../api';
import { Heading, colors, styles as ui } from '../ui';

// Rien n'est codé en dur : la liste vient entièrement de /about.json.
export function ServicesScreen({ about }: { about: About | null }) {
  const { t } = useTranslation();
  const services = about?.server.services ?? [];
  return (
    <ScrollView contentContainerStyle={s.container}>
      <Heading>{t('services.title')}</Heading>
      {services.length === 0 && <Text style={ui.body}>{t('services.none')}</Text>}
      {services.map((svc) => (
        <View key={svc.name} style={s.card}>
          <Text accessibilityRole="header" style={s.name}>
            {svc.name}
          </Text>
          <Text style={ui.muted}>
            {t('services.counts', { actions: svc.actions.length, reactions: svc.reactions.length })}
          </Text>
          {svc.actions.map((a) => (
            <Text key={`a-${a.name}`} style={ui.body}>
              {t('services.actions')} · {a.description}
            </Text>
          ))}
          {svc.reactions.map((r) => (
            <Text key={`r-${r.name}`} style={ui.body}>
              {t('services.reactions')} · {r.description}
            </Text>
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { padding: 16 },
  card: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  name: { fontSize: 18, fontWeight: '600', color: colors.text, textTransform: 'capitalize' },
});
