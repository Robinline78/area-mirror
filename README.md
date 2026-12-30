# Area

AREA est une plateforme d'automatisation : l'utilisateur crée des workflows qui relient une
**Action** (un événement détecté sur un service, par exemple un minuteur) à une ou plusieurs
**REActions** (des opérations exécutées sur d'autres services). Les workflows tournent sur le
serveur ; les clients web et mobile servent à les créer, les activer et consulter leur historique.

## Structure du dépôt

| Dossier | Contenu |
|---|---|
| [`server/`](server/README.md) | API NestJS, hooks, exécuteur de workflows, base PostgreSQL via Prisma |
| [`web/`](web/README.md) | Client web React (Vite), servi par nginx |
| [`mobile/`](mobile/README.md) | Client Android (Expo) |
| [`docs/`](docs/) | Études techniques, architecture et décisions (ADR) |
| `monitoring/` | Configuration de Prometheus et dashboard Grafana |
| `poc/` | Preuves de concept du milestone 1 |

## Services disponibles

| Service | Actions | REActions |
|---|---|---|
| Timer | Tous les jours à une heure donnée, toutes les X minutes | — |
| Discord | — | Envoyer un message via un webhook |
| Echo (exemple) | Message reçu | Répéter un message |

Un workflow peut aussi contenir une condition qui choisit la branche à exécuter. La liste à jour
est servie par `about.json`. Pour en ajouter un, voir [`docs/services.md`](docs/services.md).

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
| Métriques Prometheus, avec un jeton ([détail](docs/metriques.md)) | http://localhost:3000/metrics |
| Dashboard Grafana, compte `admin` et `GRAFANA_PASSWORD` ([détail](docs/metriques.md#dashboard-grafana)) | http://localhost:3001 |
| Prometheus | http://localhost:9090 |
| Application Android | fichier `apk/area.apk` |

Au démarrage, le serveur applique les migrations de la base. Les données de PostgreSQL sont
gardées dans un volume : `docker compose down` les conserve, `docker compose down -v` les efface.

Sans email configuré dans `.env`, l'inscription renvoie le lien de confirmation dans sa réponse
(`NODE_ENV=development`). Chaque variable est décrite dans `.env.example`.

## Données de démonstration

Une fois la stack démarrée, une commande crée un compte de démo et trois workflows :

```sh
docker compose exec server npm run seed
```

Se connecter ensuite avec `demo@area.local` et le mot de passe `demo-area-2026` (ou la valeur de
`DEMO_PASSWORD`).

| Workflow | Contenu | Activé |
|---|---|---|
| Démo – Battement chaque minute | Timer → Echo ; l'historique se remplit seul en deux minutes environ | oui |
| Démo – Rappel du matin | Timer à 09:00 → Discord | avec un webhook |
| Démo – Point toutes les 15 minutes | Timer → Echo → condition « heure pile ? » → Discord ou Echo | avec un webhook |

Pour activer les workflows Discord, renseigner `DEMO_DISCORD_WEBHOOK_URL` dans `.env`, relancer
`docker compose up -d server`, puis la commande de seed.

Relancer la commande remet le mot de passe du compte et ces trois workflows dans leur état
d'origine, sans toucher aux autres workflows ni à l'historique.

## Espace d'administration

Le premier administrateur se nomme depuis le serveur, sur un compte déjà confirmé :

```sh
docker compose exec server npm run admin -- grant alex@example.com
```

Se reconnecter ensuite sur le web : le lien « Admin » ouvre `/admin` (comptes, services, journal).

`revoke` retire le rôle. Les deux commandes sont enregistrées dans le journal d'administration
([ADR-0010](docs/ADR/ADR-0010-administration.md)).

## Application Android

Le service `mobile` construit l'APK puis s'arrête : le fichier arrive dans `apk/area.apk`. Le
serveur et le web n'attendent pas la fin de ce build.

Le premier build est long (téléchargement d'une image d'environ 6 Go avec le SDK Android, puis
Gradle) ; les suivants réutilisent le cache (mesuré : environ 3 minutes). Pour lancer la stack
sans construire l'APK :
`docker compose up --build db server web grafana`.

Pour installer l'APK : la copier sur un téléphone Android (câble, ou `adb install apk/area.apk`) et
autoriser l'installation d'applications inconnues. Elle vise les téléphones récents (arm64), pas
les émulateurs x86. Dans l'app, régler l'adresse du serveur : `http://<IP du PC>:3000`, voir
[`mobile/README.md`](mobile/README.md).

## Développement

Chaque partie se lance aussi hors Docker (Node.js 22 ou plus récent), voir son README. Les
commandes communes, depuis `server/`, `web/` ou `mobile/` :

```sh
npm ci
npx prisma generate   # serveur uniquement
npm run lint
npm test
npm run build
```

La CI GitHub Actions lance lint, tests et build pour le serveur, le web et le mobile sur chaque
pull request vers `main` ou `dev`. Le client API du web et du mobile est généré depuis le contrat OpenAPI du serveur
(`npm run api`, serveur démarré).

## Documentation

- [Architecture](docs/architecture.md) : comment un workflow s'exécute, du hook à l'historique.
- [API des workflows](docs/workflows.md) et [ajouter un service au catalogue](docs/services.md).
- [Décisions d'architecture (ADR)](docs/ADR/) : ORM, schéma de base, sessions, hooks…
- [Bilan du MVP](docs/plan-mvp.md) : plan mis à jour et changements depuis le milestone 1.

## Auteurs


- Gabriel Witkiewicz - gabriel.witkiewicz@epitech.eu
- Alexis Bezzaouya Lemonnier - alexis.bezzaouya-lemonnier@epitech.eu
- Kylian Gicquel - kylian.gicquel@epitech.eu
- Robin Wipff - robin.wipff@epitech.eu

