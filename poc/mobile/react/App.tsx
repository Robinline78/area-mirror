// Écran « Mes workflows » : un workflow avec son interrupteur, et un bouton de déconnexion.
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { logout } from './session';

export default function App() {
  const [enabled, setEnabled] = useState(true);

  return (
    <View style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>Mes workflows</Text>

      <View style={styles.row}>
        <Text style={styles.name}>Issue GitHub → Discord</Text>
        {/* accessibilityLabel : le nom que TalkBack lit avant « interrupteur, activé » */}
        <Switch accessibilityLabel="Issue GitHub → Discord" value={enabled} onValueChange={setEnabled} />
      </View>

      <Pressable accessibilityRole="button" style={styles.button} onPress={logout}>
        <Text style={styles.buttonText}>Se déconnecter</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 16, paddingTop: 48 },
  title: { fontSize: 22, fontWeight: '700', marginBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  name: { flex: 1, fontSize: 16 },
  // 48 dp : taille minimale d'une zone tactile recommandée par Android.
  button: { minHeight: 48, justifyContent: 'center', alignItems: 'center', marginTop: 16, borderRadius: 24, backgroundColor: '#1D4ED8' },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});
