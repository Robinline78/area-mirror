# AREA API

API NestJS avec PostgreSQL et Prisma.

La documentation interactive Swagger UI est disponible sur `/docs` et le
contrat OpenAPI JSON sur `/openapi.json`.

## Démarrage

1. Copier `.env.example` vers `.env`, puis renseigner `DATABASE_URL` et un
   `JWT_SECRET` aléatoire d'au moins 32 octets.
2. Depuis `server/`, installer les dépendances et appliquer les migrations :

   ```sh
   npm install
   npx prisma migrate deploy
   npm run start:dev
   ```

Le serveur écoute sur le port `3000` (ou `PORT`).

## Routes

- `GET /health` vérifie l'accès à PostgreSQL. Répond `200` si l'API et la base
  sont disponibles, `503` sinon.
- `POST /auth/login` accepte `{"email":"...","password":"..."}` et renvoie
  un jeton Bearer valable une heure avec l'identité publique de l'utilisateur.
  Les comptes sans mot de passe local (par exemple OIDC) ne peuvent pas utiliser
  cette route.

Les `passwordHash` doivent suivre le format `scrypt$<salt>$<hash-hex>` ; le hash
est le résultat de `scrypt(password, salt, 64)`. Les identifiants invalides
renvoient tous `401`.
