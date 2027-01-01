// Styles communs aux formulaires (connexion, inscription).
import { StyleSheet } from 'react-native';

// Contraste d'au moins 4,5:1 pour le texte (WCAG 1.4.3).
export const BLUE = '#1D4ED8'; // 6,0:1 sur fond blanc

export const formStyles = StyleSheet.create({
  screen: { padding: 16 },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 16 },
  label: { fontSize: 16, marginBottom: 4 },
  // Bordure #6B7280 : 4,3:1, au-dessus des 3:1 demandés pour repérer un champ (WCAG 1.4.11).
  input: {
    minHeight: 48,
    paddingHorizontal: 12,
    marginBottom: 12,
    fontSize: 16,
    color: '#111827',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#6B7280',
    borderRadius: 8,
  },
  message: { minHeight: 24, fontSize: 16, marginBottom: 12 },
  // 48 dp : taille minimale d'une zone tactile recommandée par Android.
  button: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 24,
    marginBottom: 16,
    backgroundColor: BLUE,
  },
  // Bouton moins important que le principal : bordure de 4,3:1 (3:1 demandés).
  secondaryButton: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 24,
    marginBottom: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#6B7280',
  },
  secondaryButtonText: { color: '#111827', fontSize: 16, fontWeight: '600' },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  link: { minHeight: 48, fontSize: 16, color: BLUE, textDecorationLine: 'underline' },
});
