# Étude technologique : client mobile

| | |
|---|---|
| Livrable | Milestone 1 (Plan), document de sélection technologique « frontend », partie mobile |
| Statut | Choix retenu, appuyé par la PoC du 2026-11-30 |
| Date | 2026-11-30 |
| Auteur(s) | Robin |

> Ce document compare quatre technologies pour l'application Android d'AREA et propose un choix.
> Les affirmations marquées **[POC-n]** sont vérifiées par le code exploratoire de
> [`poc/mobile/`](../poc/mobile/) (résultats en section 8). Tout se rejoue avec `poc/mobile/run.sh`.

---

## 1. Objectif

Choisir la technologie de l'application mobile d'AREA. Le client web et le client mobile n'ont
pas le même rôle, nous avons donc séparé l'étude frontend en deux. Celle-ci couvre l'application
Android.

Sur mobile, on ne construit pas de workflow : le builder est réservé au web. L'application sert à
suivre les workflows, à les activer ou les désactiver, et à gérer son compte et ses services.

---

## 2. Ce que le sujet demande au client mobile

Source : `area-project.pdf`.

| # | Exigence | Page |
|---|---|---|
| E1 | Cible Android ; l'utilisateur configure l'adresse du serveur | 7 |
| E2 | Lister les workflows, les activer ou les désactiver, montrer ce qu'ils ont fait (pas de builder) | 5 |
| E3 | Services, actions et réactions découverts depuis le serveur, sans catalogue codé en dur | 7 |
| E4 | Login local et OIDC ; abonnement aux services par OAuth2. Les services sont comptés sur le client le moins complet | 3, 10 |
| E5 | Niveau AA des WCAG | 7 |
| E6 | Au moins deux langues sur le parcours principal | 7 |
| E7 | APK installable produite par Docker Compose | 7 |
| E8 | Le client suit le contrat OpenAPI du serveur | 6 |

iOS est un bonus (page 7).

---

## 3. Critères

Chaque option est notée de 1 à 5 sur chaque critère. Le poids dit ce qui compte pour le mobile
d'AREA.

| Code | Critère | Poids | Lien avec le sujet |
|---|---|---|---|
| C1 | Couverture des besoins | 3 | E1 à E4 |
| C2 | Accessibilité | 3 | E5 |
| C3 | Sécurité | 5 | Tokens stockés sur le téléphone, connexions OAuth, APK décompilable |
| C4 | Compétences de l'équipe | 3 | MVP dans quatre semaines |
| C5 | Cohérence avec le web | 2 | Le web part sur React : partager les types et les traductions (E6) |
| C6 | Contrat OpenAPI | 1 | E8 |
| C7 | Build de l'APK dans Docker | 2 | E7 |
| C8 | Écosystème et iOS | 1 | Documentation, bonus iOS |

Total des poids : 20, score maximal : 100. La sécurité pèse le plus lourd : un téléphone se perd,
une APK se décompile, et c'est sur le mobile que le token de session reste le plus longtemps.

---

## 4. Options étudiées

| Option | Principe | Points notables |
|---|---|---|
| **React Native + Expo** | App native en TypeScript et React | expo-secure-store (Keystore), expo-auth-session (navigateur système + PKCE), i18next comme le web |
| **Flutter** | App native en Dart, moteur de rendu propre | flutter_secure_storage, flutter_appauth, accessibilité par les widgets `Semantics` |
| **Kotlin + Jetpack Compose** | 100 % natif Android | Accès direct au Keystore et à l'accessibilité Android, AppAuth-Android ; Android seulement |
| **Capacitor** | Le site web dans une WebView | Réutilise le code du web ; le stockage de base (@capacitor/preferences) ne chiffre rien |

Écartées d'emblée :

- PWA ou TWA : pas de stockage chiffré par le Keystore, retour des connexions OAuth fragile ;
- .NET MAUI : personne ne pratique C#, rien de partagé avec le web.

---

## 5. Comparaison

| Critère | Poids | React Native | Flutter | Kotlin | Capacitor |
|---|---|---|---|---|---|
| C1 Couverture des besoins | 3 | 5 → 15 | 5 → 15 | 5 → 15 | 3 → 9 |
| C2 Accessibilité | 3 | 4 → 12 | 4 → 12 | 5 → 15 | 4 → 12 |
| C3 Sécurité | 5 | 4 → 20 | 4 → 20 | 5 → 25 | 3 → 15 |
| C4 Compétences | 3 | 4 → 12 | 2 → 6 | 2 → 6 | 4 → 12 |
| C5 Cohérence avec le web | 2 | 5 → 10 | 1 → 2 | 1 → 2 | 5 → 10 |
| C6 Contrat OpenAPI | 1 | 5 → 5 | 4 → 4 | 4 → 4 | 5 → 5 |
| C7 Build de l'APK | 2 | 3 → 6 | 4 → 8 | 5 → 10 | 4 → 8 |
| C8 Écosystème et iOS | 1 | 5 → 5 | 5 → 5 | 2 → 2 | 5 → 5 |
| **Total (/100)** | | **85** | **72** | **79** | **76** |

Justification des notes :

- **C1** : les trois approches natives ont tout ce qu'il faut (stockage chiffré, navigateur
  système, retour dans l'app). Capacitor réutilise le site, mais il faut cacher le builder et
  ajouter des plugins pour le navigateur et le retour dans l'app. Pour React Native, c'est vérifié
  : adresse du serveur configurable, catalogue lu depuis le serveur, liste et interrupteur. **[POC-1]**
- **C2** : Kotlin utilise directement l'accessibilité Android. React Native expose les mêmes
  propriétés (nom, rôle, état) : dans la PoC, champs, boutons et interrupteurs ont un nom lu par
  TalkBack, et les boutons font au moins 48 dp. **[POC-2]**
- **C3** : détail en section 6. Kotlin a la main sur tout, sans couche intermédiaire. Capacitor
  perd un point : un script injecté dans la WebView peut atteindre les fonctions natives, et son
  stockage de base ne chiffre rien.
- **C4** : je connais React mais je débute en développement mobile. React Native reprend ce que je
  sais déjà (composants, hooks, état) ; il reste à apprendre ce qui est propre au mobile
  (stockage sécurisé, permissions, build Android), d'où 4 et pas 5. Capacitor a la même note : le
  code web est réutilisé, mais il faut apprendre ses plugins et la couche Android. Flutter et
  Kotlin cumulent un nouveau langage et le mobile, d'où 2.
- **C5** : React Native partage avec le web la façon de coder, les types générés et les fichiers
  de traduction i18next. Capacitor réutilise carrément le site. Flutter et Kotlin ne partagent rien.
- **C6** : React Native et Capacitor peuvent reprendre le client TypeScript généré pour le web ;
  Flutter et Kotlin ont besoin d'un client séparé (openapi-generator).
- **C7** : Kotlin est un projet Gradle standard. Expo génère d'abord le projet Android
  (`expo prebuild`), puis Gradle le compile : il faut Node en plus du JDK et du SDK Android, soit
  une image de 5,8 Go. Le build fonctionne dans Docker sans intervention. **[POC-4]**
- **C8** : React Native, Flutter et Capacitor donnent aussi iOS avec le même code. Kotlin non.

**Kotlin** arrive deuxième : c'est le plus solide techniquement, mais il ne partage rien avec le web
et personne ne le connaît. **Capacitor** perd sur les besoins et la sécurité. **Flutter** vaut
React Native techniquement, mais demande d'apprendre Dart pour une seule personne.

---

## 6. Sécurité

| Risque | Ce qu'on fait | Vérifié |
|---|---|---|
| Téléphone perdu ou volé | Token dans expo-secure-store, chiffré par une clé du Keystore Android ; adresse du serveur (non sensible) dans AsyncStorage ; mot de passe jamais stocké | **[POC-3]** |
| Session qui traîne | Token effacé à la déconnexion et quand le serveur répond 401 | **[POC-3]** |
| Écoute du réseau | HTTPS obligatoire en release, HTTP seulement en développement (adresse locale) | **[POC-3]** |
| Vol du mot de passe d'un service | Connexions OAuth / OIDC par le navigateur système, jamais une WebView (RFC 8252) ; Google refuse d'ailleurs les WebView | Non testé (pas de back-end) |
| Code d'autorisation intercepté au retour dans l'app | PKCE : le code seul ne suffit pas pour obtenir un token | Non testé |
| APK décompilée | Aucun secret dans l'app (pas de client secret, pas de clé d'API) ; attention, toute variable `EXPO_PUBLIC_*` est copiée en clair dans l'APK | Revue de code |
| Permissions inutiles | Le modèle Expo demande par défaut l'affichage par-dessus les autres apps, le stockage externe et la vibration, et expo-secure-store la biométrie : retirés par `blockedPermissions` dans `app.json` | **[POC-4]** |

---

## 7. Décision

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

## 8. Preuves pratiques (POC)

Code et mode d'emploi : [`poc/mobile/`](../poc/mobile/README.md). Rapports :
[`poc/mobile/results/`](../poc/mobile/results/).

```sh
cd poc/mobile
./run.sh        # POC-1 à POC-3 (tests Jest, quelques secondes)
./run.sh 4      # POC-4 : APK construite dans Docker (long la première fois)
```

La PoC est une petite app Expo à deux écrans (connexion, puis services et workflows), en français
et en anglais. Les POC 1 à 3 sont des tests Jest qui pilotent l'app comme un utilisateur ; le
serveur AREA y est simulé en remplaçant `fetch`, et les modules natifs (SecureStore, AsyncStorage)
par des versions en mémoire. Un faux serveur Node permet aussi d'essayer l'app sur un téléphone.

| Id | Ce qu'on voulait savoir | Résultat | Verdict |
|---|---|---|---|
| POC-1 | L'app couvre E1 à E3 | Adresse configurable, erreur claire si elle est fausse. Un service ajouté côté serveur apparaît sans toucher à l'app. Liste avec dernière exécution, interrupteur qui modifie le workflow sur le serveur. | Confirmé |
| POC-2 | React Native suffit pour l'accessibilité et les deux langues (E5, E6) | Champs, boutons et interrupteurs ont un nom lu par TalkBack, boutons d'au moins 48 dp. Mêmes textes en fr et en en ; bascule de langue sans redémarrer. | Confirmé pour ce qui s'automatise |
| POC-3 | Le token ne traîne pas hors du stockage chiffré | Token dans SecureStore seulement, mot de passe nulle part, token effacé à la déconnexion et sur 401, HTTP refusé en release. | Confirmé |
| POC-4 | Docker Compose produit une APK installable (E7) | `./run.sh 4` construit une APK de 21 Mo sans intervention : environ 5 min la première fois (image Docker de 5,8 Go, puis Gradle), un peu plus de 2 min ensuite. L'APK ne demande que la permission `INTERNET` (plus une permission interne ajoutée par AndroidX). **À corriger** : le modèle Expo et expo-secure-store demandaient 6 permissions inutiles, retirées dans `app.json`. | Confirmé après correction |

Limites :

- le faux serveur n'est pas le futur back-end : la PoC utilise un client écrit à la main, à
  remplacer par le client généré depuis l'OpenAPI ;
- la connexion OAuth / OIDC n'est pas testée : il faut un vrai fournisseur et le back-end ;
- l'audit automatique ne remplace pas un passage avec TalkBack sur un vrai téléphone, prévu pour
  le MVP ;
- Flutter et Kotlin n'ont pas été prototypés : leurs notes viennent de la documentation.

---

## 9. Questions ouvertes

- **Mode d'authentification** : token Bearer ou cookie, à décider avec l'étude backend. Sur mobile,
  un token Bearer dans expo-secure-store est le plus simple, c'est ce que fait la PoC.
- **Retour dans l'app après une connexion OAuth** : un schéma `area://` suffit pour le MVP ; des
  liens `https://` vérifiés (Android App Links) seraient plus sûrs mais demandent un domaine.

---

## 10. Références

- Sujet AREA : `area-project.pdf`
- React Native, accessibilité : <https://reactnative.dev/docs/accessibility>
- Expo SecureStore : <https://docs.expo.dev/versions/latest/sdk/securestore/>
- Expo AuthSession : <https://docs.expo.dev/versions/latest/sdk/auth-session/>
- Expo, variables d'environnement : <https://docs.expo.dev/guides/environment-variables/>
- Capacitor, sécurité : <https://capacitorjs.com/docs/guides/security>
- RFC 8252, OAuth 2.0 for Native Apps : <https://datatracker.ietf.org/doc/html/rfc8252>
- WCAG 2.2 : <https://www.w3.org/TR/WCAG22/>
