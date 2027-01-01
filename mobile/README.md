# Client mobile AREA

React Native avec Expo (SDK 58), en TypeScript. Le choix est expliqué dans `docs/etude-mobile.md`.

Prérequis : Node.js 22.22 ou plus récent.

```sh
npm install
npm run typecheck   # vérifie les types
npm run lint        # oxlint
npm test            # tests Jest
npm run build       # types + bundle Android : ce que lance la CI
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

## Régler l'adresse du serveur

Depuis l'écran de connexion (ou l'accueil une fois connecté) : « Régler l'adresse du serveur ». « Tester la connexion » appelle `GET /health`,
« Enregistrer » garde l'adresse sur le téléphone (AsyncStorage : ce n'est pas un secret).

| L'app tourne… | Adresse à saisir |
|---|---|
| sur l'émulateur Android | `http://10.0.2.2:3000` (10.0.2.2 désigne le PC qui lance l'émulateur) |
| sur un téléphone (Expo Go ou APK) | `http://<IP du PC>:3000`, téléphone et PC sur le même réseau |
| avec un serveur en ligne | `https://…` |

`http://` n'est accepté que vers une adresse du réseau local (`192.168.x.x`, `10.x.x.x`, `172.16`
à `172.31.x.x`, `localhost`) ; toute autre adresse doit être en `https://`. Pourquoi, et ce que ça
coûte : [ADR-0004](../docs/ADR/ADR-0004-http-reseau-local.md).

Si le téléphone ne joint pas le PC alors que l'adresse est bonne, le Wi-Fi isole peut-être les
appareils entre eux (fréquent sur les Wi-Fi d'école) : connecter le PC au partage de connexion du
téléphone.

Dans le navigateur (`npm run web`), le test et la connexion échouent tant que le serveur
n'autorise pas les requêtes venant d'une autre origine (CORS).

## Se connecter

Sans session, l'app ouvre l'écran de connexion. Le parcours :

1. « Créer un compte » : email et mot de passe (12 caractères minimum), `POST /auth/register`.
2. Confirmer l'adresse avec le lien reçu par email. En développement, sans email configuré, le
   serveur renvoie ce lien et l'app l'affiche : l'ouvrir sur le PC (il mène au client web).
3. « Se connecter » : `POST /auth/login` renvoie un token de session, rangé dans
   `expo-secure-store` (chiffré par le Keystore Android). L'app reste connectée après un
   redémarrage.
4. À chaque ouverture de l'accueil, `GET /auth/me` vérifie que le token est encore valable et
   affiche l'email du compte. Si le serveur répond 401 (token expiré après 7 jours, ou annulé),
   l'app efface le token et revient à la connexion. Si le serveur ne répond pas, l'app reste
   connectée.
5. « Se déconnecter » : `POST /auth/logout` annule la session sur le serveur, puis l'app efface
   le token du téléphone. Si le serveur ne répond pas, le token est effacé quand même.

### Avec Google

« Continuer avec Google » ouvre la page de Google dans le navigateur du téléphone, puis revient
dans l'app par `area://login`. Le serveur y met un code à usage unique, jamais la session.

Une autre app pourrait déclarer le même lien et recevoir ce code. Il ne lui servirait à rien :
l'app garde une valeur secrète, n'en envoie que l'empreinte au départ
(`POST /auth/oidc/google/authorize`), et le serveur exige cette valeur pour échanger le code
(`POST /auth/oidc/exchange`). C'est le principe de PKCE.

Si un compte avec mot de passe existe déjà pour cet email, l'app demande de se connecter avec ce
mot de passe. Google se lie ensuite à ce compte depuis le client web (« Lier Google »).

Pour essayer avec un serveur local, suivre les mêmes étapes que pour les services
([ci-dessous](#essayer-sur-un-téléphone-avec-un-serveur-local)).

## Workflows

L'accueil liste les workflows du compte (`GET /workflows`). Le mobile ne les construit pas : on
les crée depuis le client web. Tirer la liste vers le bas la recharge.

Chaque workflow a un interrupteur : `PATCH /workflows/:id/enabled` l'active ou le désactive. Un
workflow désactivé n'est plus exécuté par le serveur.

« Voir l'historique » ouvre les 20 dernières exécutions du workflow (`GET /workflows/:id/runs`) :
date, état, durée et erreur. Toucher une exécution affiche le résultat de chaque nœud
(`GET /workflows/:id/runs/:runId`). Le serveur supprime le détail des nœuds après quelques jours
([ADR-0007](../docs/ADR/ADR-0007-historique-executions.md)) : l'app l'indique et garde le résultat
général.

## Services

« Mes services » liste les services du catalogue (`GET /about.json`) et l'état de ceux qui
demandent un compte (`GET /services/:id/subscription`).

« Connecter » demande au serveur l'adresse d'autorisation
(`POST /services/:id/oauth/authorize`) et l'ouvre dans le navigateur du téléphone, avec
`expo-web-browser` : Google refuse les pages de connexion affichées dans une app. L'app envoie
aussi l'adresse où revenir, `area://services`. Elle ne lit pas le résultat dans cette adresse,
qu'une autre app pourrait imiter : elle redemande l'état au serveur. Les jetons du service
restent sur le serveur, l'app ne les reçoit jamais.

### Essayer sur un téléphone, avec un serveur local

Après l'autorisation, Google renvoie le téléphone vers `http://localhost:3000`. Sur le téléphone,
`localhost` désigne le téléphone lui-même : il faut relier son port 3000 à celui du PC.

1. Activer le débogage USB sur le téléphone et le brancher.
2. Sur le PC (sous Windows si le serveur tourne dans WSL2), avec les
   [platform-tools](https://developer.android.com/tools/releases/platform-tools) :

   ```sh
   adb reverse tcp:3000 tcp:3000
   ```

3. Dans l'app, régler l'adresse du serveur sur `http://localhost:3000`.

À refaire après chaque débranchement. Avec un serveur en ligne en `https://`, rien de tout cela
n'est nécessaire : seules les adresses de retour (`DRIVE_OAUTH_REDIRECT_URI`…) changent.

## Construire l'APK

Avec Docker, depuis la racine du dépôt (rien d'autre à installer) :

```sh
docker compose up --build mobile   # APK : apk/area.apk
```

Le `Dockerfile` contient Node, le JDK 17 et le SDK Android ; `build-apk.sh` génère le projet
Android à partir de `app.json` (`expo prebuild`) puis lance Gradle. Le projet `android/` n'est pas
versionné.

Sans Docker, il faut le JDK 17 et le SDK Android sur sa machine :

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

Exception : les outils qui ne tournent que sur le PC, jamais dans l'app (comme
`@hey-api/openapi-ts`), s'installent avec `npm install -D`.

## Client API

Les appels au serveur passent par un client généré depuis le contrat OpenAPI du serveur, avec le
même outil et la même configuration que le web. Il est rangé dans `src/api/generated/`, ne pas
modifier ces fichiers à la main : ils sont écrasés à chaque génération.

Quand le serveur ajoute ou change une route :

```sh
docker compose up -d --build server
npm run api   # lit http://localhost:3000/openapi.json
```

Pour lire le contrat ailleurs : `OPENAPI_URL=http://<adresse>/openapi.json npm run api`.
Le dossier `generated/` est versionné : le build de l'APK n'a pas besoin du serveur.

## Organisation

- `src/app/` : les écrans (Expo Router : un fichier = un écran, `_layout.tsx` = la navigation,
  `+not-found.tsx` = page introuvable, `+native-intent.ts` = liens `area://` reçus par l'app).
- `src/api/` : l'accès au serveur. `address.ts` (validation de l'adresse) et `health.ts`
  (appel à `/health`) n'importent pas React Native, ils se testent sans téléphone ;
  `auth.ts` (inscription et connexion), `google.ts` (connexion avec Google), `workflows.ts` (liste
  et interrupteur), `runs.ts` (historique des exécutions) et `services.ts` (services et
  connexions) non plus ;
  ces fichiers appellent le client généré (`generated/`, voir « Client API »), avec les outils
  communs de `request.ts` (en-tête de session, délai maximum) ; `storage.ts` range l'adresse du
  serveur, `session.ts` le token de session.
- `src/pkce.ts` : la valeur secrète et l'empreinte de la connexion avec Google.
- `src/useServerData.ts` : charge les données d'un écran et gère la session expirée.
- `src/runs/` : ce que partagent les deux écrans de l'historique (dates et durées, affichage d'un
  résultat).
- `src/styles.ts` : styles communs aux formulaires.
- `app.json` : configuration de l'app. Les permissions Android ajoutées par défaut par Expo y sont
  retirées (`blockedPermissions`), voir la section 5 de l'étude mobile.
