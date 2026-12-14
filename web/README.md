# Client web AREA

React, Vite et TypeScript. Le choix est expliqué dans `docs/benchmark-frontend.md`.

Prérequis : Node.js 22.22 ou plus récent.

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # vérifie les types puis construit dans dist/
npm run lint     # oxlint, comme le serveur
npm test         # vitest
npm run api     # régénère le client API (Server Running mandatory)
```

## Client API

Le client est généré depuis le contrat OpenAPI du serveur, dans `src/api/generated/`.
Les fichiers sont ecrasé a chaque génération ne pas les modifier

Quand le serveur change une route : 

```sh
docker compose up -d --build server
npm run api           # lit http://localhost:3000/openapi.json
```
Pour lire le contrat ailleurs : OPENAPI_URL=http://*adresse/openapi.json npm run api`.

Les pages, Importer depuis src/api/client.ts régle adresse du serveur

Le mobile peut générer son propre client avec le meme outil et le me contrat