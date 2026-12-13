import { Link, router, Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput } from 'react-native';

import { type AuthError, login } from '../api/auth';
import { saveToken } from '../api/session';
import { loadServerAddress } from '../api/storage';
import { formStyles as styles } from '../styles';

const ERRORS: Record<AuthError, string> = {
  'invalid-input': 'Saisissez un email valide et votre mot de passe.',
  'wrong-credentials':
    'Email ou mot de passe incorrect, ou compte pas encore confirmé (voir le lien reçu par email).',
  unreachable: "Serveur injoignable. Vérifiez l'adresse du serveur.",
  'server-error': 'Le serveur a renvoyé une erreur. Réessayez plus tard.',
};

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    const address = await loadServerAddress();
    if (address === null) {
      setMessage("Réglez d'abord l'adresse du serveur.");
      return;
    }

    setBusy(true);
    setMessage('Connexion…');
    const result = await login(address, email.trim(), password);
    setBusy(false);

    if (!result.ok) {
      setMessage(ERRORS[result.error]);
      return;
    }
    await saveToken(result.token);
    router.replace('/'); // « replace » : le bouton retour ne ramène pas sur cet écran
  }

  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Connexion' }} />
      <Text accessibilityRole="header" style={styles.title}>
        Se connecter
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

      <Text style={styles.label}>Mot de passe</Text>
      <TextInput
        accessibilityLabel="Mot de passe"
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={submit}
        secureTextEntry
        autoComplete="current-password"
        style={styles.input}
      />

      {/* Toujours affiché, même vide : TalkBack n'annonce que les changements d'une zone déjà présente. */}
      <Text accessibilityLiveRegion="polite" style={styles.message}>
        {message}
      </Text>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: busy, busy }}
        disabled={busy}
        onPress={submit}
        style={styles.button}
      >
        <Text style={styles.buttonText}>Se connecter</Text>
      </Pressable>

      <Link href="/register" replace style={styles.link}>
        Pas encore de compte ? Créer un compte
      </Link>
      <Link href="/settings" style={styles.link}>
        Régler l'adresse du serveur
      </Link>
    </ScrollView>
  );
}
