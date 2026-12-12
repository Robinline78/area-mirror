# Étude technologique : client mobile

| | |
|---|---|
| Livrable | Milestone 1 (Plan), document de sélection technologique « frontend », partie mobile |
| Statut | Choix retenu, appuyé par les PoC du 2026-12-08 |
| Date | 2026-12-08 |
| Auteur(s) | Robin |

---

## 1. Objectif

Choisir la technologie de l'application mobile d'AREA. Le client web et le client mobile n'ont
pas le même rôle, nous avons donc séparé l'étude frontend en deux. Celle-ci couvre l'application
Android.

Sur mobile, on ne construit pas de workflow : le builder est réservé au web. L'application sert à
suivre les workflows, à les activer ou les désactiver, et à gérer son compte et ses services.

---

## 2. Critères

Chaque option est notée de 1 à 5 sur chaque critère. Le poids dit ce qui compte pour le mobile
d'AREA.

| Code | Critère | Poids |
|---|---|---|
| C1 | Accessibilité | 3 |
| C2 | Sécurité | 5 |
| C3 | Compétences de l'équipe | 3 |
| C4 | Cohérence avec le web | 2 |
| C5 | Build de l'APK dans Docker | 2 |
| C6 | Écosystème | 1 |

Total des poids : 20, score maximal : 100.

---

## 3. Options étudiées

| Option | Principe | Points notables |
|---|---|---|
| **React Native + Expo** | App native en TypeScript et React | Une seul code base, expo-secure-store (Keystore), expo-auth-session (navigateur système + PKCE), i18next pour les langues |
| **Flutter** | App native en Dart, moteur de rendu propre | Une seul code base, flutter_secure_storage, flutter_appauth, accessibilité par les widgets `Semantics` |
| **Kotlin** | 100 % natif Android | Accès direct au Keystore et à l'accessibilité Android, AppAuth-Android ; Android seulement |

---

## 4. Comparaison

| Critère | Poids | React Native | Flutter | Kotlin |
|---|---|---|---|---|
| C1 Accessibilité | 3 | 4 → 12 | 5 → 15 | 5 → 15 |
| C2 Sécurité | 5 | 4 → 20 | 4 → 20 | 4 → 20 |
| C3 Compétences | 3 | 4 → 12 | 2 → 6 | 2 → 6 |
| C4 Cohérence avec le web | 2 | 5 → 10 | 1 → 2 | 1 → 2 |
| C5 Build de l'APK | 2 | 3 → 6 | 3 → 6 | 5 → 10 |
| C6 Écosystème | 1 | 5 → 5 | 5 → 5 | 3 → 3 |
| **Total (/100)** | | **65** | **54** | **56** |

Justification des notes (les mesures viennent de la section 7) :

- **C1** : dans les trois, l'interrupteur a un nom lu par TalkBack. **[POC-1]** Flutter et Kotlin
  mesurent la vraie taille des éléments dans les tests (le test Kotlin a trouvé une ligne de
  35 dp) ; React Native ne peut vérifier que le style demandé. **[POC-2]**
- **C2** : les trois rangent le token dans un stockage chiffré par le Keystore. **[POC-3]** Chacune
  a un défaut : Expo ajoute 6 permissions inutiles qu'il faut bloquer à la main, Flutter passe par
  une bibliothèque communautaire, et la bibliothèque officielle de Kotlin est dépréciée. **[POC-4]**
- **C3** : je connais React, pas Dart ni Kotlin. La PoC Kotlin est aussi la plus longue à écrire
  (deux fois plus de code que les autres) et la plus difficile à faire compiler.
- **C4** : React Native partage avec le web le langage, les types et les traductions ; Flutter et
  Kotlin ne partagent rien.
- **C5** : Kotlin construit l'APK le plus vite avec l'image la plus légère. React Native est le plus
  lent, Flutter a l'image la plus lourde. **[POC-4]**
- **C6** : React Native et Flutter sont très utilisés et donnent aussi iOS. Kotlin ne fait
  qu'Android, et ses outils de test suivent mal les nouvelles versions d'Android.

---

## 5. Sécurité

Mesures prévues pour l'app React Native retenue.

| Risque | Ce qu'on fait | Vérifié |
|---|---|---|
| Téléphone perdu ou volé | Token dans expo-secure-store, chiffré par une clé du Keystore Android ; adresse du serveur (non sensible) dans AsyncStorage ; mot de passe jamais stocké | **[POC-3]** pour le token |
| Session qui traîne | Token effacé à la déconnexion, et quand le serveur répond 401 | **[POC-3]** pour la déconnexion ; 401 non testé (pas de back-end) |
| Écoute du réseau | HTTPS obligatoire en release, HTTP seulement en développement (adresse locale) | Non testé (pas de back-end) |
| Vol du mot de passe d'un service | Connexions OAuth / OIDC par le navigateur système, jamais une WebView (RFC 8252) ; Google refuse d'ailleurs les WebView | Non testé (pas de back-end) |
| Code d'autorisation intercepté au retour dans l'app | PKCE : le code seul ne suffit pas pour obtenir un token | Non testé |
| APK décompilée | Aucun secret dans l'app (pas de client secret, pas de clé d'API) ; attention, toute variable `EXPO_PUBLIC_*` est copiée en clair dans l'APK | Revue de code |
| Permissions inutiles | Expo ajoute par défaut 6 permissions (affichage par-dessus les autres apps, stockage externe, vibration, biométrie) : retirées par `blockedPermissions` dans `app.json`, l'APK ne demande plus que `INTERNET` | **[POC-4]** |

> **Révisé le 2026-12-12** par l'[ADR-0003](ADR/ADR-0003-http-reseau-local.md) : HTTP est aussi
> autorisé dans l'APK de release, mais seulement vers une adresse du réseau local.

---

## 6. Décision

**React Native avec Expo**, en TypeScript.

- On reste dans l'écosystème React du web : mêmes types générés, mêmes traductions.
- Expo fournit d'origine le stockage chiffré et la connexion par le navigateur système avec PKCE.
- C'est une vraie app native, dont les éléments sont lus par TalkBack.
- iOS reste possible en bonus avec le même code.

Compromis acceptés : un build plus lourd qu'en Kotlin (Node + JDK + SDK Android), beaucoup de
dépendances npm, et un projet Android généré par Expo dont il faut vérifier les valeurs par défaut
(les permissions en sont l'exemple).

Nous reviendrons sur ce choix si TalkBack révèle sur téléphone des problèmes que React Native ne
permet pas de corriger.

---

## 7. Preuves pratiques (POC)

Code et mode d'emploi : [`poc/mobile/`](../poc/mobile/README.md). Rapports :
[`poc/mobile/results/`](../poc/mobile/results/).

```sh
cd poc/mobile
./run.sh            # les trois PoC : tests, puis construction de l'APK dans Docker
./run.sh kotlin     # une seule : react, flutter ou kotlin
```

La même mini-app est écrite dans les trois technologies : un écran avec un workflow, son
interrupteur et un bouton « Se déconnecter ». Les mêmes trois tests tournent sur le PC, sans
téléphone.

| Id | Ce qu'on vérifie | React Native | Flutter | Kotlin |
|---|---|---|---|---|
| POC-1 | L'interrupteur a un nom lu par TalkBack et change d'état | Oui | Oui | Oui |
| POC-2 | Les zones tactiles font au moins 48 dp | Seulement le style demandé : Jest ne calcule pas la mise en page | Oui, sur la vraie taille, avec les règles d'accessibilité fournies par Flutter | Oui, sur la vraie taille. Le test a trouvé une ligne de 35 dp, corrigée |
| POC-3 | Le token est rangé dans le stockage chiffré, puis effacé à la déconnexion | Oui | Oui | Oui, mais le compilateur signale que la bibliothèque (EncryptedSharedPreferences) est dépréciée |
| POC-4 | Docker construit une APK installable | 116 s, APK de 19,7 Mo, image de 6,1 Go | 58 s, APK de 14,9 Mo, image de 10,1 Go | 10 s, APK de 9,4 Mo, image de 2,2 Go |

Pour POC-4, les temps sont mesurés avec le cache Gradle déjà rempli. Les trois APK ne demandent que
la permission `INTERNET`, mais pour React Native il faut d'abord retirer dans `app.json` les
6 permissions ajoutées par défaut par Expo (stockage, superposition, vibration, biométrie).

Ce qu'il a fallu écrire (lignes hors commentaires) :

| | React Native | Flutter | Kotlin |
|---|---|---|---|
| Code de l'app | 32 | 34 | 71 |
| Tests | 31 | 29 | 47 |
| Configuration | 53 (3 fichiers) | 13 (1 fichier) | 76 (5 fichiers) |

Limites :

- sur un PC, le Keystore n'existe pas : le stockage chiffré est remplacé par un stockage en mémoire.
  Les tests vérifient où l'app range le token, pas que le téléphone le chiffre ;
- les tests automatiques ne remplacent pas un essai avec TalkBack sur un vrai téléphone ;
- pas de serveur ni de connexion OAuth : ces points ne dépendent pas de la technologie.


---

## 8. Questions ouvertes

- **Mode d'authentification** : décidé dans
  [`ADR-0003`](ADR/ADR-0003-authentication-sessions.md). Le mobile utilise un
  jeton de session opaque Bearer dans SecureStore ; le cookie `HttpOnly` est
  réservé au client web. La PoC React utilise déjà SecureStore.
- **Retour dans l'app après une connexion OAuth** : un schéma `area://` suffit pour le MVP ; des
  liens `https://` vérifiés (Android App Links) seraient plus sûrs mais demandent un domaine.

---

## 9. Références

- Sujet AREA : `area-project.pdf`
- Comparaison : <https://www.imaginarycloud.com/fr/blog/techstack-mobile-app>
- Choix d'expo : <https://expo.dev/blog/why-expo-is-a-great-fit-for-new-and-existing-react-native-apps>
- Expo SecureStore : <https://docs.expo.dev/versions/latest/sdk/securestore/>
- Expo AuthSession : <https://docs.expo.dev/versions/latest/sdk/auth-session/>
- Expo, variables d'environnement : <https://docs.expo.dev/guides/environment-variables/>
- Flutter : <https://verygood.ventures/blog/10-reasons-why-to-choose-flutter-for-your-mobile-app/>
- Web Content Accessibility Guidelines 2.2 : <https://www.w3.org/TR/WCAG22/>
