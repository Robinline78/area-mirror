# ADR-0002 : Modèle des abonnements, des tokens OAuth et des workflows

- Statut : Accepté
- Date : 09-12-2026

## Contexte

Pour exécuter les hooks et les REActions sans que l'utilisateur soit connecté, le serveur doit garder les tokens délégués (OAuth 2.0) de chaque service auquel l'utilisateur s'est abonné. Ces tokens sont des secrets : ils ne doivent jamais être renvoyés aux clients ni écrits dans les logs.

Deux features choisies pèsent sur ce modèle :

- ENG-ADMIN : un administrateur peut désactiver un service (par exemple GitHub pour tous les utilisateurs), et voir les AREA d'un utilisateur sans voir ses tokens.
- SYS-OBS et les hooks devront savoir rapidement si un abonnement est utilisable avant de déclencher un workflow.

Ce choix mérite un ADR parce qu'il fixe où vivent les secrets et comment le catalogue des services (défini dans le code) rejoint la base.

Schéma : [`server/prisma/schema.prisma`](../../server/prisma/schema.prisma). Le lien entre comptes et identités OIDC est décrit à part : [modèle utilisateurs et identités](../modele-utilisateurs-identites.md).

## Options envisagées

### Nombre de comptes par service et par utilisateur

- **Un compte par service et par utilisateur**, unicité sur `(userId, serviceId)`. Simple, et suffisant pour les AREA prévues.
- Plusieurs comptes par service, unicité sur `(userId, serviceId, externalAccountId)`. Utile pour un utilisateur ayant un GitHub personnel et un GitHub professionnel, mais il faudrait choisir le compte dans chaque nœud du workflow. Écarté pour ce projet : aucun de nos cas d'usage ne le demande.

### Emplacement des tokens

- Colonnes de tokens dans la table des abonnements. Une seule table, mais chaque lecture d'un abonnement lit aussi les secrets, et un oubli dans une réponse d'API ou dans l'espace admin les expose.
- **Table séparée `oauth_tokens`, en relation 1–1 avec l'abonnement.** Les tokens ne sont lus que sur demande explicite (`include: { token: true }`).

### État d'un service

- Aucun état en base : le catalogue est uniquement dans le code. Impossible alors de désactiver un service sans redéployer, ce que demande ENG-ADMIN.
- **Table `services` réduite à l'état géré par l'admin** (`disabledAt`, `disabledBy`). Le nom, les Actions, les REActions et le type d'authentification restent dans le catalogue du code (`about.json`).

## Décision

- `services` : `id` = identifiant du catalogue (`"github"`), plus `disabledAt` et `disabledBy`. Une date nulle signifie « actif ».
- `service_subscriptions` : `userId`, `serviceId` (clé étrangère vers `services`), `status`, avec `UNIQUE (userId, serviceId)`.
- `oauth_tokens` : `accessToken`, `refreshToken`, `expiresAt`, `scope`, `revokedAt`, liés 1–1 à l'abonnement.
- Deux états distincts :

  | | `services.disabledAt` | `service_subscriptions.status` |
  |---|---|---|
  | Portée | Le service, pour tous les utilisateurs | L'abonnement d'un utilisateur |
  | Modifié par | Un administrateur | Le serveur (tokens) ou l'utilisateur |
  | Valeurs | actif / désactivé | `ACTIVE`, `NEEDS_REAUTH`, `REVOKED` |

  Un hook ne se déclenche que si le service est actif, l'abonnement `ACTIVE` et l'utilisateur actif.

## Cycle de vie d'un token

1. **Obtenu** : à l'abonnement, le serveur échange le code OAuth contre les tokens et les stocke ; l'abonnement passe à `ACTIVE`.
2. **Utilisé** : les hooks et REActions lisent `accessToken`.
3. **Rafraîchi** : si `expiresAt` est proche ou si le service répond 401, le serveur utilise `refreshToken` et met à jour la ligne, y compris le nouveau `refreshToken` si le fournisseur le remplace. Un verrou par abonnement évite deux rafraîchissements simultanés.
4. **Invalidé** : si le rafraîchissement échoue (`invalid_grant`) ou si l'accès est révoqué chez le fournisseur, l'abonnement passe à `NEEDS_REAUTH` et ses AREA ne se déclenchent plus jusqu'à une nouvelle autorisation.
5. **Révoqué** : au désabonnement, le serveur appelle l'endpoint de révocation du fournisseur s'il existe, supprime le token et passe l'abonnement à `REVOKED`.
6. **Supprimé** : la suppression du compte supprime abonnements et tokens en cascade.

## Conséquences

- Les tokens ne sortent pas de la base par accident : il faut les demander explicitement. Les réponses d'API passent par des DTO sans champ token, et le serveur ne logge jamais un token ni un en-tête `Authorization`.
- Les services sans OAuth (minuteur, météo) ont un abonnement sans ligne dans `oauth_tokens`.
- Le serveur doit insérer au démarrage les services du catalogue absents de `services` (upsert), sinon un abonnement ne peut pas les référencer.
- Un service référencé par des abonnements ne peut pas être supprimé : il se désactive.
- `disabledBy` ne garde que la dernière désactivation ; l'historique complet relève du journal d'audit d'ENG-ADMIN.
- Limite assumée : les tokens sont stockés en clair. SEC-CRYPTO n'a pas été choisie ; la table séparée permet d'ajouter le chiffrement plus tard sans changer le reste du modèle.
- Passer à plusieurs comptes par service demandera une migration et un choix de compte dans le builder.

## Workflows

### Contexte

Le sujet borne la forme d'un workflow : une chaîne linéaire (trigger puis réactions), au plus une condition non imbriquée, dont les deux branches vont jusqu'à la fin sans se rejoindre. Aucun nombre maximum de réactions ne doit être encodé.

### Options envisagées

- **Position + branche** : chaque nœud indique sa file (`MAIN`, `THEN`, `ELSE`) et sa place dans cette file (`position`).
- Graphe (`nextNodeId`, `elseNodeId`) : plus général, mais il permet des formes interdites par le sujet (boucles, branches qui se rejoignent, conditions imbriquées) qu'il faudrait détecter. Écarté pour ce projet.
- Workflow entier dans une colonne JSONB : simple à écrire, mais sans aucune contrainte en base. Écarté.

### Décision

- `workflows` : `userId`, `name`, `enabled`.
- `workflow_nodes` : `kind` (`TRIGGER`, `REACTION`, `CONDITION`), `type` (identifiant du catalogue), `branch`, `position`, `key` (nom utilisé dans les key paths, par exemple `node_2`) et `params` (JSONB).
- `UNIQUE (workflowId, branch, position)` et `UNIQUE (workflowId, key)`.
- Les règles de structure sont vérifiées par le serveur à l'enregistrement : un trigger en tête de `MAIN`, au plus une condition, toujours en dernier dans `MAIN`, et des nœuds en `THEN`/`ELSE` seulement après une condition. Une branche vide est valide (« sinon, ne rien faire »).

### Conséquences

- 1, 4 ou 50 réactions ne sont qu'un nombre de lignes : aucun maximum structurel.
- L'ordre d'exécution se lit directement avec `ORDER BY branch, position`.
- Des conditions imbriquées ou des branches qui se rejoignent demanderaient de passer à un graphe.

## Données de démonstration (ajout du 27-12-2026)

Une commande (`npm run seed`) remplit une base vide avec un compte confirmé et quelques workflows.

- **Les workflows passent par `WorkflowsService`**, pas par du SQL : ils respectent les mêmes règles qu'un workflow enregistré depuis le web. Un script SQL a été écarté, il pourrait insérer un workflow invalide.
- **Relancer la commande remet les workflows de démo dans leur état d'origine.** Ils sont retrouvés par leur nom et mis à jour, pas supprimés puis recréés : leurs runs gardent ainsi leur lien `workflowId` ([ADR-0008](ADR-0008-runs-immuables.md)). Les autres workflows du compte ne sont pas touchés.
- **Aucun faux run n'est inséré** : il fausserait les métriques et ne pourrait plus être supprimé (ADR-0008).
- Limite : un workflow de démo renommé n'est plus reconnu, la commande en crée un nouveau.
