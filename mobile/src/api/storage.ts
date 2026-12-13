// L'adresse du serveur n'est pas un secret : AsyncStorage suffit, sans chiffrement. Le token, lui, ira dans expo-secure-store.
import AsyncStorage from '@react-native-async-storage/async-storage';

const SERVER_ADDRESS_KEY = 'serverAddress';

export const loadServerAddress = () => AsyncStorage.getItem(SERVER_ADDRESS_KEY);

export const saveServerAddress = (address: string) =>
  AsyncStorage.setItem(SERVER_ADDRESS_KEY, address);
