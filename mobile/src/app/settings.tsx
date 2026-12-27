import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { parseServerAddress, type ServerAddressError } from '../api/address';
import { checkServerHealth, HEALTH_TIMEOUT_MS, type HealthResult } from '../api/health';
import { loadServerAddress, saveServerAddress } from '../api/storage';
import { setLanguage, type TranslationKey } from '../i18n';
import { type Language, LANGUAGES } from '../i18n/language';

const EXAMPLE = 'http://192.168.1.10:3000';

type Tone = 'info' | 'success' | 'error';
// La clé du message, pas son texte : il change de langue avec le reste de l'écran.
type Message = { tone: Tone; key: TranslationKey };

const ADDRESS_ERRORS: Record<ServerAddressError, TranslationKey> = {
  empty: 'settings.addressErrors.empty',
  invalid: 'settings.addressErrors.invalid',
  scheme: 'settings.addressErrors.scheme',
  'https-required': 'settings.addressErrors.httpsRequired',
  credentials: 'settings.addressErrors.credentials',
  query: 'settings.addressErrors.query',
};

const HEALTH_MESSAGES: Record<HealthResult, Message> = {
  ok: { tone: 'success', key: 'settings.health.ok' },
  'database-down': { tone: 'error', key: 'settings.health.databaseDown' },
  unexpected: { tone: 'error', key: 'settings.health.unexpected' },
  unreachable: { tone: 'error', key: 'settings.health.unreachable' },
  timeout: { tone: 'error', key: 'settings.health.timeout' },
};

export default function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const [input, setInput] = useState('');
  const [message, setMessage] = useState<Message | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    // Ne remplace pas ce que l'utilisateur aurait déjà commencé à taper.
    void loadServerAddress().then((saved) => {
      if (saved !== null) setInput((current) => (current === '' ? saved : current));
    });
  }, []);

  // Renvoie l'adresse normalisée, ou null après avoir affiché l'erreur.
  function validate(): string | null {
    const parsed = parseServerAddress(input);
    if (parsed.ok) return parsed.address;
    setMessage({ tone: 'error', key: ADDRESS_ERRORS[parsed.error] });
    return null;
  }

  async function testConnection() {
    const address = validate();
    if (address === null) return;
    setTesting(true);
    setMessage({ tone: 'info', key: 'settings.testing' });
    setMessage(HEALTH_MESSAGES[await checkServerHealth(address)]);
    setTesting(false);
  }

  async function save() {
    const address = validate();
    if (address === null) return;
    try {
      await saveServerAddress(address);
      setInput(address); // montre l'adresse telle qu'elle est enregistrée (sans « / » final…)
      setMessage({ tone: 'success', key: 'settings.saved' });
    } catch {
      setMessage({ tone: 'error', key: 'settings.saveFailed' });
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: t('settings.screenTitle') }} />
      <Text accessibilityRole="header" style={styles.title}>
        {t('settings.addressTitle')}
      </Text>
      <Text style={styles.help}>{t('settings.addressHelp', { example: EXAMPLE })}</Text>

      <TextInput
        accessibilityLabel={t('settings.addressLabel')}
        accessibilityHint={t('settings.addressHint', { example: EXAMPLE })}
        value={input}
        onChangeText={setInput}
        onSubmitEditing={save}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        returnKeyType="done"
        style={styles.input}
      />

      {/* Toujours affiché, même vide : TalkBack n'annonce que les changements d'une zone déjà présente. */}
      <Text
        accessibilityLiveRegion="polite"
        style={[styles.message, message && toneStyles[message.tone]]}
      >
        {/* seconds ne sert qu'au message de délai dépassé ; les autres l'ignorent. */}
        {message === null ? '' : t(message.key, { seconds: HEALTH_TIMEOUT_MS / 1000 })}
      </Text>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: testing, busy: testing }}
        disabled={testing}
        onPress={testConnection}
        style={({ pressed }) => [styles.button, styles.secondary, pressed && styles.secondaryPressed]}
      >
        <Text style={styles.secondaryText}>{t('settings.test')}</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={save}
        style={({ pressed }) => [styles.button, styles.primary, pressed && styles.primaryPressed]}
      >
        <Text style={styles.primaryText}>{t('settings.save')}</Text>
      </Pressable>

      <Text accessibilityRole="header" style={[styles.title, styles.section]}>
        {t('language.title')}
      </Text>
      {/* Boutons radio : TalkBack annonce « sélectionné » sur la langue en cours. */}
      <View accessibilityRole="radiogroup">
        {LANGUAGES.map((language: Language) => {
          const selected = i18n.language === language;
          return (
            <Pressable
              key={language}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => void setLanguage(language)}
              style={({ pressed }) => [
                styles.button,
                selected ? styles.primary : styles.secondary,
                pressed && (selected ? styles.primaryPressed : styles.secondaryPressed),
              ]}
            >
              <Text style={selected ? styles.primaryText : styles.secondaryText}>
                {/* Chaque langue est écrite dans sa propre langue, pour qu'on la reconnaisse. */}
                {t(`language.${language}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

// au moins 4,5:1 pour le texte (WCAG 1.4.3).
const BLUE = '#1D4ED8'; // 6,0:1

const styles = StyleSheet.create({
  screen: { padding: 16 },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 8 },
  section: { marginTop: 16, marginBottom: 12 },
  help: { fontSize: 16, color: '#374151', marginBottom: 12 },
  // Bordure #6B7280 : 4,3:1, au-dessus des 3:1 demandés pour repérer un champ (WCAG 1.4.11).
  input: {
    minHeight: 48,
    paddingHorizontal: 12,
    fontSize: 16,
    color: '#111827',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#6B7280',
    borderRadius: 8,
  },
  message: { minHeight: 24, fontSize: 16, marginVertical: 12 },
  // 48 dp : taille minimale d'une zone tactile recommandée par Android.
  button: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 24,
    marginBottom: 12,
  },
  primary: { backgroundColor: BLUE },
  primaryPressed: { backgroundColor: '#1E3A8A' },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  secondary: { borderWidth: 2, borderColor: BLUE },
  secondaryPressed: { backgroundColor: '#DBEAFE' },
  secondaryText: { color: BLUE, fontSize: 16, fontWeight: '600' },
});

// Le message dit lui-même s'il s'agit d'une erreur : la couleur ne fait que le renforcer.
const toneStyles = StyleSheet.create({
  info: { color: '#374151' }, // 9,2:1
  success: { color: '#166534' }, // 6,4:1
  error: { color: '#B91C1C' }, // 5,8:1
});
