// Le token de connexion est un secret : flutter_secure_storage le chiffre avec une clé
// du Keystore Android avant de l'écrire sur le téléphone.
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

const storage = FlutterSecureStorage();

Future<void> login(String token) => storage.write(key: 'token', value: token);
Future<void> logout() => storage.delete(key: 'token');
