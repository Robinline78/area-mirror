# Modèle de données : utilisateurs et identités externes

| | |
|---|---|
| Statut | Première version, migration `20261208141423_init_users_identities` |
| Date | 2026-12-08 |
| Schéma | [`server/prisma/schema.prisma`](../server/prisma/schema.prisma) |
| Référence | Sujet, « Authentication and delegated access » |

## Rôle

Ces deux tables répondent à la question « **qui est l'utilisateur** ». Un compte
AREA peut se connecter par mot de passe, par un ou plusieurs fournisseurs OIDC,
ou les deux.

Les jetons OAuth 2.0 des services (« ce que l'application peut faire au nom de
l'utilisateur ») ne sont **pas** ici : ils appartiennent aux abonnements aux
services, modélisés séparément.

## Tables

### `users` : compte local

| Colonne | Type | Contraintes | Rôle |
|---|---|---|---|
| `id` | texte (UUID) | clé primaire | Identifiant interne |
| `email` | texte | unique, non nul | Identifiant de connexion |
| `passwordHash` | texte | nullable | Mot de passe haché ; `NULL` = compte sans mot de passe (créé via OIDC) |
| `confirmedAt` | horodatage | nullable | `NULL` = compte non confirmé ; sinon, date de confirmation |
| `createdAt` | horodatage | défaut `now()` | Date de création |

### `external_identities` : identité chez un fournisseur OIDC

| Colonne | Type | Contraintes | Rôle |
|---|---|---|---|
| `id` | texte (UUID) | clé primaire | Identifiant interne |
| `provider` | texte | non nul | Fournisseur OIDC (`google`, `github`…) |
| `subject` | texte | non nul | Claim `sub` du jeton d'identité : identifiant stable de la personne chez ce fournisseur |
| `userId` | texte | clé étrangère vers `users.id`, `ON DELETE CASCADE` | Compte AREA auquel l'identité est liée |
| `createdAt` | horodatage | défaut `now()` | Date du lien |

Contraintes :

- **`UNIQUE (provider, subject)`** : une identité externe ne peut être liée qu'à un
  seul compte. Le `sub` n'est unique qu'au sein d'un fournisseur, d'où le couple.
- Index sur `userId` : retrouver les identités d'un utilisateur.

## Lien entre identité externe et compte local

```
users 1 ──── 0..N external_identities
```

- Un utilisateur a zéro, une ou plusieurs identités externes.
- Une identité externe appartient à exactement un utilisateur.
- À la connexion OIDC, le serveur cherche la ligne `(provider, sub)` :
  trouvée, il connecte le `userId` associé ; absente, il crée un compte ou lie
  l'identité au compte déjà connecté.

Règles de conception :

- **L'identité se reconnaît par `sub`, jamais par l'email.** L'email peut changer
  chez le fournisseur, le `sub` non.
- **Pas de liaison automatique par email.** Si un login OIDC arrive avec l'email
  d'un compte local existant, l'identité n'est pas rattachée silencieusement à ce
  compte : quiconque contrôle cet email chez le fournisseur pourrait sinon prendre
  le compte. La liaison se fait depuis une session déjà authentifiée.
- **Le doublon est refusé par la base, pas par le code.** Le serveur insère
  directement et traduit l'erreur Prisma `P2002` en réponse `409 Conflict`.
  Une vérification préalable (« lire puis insérer ») laisserait une course entre
  deux requêtes simultanées.
- **Suppression du compte** : ses identités externes sont supprimées en cascade.

## Vérifier

Depuis `server/`, avec une base PostgreSQL vide et `DATABASE_URL` renseigné
(voir [`server/.env.example`](../server/.env.example)) :

```bash
npx prisma migrate deploy      # applique la migration sur une base vide
```

Une identité ne peut pas être liée à deux comptes :

```sql
INSERT INTO users(id, email) VALUES ('a', 'a@example.com'), ('b', 'b@example.com');
INSERT INTO external_identities(id, provider, subject, "userId") VALUES ('i1', 'google', '123', 'a');
INSERT INTO external_identities(id, provider, subject, "userId") VALUES ('i2', 'google', '123', 'b');
-- ERROR: duplicate key value violates unique constraint "external_identities_provider_subject_key"
```

## Limites et suites

- L'unicité de l'email est sensible à la casse (`A@x.io` ≠ `a@x.io`) : le serveur
  doit normaliser l'email en minuscules avant écriture.
- Le jeton de confirmation de compte n'est pas encore modélisé.
- La liste des fournisseurs (`provider`) est du texte libre ; elle sera bornée par
  la configuration du serveur.
