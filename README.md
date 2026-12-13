# area-mirror

## Lancer le produit

Prérequis : Docker avec Docker Compose.

```sh
cp .env.example .env    # puis changer POSTGRES_PASSWORD
docker compose up --build
```

| Service | Adresse |
|---|---|
| Client web | http://localhost:8080 |
| Serveur (API) | http://localhost:3000 |
| Documentation de l'API | http://localhost:3000/docs |
| Contrat OpenAPI | http://localhost:3000/openapi.json |
| Catalogue des services (`about.json`) | http://localhost:3000/about.json |
| Application Android | fichier `apk/area.apk` |

Au démarrage, le serveur applique les migrations de la base. Les données de PostgreSQL sont
gardées dans un volume : `docker compose down` les conserve, `docker compose down -v` les efface.

Sans email configuré dans `.env`, l'inscription renvoie le lien de confirmation dans sa réponse
(`NODE_ENV=development`). Chaque variable est décrite dans `.env.example`.

## Application Android

Le service `mobile` construit l'APK puis s'arrête : le fichier arrive dans `apk/area.apk`. Le
serveur et le web n'attendent pas la fin de ce build.

Le premier build est long (téléchargement d'une image d'environ 6 Go avec le SDK Android, puis
Gradle) ; les suivants réutilisent le cache (mesuré : environ 3 minutes). Pour lancer la stack
sans construire l'APK :
`docker compose up --build db server web`.

Pour installer l'APK : la copier sur un téléphone Android (câble, ou `adb install apk/area.apk`) et
autoriser l'installation d'applications inconnues. Elle vise les téléphones récents (arm64), pas
les émulateurs x86. Dans l'app, régler l'adresse du serveur : `http://<IP du PC>:3000`, voir
[`mobile/README.md`](mobile/README.md).
