import { Link, Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, TextInput } from 'react-native';

import { type AuthError, register } from '../api/auth';
import { loadServerAddress } from '../api/storage';
import type { TranslationKey } from '../i18n';
import { formStyles as styles } from '../styles';

const ERRORS: Record<AuthError, TranslationKey> = {
  'invalid-input': 'register.errors.invalidInput',
  'wrong-credentials': 'register.errors.wrongCredentials', // le serveur ne renvoie pas 401 ici
  disabled: 'common.serverError', // ni 403
  unreachable: 'common.unreachable',
  'server-error': 'common.serverError',
};

export default function RegisterScreen() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<TranslationKey | null>(null);
  const [confirmationUrl, setConfirmationUrl] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  async function submit() {
    const address = await loadServerAddress();
    if (address === null) {
      setMessage('common.serverAddressMissing');
      return;
    }

    setBusy(true);
    setMessage('register.pending');
    const result = await register(address, email.trim(), password);
    setBusy(false);

    if (!result.ok) {
      setMessage(ERRORS[result.error]);
      return;
    }
    setMessage('register.success');
    setConfirmationUrl(result.confirmationUrl);
  }

  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: t('register.screenTitle') }} />
      <Text accessibilityRole="header" style={styles.title}>
        {t('register.title')}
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

      <Text style={styles.label}>{t('register.password')}</Text>
      <TextInput
        accessibilityLabel={t('register.passwordLabel')}
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={submit}
        secureTextEntry
        autoComplete="new-password"
        style={styles.input}
      />

      {/* Toujours affiché, même vide : TalkBack n'annonce que les changements d'une zone déjà présente. */}
      <Text accessibilityLiveRegion="polite" style={styles.message}>
        {message === null ? '' : t(message)}
      </Text>

      {/* En développement seulement : sans email configuré, le serveur renvoie le lien ici. */}
      {confirmationUrl !== undefined && (
        <Text selectable style={styles.message}>
          {t('register.confirmationLink', { url: confirmationUrl })}
        </Text>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: busy, busy }}
        disabled={busy}
        onPress={submit}
        style={styles.button}
      >
        <Text style={styles.buttonText}>{t('register.submit')}</Text>
      </Pressable>

      <Link href="/login" replace style={styles.link}>
        {t('register.toLogin')}
      </Link>
    </ScrollView>
  );
}
