// Ce que l'app garde sur le téléphone, et où.
//
// - Le token de session est un secret : il va dans expo-secure-store, chiffré par une clé
//   du Keystore Android. Il n'est jamais écrit dans AsyncStorage (fichier en clair).
// - L'adresse du serveur et la langue ne sont pas sensibles : AsyncStorage suffit.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

export const KEYS = {
  token: 'area.session.token',
  serverUrl: 'area.serverUrl',
  language: 'area.language',
} as const;

export const session = {
  get: () => SecureStore.getItemAsync(KEYS.token),
  set: (token: string) => SecureStore.setItemAsync(KEYS.token, token),
  clear: () => SecureStore.deleteItemAsync(KEYS.token),
};

export const prefs = {
  getServerUrl: () => AsyncStorage.getItem(KEYS.serverUrl),
  setServerUrl: (url: string) => AsyncStorage.setItem(KEYS.serverUrl, url),
  getLanguage: () => AsyncStorage.getItem(KEYS.language),
  setLanguage: (lng: string) => AsyncStorage.setItem(KEYS.language, lng),
};
