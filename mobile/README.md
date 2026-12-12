# Client mobile AREA

React Native avec Expo (SDK 58), en TypeScript. Le choix est expliqué dans `docs/etude-mobile.md`.

Prérequis : Node.js 22.22 ou plus récent.

```sh
npm install
npm run typecheck   # vérifie les types
```

## Voir l'application

### Dans le navigateur

Le plus rapide, sans téléphone :

```sh
npm run web         # http://localhost:8081
```

C'est le rendu web de React Native : pratique pour les écrans et la navigation, mais pas
identique à Android (composants natifs, police, TalkBack).

### Sur un téléphone, avec Expo Go

Installer l'application Expo Go depuis le Play Store, puis :

```sh
npm start                # scanner le QR code avec Expo Go
npx expo start --tunnel  # sous WSL2 : le téléphone ne voit pas le PC sans tunnel
```

Le code se recharge à chaque sauvegarde. La première fois, `--tunnel` propose d'installer
`@expo/ngrok` : accepter.

`npm run android` ouvre directement l'app sur un émulateur ou un téléphone branché en USB (il faut
alors `adb`).

## Construire l'APK

Le projet Android (`android/`) n'est pas versionné : Expo le génère à partir de `app.json`.
Il faut le JDK 17 et le SDK Android, ou l'image Docker de la PoC
(`poc/mobile/react/Dockerfile`) qui les contient.

```sh
npx expo prebuild --platform android
cd android && ./gradlew assembleRelease
# APK : android/app/build/outputs/apk/release/app-release.apk
```

L'APK de release contient le code JS et fonctionne sans Metro. Elle est signée avec la clé de
debug : installable sur un téléphone, pas publiable sur le Play Store.

## Ajouter une dépendance

Toujours avec `npx expo install`, jamais `npm install <paquet>` : Expo choisit les versions
compatibles avec le SDK.

```sh
npx expo install <paquet>
npx expo install --fix   # réaligne les versions en cas d'erreur ERESOLVE
npx expo-doctor          # vérifie la configuration du projet
```

Si une dépendance indirecte pose problème (exemple : `react-dom` doit avoir la même version que
`react`), l'ajouter explicitement avec `npx expo install`.

## Organisation

- `src/app/` : les écrans (Expo Router : un fichier = un écran, `_layout.tsx` = la navigation,
  `+not-found.tsx` = page introuvable).
- `app.json` : configuration de l'app. Les permissions Android ajoutées par défaut par Expo y sont
  retirées (`blockedPermissions`), voir la section 5 de l'étude mobile.
