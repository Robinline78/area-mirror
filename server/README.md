# AREA API

API NestJS avec PostgreSQL et Prisma.

La documentation interactive Swagger UI est disponible sur `/docs` et le
contrat OpenAPI JSON sur `/openapi.json`.

## Démarrage

1. Copier `.env.example` vers `.env`, puis renseigner `DATABASE_URL`.
   En local, garder `SMTP_ENABLED=false` : l'API renvoie un lien de
   confirmation à ouvrir dans le navigateur, sans envoyer de courriel. Pour
   envoyer les courriels avec Gmail, mettre `SMTP_ENABLED=true`, renseigner
   `SMTP_USER` avec l'adresse Gmail complète et `SMTP_PASSWORD` avec un mot
   de passe d'application Google. `EMAIL_FROM` peut rester vide (il reprend
   `SMTP_USER`) ou être défini à cette même adresse.
2. Depuis `server/`, installer les dépendances et appliquer les migrations :

   ```sh
   npm install
   npx prisma migrate deploy
   npm run start:dev
   ```

Le serveur écoute sur le port `3000` (ou `PORT`).

Pour remplir la base avec un compte et des workflows de démo :
`npm run build && npm run seed` (voir le [README principal](../README.md#données-de-démonstration)).

## Routes

- `GET /health` vérifie l'accès à PostgreSQL. Répond `200` si l'API et la base
  sont disponibles, `503` sinon.
- `POST /auth/register` accepte `{"email":"...","password":"..."}` et
  demande la confirmation du compte. Le mot de passe doit contenir entre 12 et
  128 caractères. Avec Gmail SMTP activé, un email contenant un lien est envoyé ;
  sinon, un lien local est retourné dans `confirmationUrl`.
- `POST /auth/confirm-email` accepte `{"token":"..."}`. Le code expire après
  24 heures et ne peut être utilisé qu'une fois.
- `POST /auth/login` accepte `{"email":"...","password":"..."}` et renvoie
  un jeton de session opaque à envoyer comme Bearer, valable au plus sept jours.
  Un compte non confirmé ne peut pas se connecter ; un compte désactivé reçoit `403`. Le jeton de session n'est pas
  un JWT et sa seule empreinte est conservée en base.
- `GET /auth/me` est une route protégée : elle renvoie le compte courant si le
  Bearer est valide, sinon `401`.
- `POST /auth/logout` révoque le Bearer courant ; toute requête protégée faite
  ensuite avec ce jeton est refusée.
- `GET /auth/oidc/google` démarre une connexion Google OIDC. Le callback vérifie
  `state`, PKCE, `nonce` et la signature du jeton d’identité Google. Le web
  échange ensuite un code à usage unique contre une session AREA via
  `POST /auth/oidc/exchange` ; le Bearer n’est jamais placé dans l’URL. Un
  compte désactivé reçoit `403`.
- `POST /auth/oidc/google/authorize` démarre la même connexion depuis l'app
  mobile, avec `{"returnUrl":"area://login","codeChallenge":"..."}`. Le code à
  usage unique revient par ce lien, qu'une autre app du téléphone pourrait
  recevoir : il ne s'échange qu'avec le `codeVerifier` dont `codeChallenge` est
  l'empreinte SHA-256 en base64url (PKCE). Toute adresse de retour autre que
  celle de l'app est refusée (`422`).
- `POST /auth/oidc/google/link` (Bearer AREA requis) lie Google au compte
  actuellement connecté. Une identité déjà liée à un autre compte est refusée.
- `POST /services/:serviceId/oauth/authorize` est protégé par le Bearer AREA et
  renvoie l'URL OAuth à ouvrir dans le navigateur.
- `GET /services/oauth/callback/:serviceId` reçoit le callback public du
  fournisseur, consomme le `state` à usage unique et redirige vers le web.
- `GET /services/:serviceId/subscription` et `DELETE /services/:serviceId/subscription`
  sont protégés ; ils consultent ou révoquent la connexion sans exposer les tokens.
  Les tokens expirés sont rafraîchis automatiquement avant les hooks et réactions.

Routes d'administration, réservées au rôle `ADMIN` (`403` sinon) :

- `GET /admin/users` liste les comptes (`search`, `limit`, `offset`) ;
  `GET /admin/users/:id` ajoute l'état de ses connexions, sans les tokens.
- `PATCH /admin/users/:id/enabled` accepte `{"enabled":false}` : le compte ne peut
  plus se connecter, ses sessions sont fermées et ses workflows s'arrêtent.
- `GET /admin/users/:id/workflows` lit ses workflows, paramètres sensibles masqués ;
  `.../workflows/:workflowId/runs` et `.../runs/:runId` lisent leur historique.
- `GET /admin/services` et `PATCH /admin/services/:id/enabled` : désactiver un service
  arrête tous les workflows qui l'utilisent.
- `GET /admin/log` lit le journal des actions (`targetId`, `limit`, `offset`).

Le rôle se donne avec `npm run build && npm run admin -- grant <email>`
([ADR-0010](../docs/ADR/ADR-0010-administration.md)).

Pour GitHub, configurer `GITHUB_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_CLIENT_SECRET`
et `GITHUB_OAUTH_REDIRECT_URI` (voir `.env.example` à la racine).
Pour Google Drive, configurer `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` et
`DRIVE_OAUTH_REDIRECT_URI` ([marche à suivre](../docs/services.md#google-drive-puis-gmail)).

Les mots de passe sont hachés avec scrypt et un sel aléatoire. Les codes de
confirmation ne sont stockés qu'en SHA-256 ; ils ne sont ni des mots de passe ni
des jetons de session.

Pour activer Google OIDC, renseigner `GOOGLE_OIDC_CLIENT_ID`,
`GOOGLE_OIDC_CLIENT_SECRET` et `GOOGLE_OIDC_REDIRECT_URI` (voir `.env.example`).
En local, enregistrer `http://localhost:3000/auth/oidc/callback/google` comme
URI de redirection autorisée du client Google. Appliquer les migrations Prisma
avant de lancer le serveur. Une identité Google existante est retrouvée par son
`sub`, jamais par son adresse email ; un compte AREA existant doit lier Google
après connexion pour éviter toute liaison automatique par email.

Exemple de parcours local : ouvrir `confirmationUrl` dans la réponse de
l'inscription, cliquer sur « Confirmer mon email », puis se connecter sur
`/auth/login`.

Pour Gmail, activez la validation en deux étapes sur le compte puis créez un
mot de passe d'application dans les paramètres de sécurité Google. Gmail SMTP
ne nécessite pas de domaine personnalisé pour le développement. Un compte
Gmail personnel a toutefois des limites d'envoi et convient au développement,
pas à un service de production à fort volume.
