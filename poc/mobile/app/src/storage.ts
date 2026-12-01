// Ce que l'app garde sur le téléphone.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

// Le token est un secret : SecureStore le chiffre avec une clé du Keystore Android.
export const saveToken = (token: string) => SecureStore.setItemAsync('token', token);
export const loadToken = () => SecureStore.getItemAsync('token');
export const deleteToken = () => SecureStore.deleteItemAsync('token');

// L'adresse du serveur n'est pas un secret : AsyncStorage (non chiffré) suffit.
export const saveServerUrl = (url: string) => AsyncStorage.setItem('serverUrl', url);
export const loadServerUrl = () => AsyncStorage.getItem('serverUrl');
