// Styles communs aux deux écrans de l'historique.
import { StyleSheet } from 'react-native';

import { BLUE } from '../styles';

export const runStyles = StyleSheet.create({
  screen: { padding: 16 },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 8 },
  subtitle: { fontSize: 20, fontWeight: '700', marginTop: 16 },
  text: { fontSize: 16, marginVertical: 8 },
  // 48 dp : taille minimale d'une zone tactile recommandée par Android.
  row: {
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#6B7280',
  },
  name: { fontSize: 16, fontWeight: '600' },
  link: { fontSize: 16, color: BLUE, textDecorationLine: 'underline' },
});
