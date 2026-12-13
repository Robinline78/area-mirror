// Le token de session est un secret : il est rangé dans expo-secure-store, chiffré par une clé
// du Keystore Android. Il reste après un redémarrage de l'app, jusqu'à la déconnexion.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const TOKEN_KEY = 'sessionToken';

// expo-secure-store n'existe pas dans le navigateur. Pour que l'aperçu `npm run web` marche quand
// même, on y range le token sans chiffrement : c'est un outil de développement, pas le client web.
const isWeb = Platform.OS === 'web';

export const loadToken = () =>
  isWeb ? AsyncStorage.getItem(TOKEN_KEY) : SecureStore.getItemAsync(TOKEN_KEY);

export const saveToken = (token: string) =>
  isWeb ? AsyncStorage.setItem(TOKEN_KEY, token) : SecureStore.setItemAsync(TOKEN_KEY, token);

export const deleteToken = () =>
  isWeb ? AsyncStorage.removeItem(TOKEN_KEY) : SecureStore.deleteItemAsync(TOKEN_KEY);
