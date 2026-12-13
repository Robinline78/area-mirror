import { Link, Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput } from 'react-native';

import { type AuthError, register } from '../api/auth';
import { loadServerAddress } from '../api/storage';
import { formStyles as styles } from '../styles';

const ERRORS: Record<AuthError, string> = {
  'invalid-input': 'Saisissez un email valide et un mot de passe de 12 caractères minimum.',
  'wrong-credentials': 'Le serveur a refusé la demande.', // le serveur ne renvoie pas 401 ici
  unreachable: "Serveur injoignable. Vérifiez l'adresse du serveur.",
  'server-error': 'Le serveur a renvoyé une erreur. Réessayez plus tard.',
};

export default function RegisterScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [confirmationUrl, setConfirmationUrl] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  async function submit() {
    const address = await loadServerAddress();
    if (address === null) {
      setMessage("Réglez d'abord l'adresse du serveur.");
      return;
    }

    setBusy(true);
    setMessage('Création du compte…');
    const result = await register(address, email.trim(), password);
    setBusy(false);

    if (!result.ok) {
      setMessage(ERRORS[result.error]);
      return;
    }
    setMessage('Compte créé. Confirmez votre adresse avec le lien reçu par email, puis connectez-vous.');
    setConfirmationUrl(result.confirmationUrl);
  }

  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Inscription' }} />
      <Text accessibilityRole="header" style={styles.title}>
        Créer un compte
      </Text>

      <Text style={styles.label}>Email</Text>
      <TextInput
        accessibilityLabel="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        style={styles.input}
      />

      <Text style={styles.label}>Mot de passe (12 caractères minimum)</Text>
      <TextInput
        accessibilityLabel="Mot de passe, 12 caractères minimum"
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={submit}
        secureTextEntry
        autoComplete="new-password"
        style={styles.input}
      />

      {/* Toujours affiché, même vide : TalkBack n'annonce que les changements d'une zone déjà présente. */}
      <Text accessibilityLiveRegion="polite" style={styles.message}>
        {message}
      </Text>

      {/* En développement seulement : sans email configuré, le serveur renvoie le lien ici. */}
      {confirmationUrl !== undefined && (
        <Text selectable style={styles.message}>
          Lien de confirmation (développement) : {confirmationUrl}
        </Text>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: busy, busy }}
        disabled={busy}
        onPress={submit}
        style={styles.button}
      >
        <Text style={styles.buttonText}>Créer le compte</Text>
      </Pressable>

      <Link href="/login" replace style={styles.link}>
        Déjà un compte ? Se connecter
      </Link>
    </ScrollView>
  );
}
