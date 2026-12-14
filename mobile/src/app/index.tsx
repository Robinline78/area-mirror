import { Link, Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { checkSession, logout } from '../api/auth';
import { deleteToken, loadToken } from '../api/session';
import { loadServerAddress } from '../api/storage';
import { formStyles } from '../styles';

export default function HomeScreen() {
  // undefined : pas encore lu. null : pas de token, donc pas connecté.
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [address, setAddress] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Relu à chaque fois que l'écran revient au premier plan (après la connexion, les réglages…).
  useFocusEffect(
    useCallback(() => {
      void (async () => {
        const savedToken = await loadToken();
        const savedAddress = await loadServerAddress();
        setToken(savedToken);
        setAddress(savedAddress);
        if (savedToken === null || savedAddress === null) return;

        // Le token peut avoir expiré ou été annulé : on demande au serveur.
        // S'il ne répond pas, on reste connecté (pas de réseau ne veut pas dire déconnecté).
        const session = await checkSession(savedAddress, savedToken);
        if (session.ok) {
          setEmail(session.email);
        } else if (session.error === 'expired') {
          await deleteToken();
          setToken(null); // renvoie vers la connexion
        }
      })();
    }, []),
  );

  async function onLogout() {
    setBusy(true);
    if (token && address) await logout(address, token);
    await deleteToken();
    router.replace('/login');
  }

  if (token === undefined) return null;
  if (token === null) return <Redirect href="/login" />;

  return (
    <View style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>
        AREA
      </Text>
      <Text style={styles.text}>
        {email ? `Connecté en tant que ${email}.` : 'Vous êtes connecté.'}
      </Text>
      <Text style={styles.text}>Serveur : {address ?? 'aucun'}</Text>

      <Link href="/settings" style={formStyles.link}>
        Régler l'adresse du serveur
      </Link>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: busy, busy }}
        disabled={busy}
        onPress={onLogout}
        style={formStyles.button}
      >
        <Text style={formStyles.buttonText}>{busy ? 'Déconnexion…' : 'Se déconnecter'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 16 },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 16 },
  text: { fontSize: 16, marginBottom: 8 },
});
