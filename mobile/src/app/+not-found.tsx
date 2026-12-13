import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

export default function NotFoundScreen() {
  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'Page introuvable' }} />
      <Text accessibilityRole="header" style={styles.title}>
        Page introuvable
      </Text>
      <Link href="/" style={styles.link}>
        Retour à l'accueil
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 16 },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 16 },
  // 48 dp : taille minimale d'une zone tactile recommandée par Android.
  link: { minHeight: 48, fontSize: 16, color: '#1D4ED8', textDecorationLine: 'underline' },
});
