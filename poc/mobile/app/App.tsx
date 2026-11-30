import './src/i18n';

import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StatusBar as RNStatusBar, StyleSheet, View } from 'react-native';

import { About, createApi } from './src/api';
import { Language } from './src/i18n';
import { ServicesScreen } from './src/screens/ServicesScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { WorkflowsScreen } from './src/screens/WorkflowsScreen';
import { prefs, session } from './src/storage';
import { Button, colors } from './src/ui';

type Tab = 'workflows' | 'services' | 'settings';

/**
 * @param allowHttp HTTP en clair toléré : vrai en développement seulement (voir checkServerUrl).
 */
export default function App({ allowHttp = __DEV__ }: { allowHttp?: boolean }) {
  const { t, i18n } = useTranslation();
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>('settings');
  const [serverUrl, setServerUrl] = useState<string | null>(null);
  const [about, setAbout] = useState<About | null>(null);
  const [token, setToken] = useState<string | null>(null);

  // Au démarrage : on relit l'adresse du serveur, la langue et le token.
  useEffect(() => {
    (async () => {
      const [url, lng, saved] = await Promise.all([prefs.getServerUrl(), prefs.getLanguage(), session.get()]);
      if (lng) await i18n.changeLanguage(lng);
      if (url) {
        setServerUrl(url);
        createApi(url, null).about().then(setAbout, () => setAbout(null));
      }
      if (saved) setToken(saved);
      if (url && saved) setTab('workflows');
      setReady(true);
    })();
  }, [i18n]);

  const api = useMemo(() => (serverUrl ? createApi(serverUrl, token) : null), [serverUrl, token]);

  const logout = useCallback(async () => {
    await session.clear();
    setToken(null);
  }, []);

  if (!ready) return <View style={s.root} />;

  return (
    <View style={s.root}>
      <StatusBar style="dark" />
      <View accessibilityRole="tablist" accessibilityLabel={t('tabs.label')} style={s.tabs}>
        {(['workflows', 'services', 'settings'] as const).map((id) => (
          <Button key={id} role="tab" label={t(`tabs.${id}`)} variant="secondary" selected={tab === id}
            onPress={() => setTab(id)} />
        ))}
      </View>
      {tab === 'workflows' && <WorkflowsScreen api={api} loggedIn={!!token} onUnauthorized={logout} />}
      {tab === 'services' && <ServicesScreen about={about} />}
      {tab === 'settings' && (
        <SettingsScreen
          serverUrl={serverUrl}
          loggedIn={!!token}
          allowHttp={allowHttp}
          onServer={async (url, a) => {
            await prefs.setServerUrl(url);
            setServerUrl(url);
            setAbout(a);
          }}
          onLogin={async (tok) => {
            await session.set(tok);
            setToken(tok);
            setTab('workflows');
          }}
          onLogout={logout}
          onLanguage={async (lng: Language) => {
            await prefs.setLanguage(lng);
            await i18n.changeLanguage(lng);
          }}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
    paddingTop: Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? 24) : 44,
  },
  tabs: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 8, gap: 4 },
});
