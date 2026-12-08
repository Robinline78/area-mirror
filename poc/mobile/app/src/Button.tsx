import { Pressable, StyleSheet, Text } from 'react-native';

// Bouton accessible : TalkBack l'annonce comme un « bouton » avec son texte,
// et sa zone tactile fait au moins 48 dp de haut (recommandation Android et WCAG).
export function Button({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.button}>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Texte blanc sur ce bleu : contraste de 6,7:1, au-dessus des 4,5:1 demandés par le niveau AA.
  button: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginVertical: 4,
    borderRadius: 8,
    backgroundColor: '#1D4ED8',
  },
  label: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});
