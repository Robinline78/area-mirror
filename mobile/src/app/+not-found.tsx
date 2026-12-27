import { Link, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

export default function NotFoundScreen() {
  const { t } = useTranslation();
  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: t('notFound.title') }} />
      <Text accessibilityRole="header" style={styles.title}>
        {t('notFound.title')}
      </Text>
      <Link href="/" style={styles.link}>
        {t('notFound.home')}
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
