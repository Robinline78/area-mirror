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

Au démarrage, le serveur applique les migrations de la base. Les données de PostgreSQL sont
gardées dans un volume : `docker compose down` les conserve, `docker compose down -v` les efface.

Sans email configuré dans `.env`, l'inscription renvoie le lien de confirmation dans sa réponse
(`NODE_ENV=development`). Chaque variable est décrite dans `.env.example`.

L'app mobile se connecte au serveur avec l'adresse `http://<IP du PC>:3000` : voir
[`mobile/README.md`](mobile/README.md).
