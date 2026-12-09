package com.area.poc

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

// Range le token de connexion. Le stockage est passé en paramètre pour pouvoir
// le remplacer dans les tests.
class Session(private val storage: SharedPreferences) {
    fun login(token: String) = storage.edit().putString("token", token).apply()
    fun logout() = storage.edit().remove("token").apply()
}

// Le token est un secret : EncryptedSharedPreferences le chiffre avec une clé
// du Keystore Android avant de l'écrire sur le téléphone.
fun encryptedStorage(context: Context): SharedPreferences = EncryptedSharedPreferences.create(
    context,
    "secrets",
    MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build(),
    EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
    EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
)
