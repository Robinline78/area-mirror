import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { loadServerAddress } from '../api/storage';

export default function HomeScreen() {
  const [address, setAddress] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void loadServerAddress().then(setAddress);
    }, []),
  );

  return (
    <View style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>
        AREA
      </Text>
      <Text style={styles.text}>
        {address === null ? 'Aucun serveur réglé.' : `Serveur : ${address}`}
      </Text>
      <Link href="/settings" style={styles.link}>
        Régler l'adresse du serveur
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 16 },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 16 },
  text: { fontSize: 16, marginBottom: 8 },
  // 48 dp : taille minimale d'une zone tactile recommandée par Android.
  link: { minHeight: 48, fontSize: 16, color: '#1D4ED8', textDecorationLine: 'underline' },
});
