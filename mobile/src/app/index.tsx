import { Link, Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { deleteToken, loadToken } from '../api/session';
import { loadServerAddress } from '../api/storage';
import { formStyles } from '../styles';

export default function HomeScreen() {
  // undefined : pas encore lu. null : pas de token, donc pas connecté.
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [address, setAddress] = useState<string | null>(null);

  // Relu à chaque fois que l'écran revient au premier plan (après la connexion, les réglages…).
  useFocusEffect(
    useCallback(() => {
      void loadToken().then(setToken);
      void loadServerAddress().then(setAddress);
    }, []),
  );

  async function logout() {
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
      <Text style={styles.text}>Vous êtes connecté.</Text>
      <Text style={styles.text}>Serveur : {address ?? 'aucun'}</Text>

      <Link href="/settings" style={formStyles.link}>
        Régler l'adresse du serveur
      </Link>

      <Pressable accessibilityRole="button" onPress={logout} style={formStyles.button}>
        <Text style={formStyles.buttonText}>Se déconnecter</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 16 },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 16 },
  text: { fontSize: 16, marginBottom: 8 },
});
