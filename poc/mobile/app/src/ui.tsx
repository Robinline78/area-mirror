// Briques d'interface accessibles, réutilisées par tous les écrans.
// Règles appliquées partout (WCAG AA, et ce que TalkBack attend) :
// - chaque élément interactif a un rôle et un nom ;
// - zone tactile d'au moins 48 dp (recommandation Android, au-delà du minimum WCAG 2.2 de 24 px) ;
// - couleurs choisies pour un contraste d'au moins 4,5:1 sur fond blanc ;
// - les erreurs et confirmations sont annoncées sans que le focus ait à bouger.

import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';

export const colors = {
  text: '#1a1a1a', // 17,4:1 sur blanc
  muted: '#4a4a4a', // 8,9:1
  primary: '#0b57d0', // 6,4:1 (texte blanc sur ce fond : idem)
  error: '#b3261e', // 6,5:1
  success: '#146c2e', // 6,6:1
  border: '#757575', // 4,6:1, contraste non textuel (WCAG 1.4.11 demande 3:1)
  background: '#ffffff',
};

export const MIN_TOUCH = 48;

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  selected?: boolean;
  disabled?: boolean;
  role?: 'button' | 'tab';
};

export function Button({ label, onPress, variant = 'primary', selected, disabled, role = 'button' }: ButtonProps) {
  const primary = variant === 'primary' || selected;
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, selected: !!selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary ? styles.buttonPrimary : styles.buttonSecondary,
        pressed && { opacity: 0.8 },
        disabled && { opacity: 0.5 },
      ]}
    >
      <Text style={[styles.buttonText, { color: primary ? '#fff' : colors.primary }]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, hint, ...input }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={styles.field}>
      {/* Le libellé visible est masqué à TalkBack : le champ porte déjà le même nom. */}
      <Text style={styles.label} importantForAccessibility="no">
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={hint}
        placeholder={hint}
        placeholderTextColor={colors.muted}
        style={styles.input}
        autoCapitalize="none"
        autoCorrect={false}
        {...input}
      />
    </View>
  );
}

/** Message annoncé par TalkBack dès qu'il apparaît (région live). */
export function Message({ kind, children }: { kind: 'error' | 'success'; children: ReactNode }) {
  return (
    <Text
      accessibilityRole={kind === 'error' ? 'alert' : 'text'}
      accessibilityLiveRegion={kind === 'error' ? 'assertive' : 'polite'}
      style={[styles.message, { color: kind === 'error' ? colors.error : colors.success }]}
    >
      {children}
    </Text>
  );
}

export function Heading({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="header" style={styles.heading}>
      {children}
    </Text>
  );
}

export const styles = StyleSheet.create({
  button: {
    minHeight: MIN_TOUCH,
    minWidth: MIN_TOUCH,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
  },
  buttonPrimary: { backgroundColor: colors.primary },
  buttonSecondary: { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.primary },
  buttonText: { fontSize: 16, fontWeight: '600' },
  field: { marginVertical: 6 },
  label: { fontSize: 14, color: colors.text, marginBottom: 4 },
  input: {
    minHeight: MIN_TOUCH,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 16,
    color: colors.text,
  },
  message: { fontSize: 15, marginVertical: 6 },
  heading: { fontSize: 22, fontWeight: '700', color: colors.text, marginVertical: 8 },
  body: { fontSize: 16, color: colors.text },
  muted: { fontSize: 14, color: colors.muted },
});
