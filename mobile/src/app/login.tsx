import { Link, router, Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, TextInput } from 'react-native';

import { type AuthError, login } from '../api/auth';
import { saveToken } from '../api/session';
import { loadServerAddress } from '../api/storage';
import type { TranslationKey } from '../i18n';
import { formStyles as styles } from '../styles';

const ERRORS: Record<AuthError, TranslationKey> = {
  'invalid-input': 'login.errors.invalidInput',
  'wrong-credentials': 'login.errors.wrongCredentials',
  disabled: 'login.errors.disabled',
  unreachable: 'common.unreachable',
  'server-error': 'common.serverError',
};

export default function LoginScreen() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<TranslationKey | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const address = await loadServerAddress();
    if (address === null) {
      setMessage('common.serverAddressMissing');
      return;
    }

    setBusy(true);
    setMessage('login.pending');
    const result = await login(address, email.trim(), password);
    setBusy(false);

    if (!result.ok) {
      setMessage(ERRORS[result.error]);
      return;
    }
    await saveToken(result.token);
    router.replace('/'); // « replace » : le bouton retour ne ramène pas sur cet écran
  }

  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: t('login.screenTitle') }} />
      <Text accessibilityRole="header" style={styles.title}>
        {t('login.title')}
      </Text>

      <Text style={styles.label}>{t('common.email')}</Text>
      <TextInput
        accessibilityLabel={t('common.email')}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        style={styles.input}
      />

      <Text style={styles.label}>{t('login.password')}</Text>
      <TextInput
        accessibilityLabel={t('login.password')}
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={submit}
        secureTextEntry
        autoComplete="current-password"
        style={styles.input}
      />

      {/* Toujours affiché, même vide : TalkBack n'annonce que les changements d'une zone déjà présente. */}
      <Text accessibilityLiveRegion="polite" style={styles.message}>
        {message === null ? '' : t(message)}
      </Text>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: busy, busy }}
        disabled={busy}
        onPress={submit}
        style={styles.button}
      >
        <Text style={styles.buttonText}>{t('login.submit')}</Text>
      </Pressable>

      <Link href="/register" replace style={styles.link}>
        {t('login.toRegister')}
      </Link>
      <Link href="/settings" style={styles.link}>
        {t('common.settingsLink')}
      </Link>
    </ScrollView>
  );
}
