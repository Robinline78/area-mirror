import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { About, ApiError, checkServerUrl, createApi } from '../api';
import { LANGUAGES, Language } from '../i18n';
import { Button, Field, Heading, Message } from '../ui';

type Props = {
  serverUrl: string | null;
  loggedIn: boolean;
  allowHttp: boolean;
  onServer: (url: string, about: About) => void;
  onLogin: (token: string) => void;
  onLogout: () => void;
  onLanguage: (lng: Language) => void;
};

export function SettingsScreen({ serverUrl, loggedIn, allowHttp, onServer, onLogin, onLogout, onLanguage }: Props) {
  const { t, i18n } = useTranslation();
  const [url, setUrl] = useState(serverUrl ?? '');
  const [serverMsg, setServerMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function connect() {
    const check = checkServerUrl(url, allowHttp);
    if (!check.ok) return setServerMsg({ kind: 'error', text: t(`errors.${check.reason}`) });
    setBusy(true);
    try {
      const about = await createApi(check.url, null).about();
      setUrl(check.url);
      setServerMsg({ kind: 'success', text: t('settings.connected', { count: about.server.services.length }) });
      onServer(check.url, about);
    } catch (e) {
      setServerMsg({ kind: 'error', text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  async function login() {
    if (!serverUrl) return setLoginError(t('workflows.needServer'));
    setBusy(true);
    try {
      const { token } = await createApi(serverUrl, null).login(email.trim(), password);
      setPassword('');
      setLoginError(null);
      onLogin(token);
    } catch (e) {
      setLoginError(e instanceof ApiError && e.kind === 'unauthorized' ? t('errors.credentials') : errorText(e));
    } finally {
      setBusy(false);
    }
  }

  function errorText(e: unknown) {
    if (e instanceof ApiError) return t(`errors.${e.kind}`, { status: e.status });
    return t('errors.network');
  }

  return (
    <ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">
      <Heading>{t('settings.server')}</Heading>
      <Field
        label={t('settings.serverUrl')}
        hint={t('settings.serverHint')}
        value={url}
        onChangeText={setUrl}
        keyboardType="url"
        inputMode="url"
        onSubmitEditing={connect}
      />
      <Button label={t('settings.connect')} onPress={connect} disabled={busy} />
      {serverMsg && <Message kind={serverMsg.kind}>{serverMsg.text}</Message>}

      <Heading>{t('settings.account')}</Heading>
      {loggedIn ? (
        <>
          <Message kind="success">{t('settings.loggedIn')}</Message>
          <Button label={t('settings.logout')} variant="secondary" onPress={onLogout} />
        </>
      ) : (
        <>
          <Field label={t('settings.email')} value={email} onChangeText={setEmail} keyboardType="email-address"
            autoComplete="email" textContentType="username" />
          <Field label={t('settings.password')} value={password} onChangeText={setPassword} secureTextEntry
            autoComplete="current-password" textContentType="password" />
          <Button label={t('settings.login')} onPress={login} disabled={busy || !serverUrl} />
          {loginError && <Message kind="error">{loginError}</Message>}
        </>
      )}

      <Heading>{t('settings.language')}</Heading>
      <View style={s.row}>
        {LANGUAGES.map((lng) => (
          <Button
            key={lng}
            label={lng === 'fr' ? 'Français' : 'English'}
            variant="secondary"
            selected={i18n.language === lng}
            onPress={() => onLanguage(lng)}
          />
        ))}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { padding: 16 },
  row: { flexDirection: 'row', gap: 8 },
});
