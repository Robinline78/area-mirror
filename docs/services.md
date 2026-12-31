# Ajouter un service au catalogue AREA

Chaque service déclare ses Actions (événements détectés par un hook) et ses
REActions (opérations exécutées par AREA) dans un `ServiceDefinition`. Les types
sont globaux et préfixés par l'identifiant du service, par exemple
`echo.message_received`.

Une action et une réaction déclarent leur nom, leurs paramètres typés et les
clés qu'elles publient. Les actions ajoutent une fonction `poll` qui détecte les
nouvelles occurrences. Les réactions ajoutent une fonction `run` qui reçoit
des paramètres déjà validés et renvoie un objet dont les clés doivent être
déclarées dans `outputs`.

## Ajouter un connecteur

1. Créer une définition dans `server/src/services/examples/` (voir
   [`echo.service.ts`](../server/src/services/examples/echo.service.ts)).
2. Déclarer `auth` : `'oauth2'` si le service agit avec le compte de
   l'utilisateur, `'none'` sinon. Déclarer ses actions et réactions, les paramètres requis et facultatifs,
   leurs types (`string`, `number`, `boolean`, `object`) et les sorties
   accessibles aux nœuds suivants.
3. Implémenter `run(params, context)` pour chaque réaction. Cette fonction doit
   gérer l'appel au service externe et renvoyer uniquement les sorties
   annoncées. `context.signal` est annulé au bout du timeout du moteur (30 s) :
   le passer à `fetch` ou axios. Pour un service `oauth2`, `context.accessToken`
   contient le token de l'utilisateur ; s'il n'a pas de compte connecté, le
   moteur fait échouer l'étape sans appeler `run`.
4. Implémenter `poll(params, context)` pour chaque action. Elle renvoie
   `{ events, cursor }` :
   - chaque événement a un `id` **stable** : la même occurrence doit toujours
     donner le même id (id du mail, de l'issue, créneau horaire…). Le hook
     s'appuie sur la contrainte `UNIQUE(hookId, externalEventId)` pour ne jamais
     la traiter deux fois ;
   - `payload` ne contient que des clés déclarées dans `outputs` ;
   - `cursor` est stocké par le hook et rendu au poll suivant
     (`context.cursor`) ; il est absent au premier poll, qui ne déclenche rien ;
   - `context.now` donne l'heure courante : l'utiliser plutôt que `new Date()`
     rend le poll testable.

   Voir [`timer.service.ts`](../server/src/services/timer/timer.service.ts).
5. Déclarer, si besoin, `recordedOutputs` : les sorties gardées telles quelles
   dans l'historique des exécutions. Par défaut, l'historique ne garde que la
   **forme** de chaque sortie (`string(42)`, `number`, `absent`…), jamais son
   contenu. N'y mettre que des valeurs sans donnée personnelle : identifiants,
   dates, statuts. Jamais un sujet de mail, un contenu ou une adresse
   ([ADR-0007](ADR/ADR-0007-historique-executions.md)).
   Pour un paramètre secret, ajouter `sensitive: true` : sa valeur sera masquée
   dans l'historique des exécutions.
6. Ajouter la définition à la liste passée au `ServiceCatalog` dans
   [`services.module.ts`](../server/src/services/services.module.ts).
7. Ajouter des tests de validation, d'exécution et de clés publiées.

Le catalogue stocke les types dans une `Map`, sait distinguer les triggers
(`actions`) des réactions et fournit `outputsOf(type)`,
`kindOf(type)`, `parametersOf(type)`, `serviceOf(type)`,
`validateParams(type, params)`, `runReaction(type, params, context)` et
`pollAction(type, params, context)`. Le moteur peut
consommer cette interface sans importer ni modifier le code des connecteurs.

## Découverte par les clients

Le backend expose le catalogue courant via `GET /about.json` (également déclaré
dans OpenAPI). La réponse comprend `schemaVersion` et la liste `services`. Chaque
service expose son identifiant, son nom, sa description et son mode
d'authentification ; ses actions et réactions listent le type, le genre, les
paramètres et les sorties publiées.

La version actuelle du format est `1.0.0`. Incrémenter la version majeure en cas
de changement incompatible de structure, mineure pour un ajout compatible et
corrective pour une clarification sans changement de structure. Le test du
contrat vérifie que le endpoint contient aussi tout nouveau service enregistré.

## Connexion OAuth 2.0 d'un utilisateur

Les services OAuth déclarent leur configuration serveur dans `oauth` : URL
d'autorisation, URL d'échange, identifiants client, URI de retour, portées,
PKCE et révocation facultative. Ces informations ne sont pas exposées par
`about.json`.

1. Le client connecté appelle `POST /services/:serviceId/oauth/authorize`
   avec son jeton de session AREA. Le serveur crée un `state` aléatoire à
   usage unique (et un vérificateur PKCE si activé), puis retourne
   `authorizationUrl` ; le client ouvre cette URL dans le navigateur. L'app
   mobile ajoute `{ "returnUrl": "area://services" }` : l'adresse où revenir.
2. Le fournisseur revient sur `GET /services/oauth/callback/:serviceId`. Le
   serveur vérifie et consomme le `state`, échange le code et stocke les
   jetons. Il redirige ensuite le navigateur vers l'app mobile si elle a donné
   son adresse, sinon vers `WEB_APP_URL`, avec `oauth=connected` ou
   `oauth=error`. Seules les adresses `area:` sont acceptées, et `exp:` (Expo Go)
   hors production : le serveur ne peut pas rediriger vers un site quelconque.
3. `GET /services/:serviceId/subscription` retourne seulement l'état de la
   connexion et l'expiration, jamais les jetons. Les hooks et réactions
   rafraîchissent un jeton proche de son expiration avant de l'utiliser.
4. `DELETE /services/:serviceId/subscription` déconnecte le service, supprime
   les jetons locaux et demande leur révocation au fournisseur si elle est
   configurée.

Pour GitHub, renseigner `GITHUB_OAUTH_CLIENT_ID`,
`GITHUB_OAUTH_CLIENT_SECRET` et `GITHUB_OAUTH_REDIRECT_URI` dans le `.env` à la
racine. L'URI locale par défaut est
`http://localhost:3000/services/oauth/callback/github`. Appliquer les migrations
Prisma avant de démarrer le backend.

### Google (Drive, puis Gmail)

Les services Google partagent un client OAuth : `GOOGLE_OAUTH_CLIENT_ID` et
`GOOGLE_OAUTH_CLIENT_SECRET`. Un nouveau service Google déclare
`oauth: googleOAuth('<id>', [<portées>])`
([`google-oauth.ts`](../server/src/services/google/google-oauth.ts)).

Dans [Google Cloud](https://console.cloud.google.com/) :

1. créer un projet, puis l'écran d'autorisation en « Externe », en mode test ;
2. y ajouter les adresses des utilisateurs de test : les autres comptes sont refusés ;
3. activer l'API Google Drive ;
4. créer un client OAuth « Application Web » avec l'URI de retour
   `http://localhost:3000/services/oauth/callback/drive`.

En mode test, l'accès expire au bout de 7 jours : reconnecter le compte avant une démo.

Drive demande la portée complète `drive`. La portée `drive.file` ne montre que les
fichiers créés par AREA, pas ceux que l'utilisateur dépose dans son dossier.

Les jetons sont stockés en clair dans la base selon la décision MVP de
[ADR-0002](ADR/ADR-0002-db-schema.md) ; ils ne sont jamais renvoyés aux clients
ni écrits dans les logs.

Le connecteur Discord (`discord.send_webhook_message`) est un exemple de
réaction sans OAuth : il envoie un message via une URL de webhook Discord.
L'URL est un secret; le catalogue la marque comme sensible pour masquer sa
valeur dans l'historique. Elle reste nécessaire dans les paramètres du workflow
pour pouvoir envoyer les messages.
