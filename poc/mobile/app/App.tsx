import './src/i18n';

import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { HomeScreen } from './src/HomeScreen';
import { LoginScreen } from './src/LoginScreen';
import { deleteToken, loadServerUrl, loadToken, saveServerUrl, saveToken } from './src/storage';

// allowHttp : http:// est accepté en développement seulement (__DEV__), jamais dans l'APK de release.
export default function App({ allowHttp = __DEV__ }: { allowHttp?: boolean }) {
  const [loading, setLoading] = useState(true);
  const [serverUrl, setServerUrl] = useState('');
  const [token, setToken] = useState<string | null>(null);

  // Au démarrage, on relit ce qui est sauvegardé sur le téléphone.
  useEffect(() => {
    Promise.all([loadServerUrl(), loadToken()]).then(([savedUrl, savedToken]) => {
      setServerUrl(savedUrl ?? '');
      setToken(savedToken);
      setLoading(false);
    });
  }, []);

  async function handleLogin(url: string, newToken: string) {
    await saveServerUrl(url);
    await saveToken(newToken);
    setServerUrl(url);
    setToken(newToken);
  }

  const handleLogout = useCallback(async () => {
    await deleteToken();
    setToken(null);
  }, []);

  if (loading) return null;

  return (
    <View style={styles.container}>
      {token ? (
        <HomeScreen serverUrl={serverUrl} token={token} onLogout={handleLogout} />
      ) : (
        <LoginScreen initialUrl={serverUrl} allowHttp={allowHttp} onLogin={handleLogin} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, paddingTop: 48, backgroundColor: '#FFFFFF' },
});
