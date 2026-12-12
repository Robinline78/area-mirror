# AREA API

API NestJS avec PostgreSQL et Prisma.

La documentation interactive Swagger UI est disponible sur `/docs` et le
contrat OpenAPI JSON sur `/openapi.json`.

## Démarrage

1. Copier `.env.example` vers `.env`, puis renseigner `DATABASE_URL`.
   En local, laisser `RESEND_FROM_EMAIL` vide : l'API renvoie un lien de
   confirmation à ouvrir dans le navigateur, sans envoyer de courriel. Pour
   envoyer réellement les courriels, renseigner `RESEND_API_KEY` et un
   `RESEND_FROM_EMAIL` appartenant à un domaine vérifié dans Resend.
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
- `POST /auth/register` accepte `{"email":"...","password":"..."}` et
  demande la confirmation du compte. Le mot de passe doit contenir entre 12 et
  128 caractères. Avec Resend configuré, un email contenant un lien est envoyé ;
  sinon, un lien local est retourné dans `confirmationUrl`.
- `POST /auth/confirm-email` accepte `{"token":"..."}`. Le code expire après
  24 heures et ne peut être utilisé qu'une fois.
- `POST /auth/login` accepte `{"email":"...","password":"..."}` et renvoie
  un jeton de session opaque à envoyer comme Bearer, valable au plus sept jours.
  Un compte non confirmé ne peut pas se connecter. Le jeton de session n'est pas
  un JWT et sa seule empreinte est conservée en base.

Les mots de passe sont hachés avec scrypt et un sel aléatoire. Les codes de
confirmation ne sont stockés qu'en SHA-256 ; ils ne sont ni des mots de passe ni
des jetons de session.

Exemple de parcours local : ouvrir `confirmationUrl` dans la réponse de
l'inscription, cliquer sur « Confirmer mon email », puis se connecter sur
`/auth/login`.
