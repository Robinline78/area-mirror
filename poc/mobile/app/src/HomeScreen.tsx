import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Service, Workflow, getServices, getWorkflows, setWorkflowEnabled } from './api';
import { Button } from './Button';

type Props = {
  serverUrl: string;
  token: string;
  onLogout: () => void;
};

export function HomeScreen({ serverUrl, token, onLogout }: Props) {
  const { t, i18n } = useTranslation();
  const [services, setServices] = useState<Service[]>([]);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);

  // À l'ouverture : le catalogue des services (about.json) et les workflows de l'utilisateur.
  useEffect(() => {
    getServices(serverUrl).then(setServices).catch(() => setServices([]));
    getWorkflows(serverUrl, token)
      .then(setWorkflows)
      .catch((e) => {
        // Token refusé par le serveur (401) : on le supprime et on revient à l'écran de connexion.
        if (e.message === 'unauthorized') onLogout();
      });
  }, [serverUrl, token, onLogout]);

  async function toggle(workflow: Workflow, enabled: boolean) {
    const updated = await setWorkflowEnabled(serverUrl, token, workflow.id, enabled);
    setWorkflows(workflows.map((w) => (w.id === workflow.id ? updated : w)));
  }

  return (
    <ScrollView>
      <Text accessibilityRole="header" style={styles.title}>{t('home.services')}</Text>
      {services.map((service) => (
        <Text key={service.name} style={styles.item}>
          {service.name} : {t('home.counts', { actions: service.actions.length, reactions: service.reactions.length })}
        </Text>
      ))}

      <Text accessibilityRole="header" style={styles.title}>{t('home.workflows')}</Text>
      {workflows.map((workflow) => (
        <View key={workflow.id} style={styles.row}>
          <View style={styles.texts}>
            <Text style={styles.item}>{workflow.name}</Text>
            <Text style={styles.detail}>
              {workflow.lastRun
                ? t('home.lastRun', {
                    status: t(`home.${workflow.lastRun.status}`),
                    date: new Date(workflow.lastRun.at).toLocaleDateString(i18n.language),
                  })
                : t('home.neverRun')}
            </Text>
          </View>
          {/* Sans accessibilityLabel, TalkBack dirait seulement « interrupteur, activé » */}
          <Switch accessibilityLabel={t('home.toggle', { name: workflow.name })} value={workflow.enabled}
            onValueChange={(enabled) => toggle(workflow, enabled)} />
        </View>
      ))}

      <Button label={t('home.logout')} onPress={onLogout} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 20, fontWeight: '700', marginTop: 16, marginBottom: 8 },
  item: { fontSize: 16 },
  detail: { fontSize: 14, color: '#4B5563' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 4 },
  texts: { flex: 1 },
});
