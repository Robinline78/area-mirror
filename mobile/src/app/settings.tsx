import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';

import { parseServerAddress, type ServerAddressError } from '../api/address';
import { checkServerHealth, HEALTH_TIMEOUT_MS, type HealthResult } from '../api/health';
import { loadServerAddress, saveServerAddress } from '../api/storage';

const EXAMPLE = 'http://192.168.1.10:3000';

type Message = { tone: 'info' | 'success' | 'error'; text: string };

const ADDRESS_ERRORS: Record<ServerAddressError, string> = {
  empty: "Saisissez l'adresse du serveur.",
  invalid: "Cette adresse n'est pas valide.",
  scheme: "L'adresse doit commencer par http:// ou https://.",
  'https-required':
    "http:// n'est accepté que pour une adresse du réseau local (192.168.x.x, 10.x.x.x…). Utilisez https://.",
  credentials: "L'adresse ne doit contenir ni identifiant ni mot de passe.",
  query: "L'adresse ne doit contenir ni « ? » ni « # ».",
};

const HEALTH_MESSAGES: Record<HealthResult, Message> = {
  ok: { tone: 'success', text: 'Connexion réussie : le serveur est joignable.' },
  'database-down': {
    tone: 'error',
    text: 'Le serveur répond, mais sa base de données est indisponible.',
  },
  unexpected: {
    tone: 'error',
    text: "Quelque chose répond à cette adresse, mais ce n'est pas le serveur AREA. Vérifiez le port.",
  },
  unreachable: {
    tone: 'error',
    text: "Serveur injoignable. Vérifiez l'adresse, et que le téléphone est sur le même réseau que le serveur.",
  },
  timeout: {
    tone: 'error',
    text: `Le serveur n'a pas répondu en ${HEALTH_TIMEOUT_MS / 1000} secondes.`,
  },
};

export default function SettingsScreen() {
  const [input, setInput] = useState('');
  const [message, setMessage] = useState<Message | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    // Ne remplace pas ce que l'utilisateur aurait déjà commencé à taper.
    void loadServerAddress().then((saved) => {
      if (saved !== null) setInput((current) => (current === '' ? saved : current));
    });
  }, []);

  // Renvoie l'adresse normalisée, ou null après avoir affiché l'erreur.
  function validate(): string | null {
    const parsed = parseServerAddress(input);
    if (parsed.ok) return parsed.address;
    setMessage({ tone: 'error', text: ADDRESS_ERRORS[parsed.error] });
    return null;
  }

  async function testConnection() {
    const address = validate();
    if (address === null) return;
    setTesting(true);
    setMessage({ tone: 'info', text: 'Test de la connexion…' });
    setMessage(HEALTH_MESSAGES[await checkServerHealth(address)]);
    setTesting(false);
  }

  async function save() {
    const address = validate();
    if (address === null) return;
    try {
      await saveServerAddress(address);
      setInput(address); // montre l'adresse telle qu'elle est enregistrée (sans « / » final…)
      setMessage({ tone: 'success', text: 'Adresse enregistrée.' });
    } catch {
      setMessage({ tone: 'error', text: "L'adresse n'a pas pu être enregistrée." });
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Réglages' }} />
      <Text accessibilityRole="header" style={styles.title}>
        Adresse du serveur
      </Text>
      <Text style={styles.help}>
        Adresse du serveur AREA, port compris. Exemple : {EXAMPLE}
      </Text>

      <TextInput
        accessibilityLabel="Adresse du serveur"
        accessibilityHint={`Exemple : ${EXAMPLE}`}
        value={input}
        onChangeText={setInput}
        onSubmitEditing={save}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        returnKeyType="done"
        style={styles.input}
      />

      {/* Toujours affiché, même vide : TalkBack n'annonce que les changements d'une zone déjà présente. */}
      <Text
        accessibilityLiveRegion="polite"
        style={[styles.message, message && toneStyles[message.tone]]}
      >
        {message?.text ?? ''}
      </Text>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: testing, busy: testing }}
        disabled={testing}
        onPress={testConnection}
        style={({ pressed }) => [styles.button, styles.secondary, pressed && styles.secondaryPressed]}
      >
        <Text style={styles.secondaryText}>Tester la connexion</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={save}
        style={({ pressed }) => [styles.button, styles.primary, pressed && styles.primaryPressed]}
      >
        <Text style={styles.primaryText}>Enregistrer</Text>
      </Pressable>
    </ScrollView>
  );
}

// au moins 4,5:1 pour le texte (WCAG 1.4.3).
const BLUE = '#1D4ED8'; // 6,0:1

const styles = StyleSheet.create({
  screen: { padding: 16 },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 8 },
  help: { fontSize: 16, color: '#374151', marginBottom: 12 },
  // Bordure #6B7280 : 4,3:1, au-dessus des 3:1 demandés pour repérer un champ (WCAG 1.4.11).
  input: {
    minHeight: 48,
    paddingHorizontal: 12,
    fontSize: 16,
    color: '#111827',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#6B7280',
    borderRadius: 8,
  },
  message: { minHeight: 24, fontSize: 16, marginVertical: 12 },
  // 48 dp : taille minimale d'une zone tactile recommandée par Android.
  button: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 24,
    marginBottom: 12,
  },
  primary: { backgroundColor: BLUE },
  primaryPressed: { backgroundColor: '#1E3A8A' },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  secondary: { borderWidth: 2, borderColor: BLUE },
  secondaryPressed: { backgroundColor: '#DBEAFE' },
  secondaryText: { color: BLUE, fontSize: 16, fontWeight: '600' },
});

// Le message dit lui-même s'il s'agit d'une erreur : la couleur ne fait que le renforcer.
const toneStyles = StyleSheet.create({
  info: { color: '#374151' }, // 9,2:1
  success: { color: '#166534' }, // 6,4:1
  error: { color: '#B91C1C' }, // 5,8:1
});
