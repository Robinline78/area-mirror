import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { checkServerUrl, login } from './api';
import { Button } from './Button';

type Props = {
  initialUrl: string;
  allowHttp: boolean;
  onLogin: (serverUrl: string, token: string) => void;
};

export function LoginScreen({ initialUrl, allowHttp, onLogin }: Props) {
  const { t, i18n } = useTranslation();
  const [serverUrl, setServerUrl] = useState(initialUrl);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  async function submit() {
    const url = serverUrl.trim().replace(/\/$/, ''); // sans le « / » final
    const urlError = checkServerUrl(url, allowHttp);
    if (urlError) return setError(t(`errors.${urlError}`)); // pas de requête si l'adresse est mauvaise

    try {
      const token = await login(url, email.trim(), password);
      onLogin(url, token);
    } catch (e) {
      setError(e instanceof Error && e.message === 'unauthorized' ? t('errors.credentials') : t('errors.network'));
    }
  }

  return (
    <View>
      <Text accessibilityRole="header" style={styles.title}>{t('login.title')}</Text>

      {/* accessibilityLabel : le nom que TalkBack lit pour chaque champ */}
      <Text style={styles.label}>{t('login.serverUrl')}</Text>
      <TextInput accessibilityLabel={t('login.serverUrl')} value={serverUrl} onChangeText={setServerUrl}
        placeholder="https://area.example.com" autoCapitalize="none" keyboardType="url" style={styles.input} />

      <Text style={styles.label}>{t('login.email')}</Text>
      <TextInput accessibilityLabel={t('login.email')} value={email} onChangeText={setEmail}
        autoCapitalize="none" keyboardType="email-address" style={styles.input} />

      <Text style={styles.label}>{t('login.password')}</Text>
      <TextInput accessibilityLabel={t('login.password')} value={password} onChangeText={setPassword}
        secureTextEntry style={styles.input} />

      <Button label={t('login.submit')} onPress={submit} />
      {/* rôle « alert » : TalkBack lit l'erreur dès qu'elle apparaît */}
      {error !== '' && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

      <Button label="Français" onPress={() => i18n.changeLanguage('fr')} />
      <Button label="English" onPress={() => i18n.changeLanguage('en')} />
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 24, fontWeight: '700', marginBottom: 16 },
  label: { fontSize: 16, marginTop: 8 },
  input: { minHeight: 48, borderWidth: 1, borderColor: '#6B7280', borderRadius: 8, paddingHorizontal: 12, fontSize: 16 },
  error: { color: '#B91C1C', fontSize: 16, marginVertical: 8 },
});
