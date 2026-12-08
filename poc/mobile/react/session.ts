// Le token de connexion est un secret : expo-secure-store le chiffre avec une clé
// du Keystore Android avant de l'écrire sur le téléphone.
import * as SecureStore from 'expo-secure-store';

export const login = (token: string) => SecureStore.setItemAsync('token', token);
export const logout = () => SecureStore.deleteItemAsync('token');
