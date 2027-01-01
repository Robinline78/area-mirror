import * as Linking from 'expo-linking';
import { Stack } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { connectService, disconnectService, listServices, type Service } from '../api/services';
import { formStyles } from '../styles';
import { ERROR_MESSAGES, useServerData, withSession } from '../useServerData';

// Catalogue des services, et connexion à ceux qui demandent un compte.
export default function ServicesScreen() {
  const { t } = useTranslation();
  const { data: services, message, refreshing, onRefresh, reload } = useServerData(listServices);
  const [notice, setNotice] = useState(''); // résultat de la dernière action
  const [pendingId, setPendingId] = useState<string | null>(null);

  // Une action à la fois, puis l'état de tous les services est relu sur le serveur.
  async function run(service: Service, action: () => Promise<string>) {
    setPendingId(service.id);
    setNotice('');
    try {
      setNotice(await action());
      await reload();
    } finally {
      setPendingId(null);
    }
  }

  async function connect({ id, name }: Service): Promise<string> {
    // area://services dans l'APK, exp://… dans Expo Go.
    const returnUrl = Linking.createURL('services');
    let result;
    try {
      result = await withSession((address, token) =>
        connectService(address, token, id, returnUrl, (url) =>
          WebBrowser.openAuthSessionAsync(url, returnUrl),
        ),
      );
    } catch {
      return t('services.browserFailed');
    }
    if (result === null) return '';
    if (!result.ok) return t(ERROR_MESSAGES[result.error]);
    if (result.data === 'notConfigured') return t('services.status.notConfigured');
    return t(result.data === 'connected' ? 'services.connected' : 'services.notFinished', { name });
  }

  async function disconnect({ id, name }: Service): Promise<string> {
    const result = await withSession((address, token) => disconnectService(address, token, id));
    if (result === null) return '';
    if (!result.ok) return t(ERROR_MESSAGES[result.error]);
    return t(result.data.revoked ? 'services.disconnected' : 'services.notRevoked', { name });
  }

  function onDisconnect(service: Service) {
    Alert.alert(
      t('services.disconnectQuestion', { name: service.name }),
      t('services.disconnectWarning'),
      [
        { text: t('services.cancel'), style: 'cancel' },
        {
          text: t('services.disconnect', { name: service.name }),
          style: 'destructive',
          onPress: () => void run(service, () => disconnect(service)),
        },
      ],
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.screen}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <Stack.Screen options={{ title: t('services.screenTitle') }} />
      <Text accessibilityRole="header" style={styles.title}>
        {t('services.title')}
      </Text>
      <Text style={styles.text}>{t('services.help')}</Text>
      <Text accessibilityLiveRegion="polite" style={styles.text}>
        {message === null ? notice : t(message)}
      </Text>
      {services?.map((service) => (
        <View key={service.id} style={styles.service}>
          <Text accessibilityRole="header" style={styles.name}>
            {service.name}
          </Text>
          {service.description !== null && <Text style={styles.text}>{service.description}</Text>}
          {/* L'état est écrit en toutes lettres, pas seulement montré par la couleur. */}
          <Text style={styles.text}>{t(`services.status.${service.status}`)}</Text>
          {(service.status === 'disconnected' || service.status === 'reconnect') && (
            <ServiceButton
              label={t(
                service.status === 'reconnect' ? 'services.reconnect' : 'services.connect',
                { name: service.name },
              )}
              busy={pendingId === service.id}
              disabled={pendingId !== null}
              onPress={() => void run(service, () => connect(service))}
            />
          )}
          {service.status === 'connected' && (
            <ServiceButton
              label={t('services.disconnect', { name: service.name })}
              busy={pendingId === service.id}
              disabled={pendingId !== null}
              onPress={() => onDisconnect(service)}
            />
          )}
        </View>
      ))}
    </ScrollView>
  );
}

type ServiceButtonProps = { label: string; busy: boolean; disabled: boolean; onPress: () => void };

function ServiceButton({ label, busy, disabled, onPress }: ServiceButtonProps) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={styles.button}
    >
      <Text style={formStyles.buttonText}>{busy ? t('services.pending') : label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 16 },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 8 },
  text: { fontSize: 16, marginBottom: 8 },
  service: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#6B7280' },
  name: { fontSize: 18, fontWeight: '600', marginBottom: 4 },
  button: { ...formStyles.button, marginBottom: 4, paddingHorizontal: 16 },
});
