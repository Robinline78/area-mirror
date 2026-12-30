# API des workflows

Les routes sont protégées par le jeton de session opaque reçu à la connexion,
envoyé comme `Authorization: Bearer <sessionToken>`. Un utilisateur ne peut
lire, modifier ou supprimer que ses propres workflows.

## Routes

| Méthode | Route | Résultat |
|---|---|---|
| `POST` | `/workflows` | Crée un workflow après validation ; répond `201`. |
| `GET` | `/workflows` | Liste les workflows du compte courant. |
| `GET` | `/workflows/:id` | Lit un workflow du compte courant ; répond `404` s'il est absent ou appartient à un autre compte. |
| `PATCH` | `/workflows/:id/enabled` | Active ou désactive le workflow avec `{ "enabled": true/false }`. |
| `PUT` | `/workflows/:id` | Remplace le workflow après validation complète. |
| `DELETE` | `/workflows/:id` | Supprime le workflow ; répond `204`. Ses exécutions sont gardées ([ADR-0008](ADR/ADR-0008-runs-immuables.md)). |
| `GET` | `/workflows/:id/runs?limit=50` | Liste les exécutions récentes (limite de 1 à 100). |
| `GET` | `/workflows/:id/runs/:runId` | Donne le résultat général et le statut, la durée, la sortie ou l'erreur de chaque nœud. |

Le mobile affiche la liste des workflows, permet de changer leur état avec
l'interrupteur Activer/Désactiver et montre leurs dernières exécutions, nœud par
nœud. Les détails d'exécution peuvent expirer selon
la politique de rétention ; dans ce cas, l'API renvoie `stepsPurged: true`.

La désactivation est appliquée à deux endroits : le poller ne sélectionne que
les workflows `enabled`, et le moteur refuse une exécution si le workflow a été
désactivé entre la détection de l'événement et son traitement. À la réactivation,
le workflow repart de maintenant : ce qui est arrivé pendant la pause n'est pas
rattrapé. Un administrateur
peut aussi arrêter un workflow en désactivant le compte de son propriétaire ou un
service qu'il utilise ([ADR-0010](ADR/ADR-0010-administration.md)).

Le corps de création ou remplacement contient `name`, `enabled` (facultatif,
faux par défaut) et `nodes`. Chaque nœud contient `key`, `kind`, `type`,
`branch`, `position` et `params`. Les champs `type`, `parameters` et `outputs`
des déclencheurs et réactions se consultent via [`GET /about.json`](http://localhost:3000/about.json).

## Validation à l'enregistrement

Le backend refuse le workflow avec `422` si sa structure ne respecte pas le
moteur : exactement un déclencheur, en première position de `MAIN`, au moins
une réaction après lui, au plus une condition en fin de `MAIN`, branches
`THEN`/`ELSE` seulement après la condition, positions sans trous, clés uniques,
types et paramètres déclarés au catalogue, références vers une sortie publiée
par un nœud exécuté avant celui qui l'utilise.

Une structure de workflow invalide répond `400` avec un message général et
une liste `errors`. Chaque erreur contient `rule`, `nodeKey` (si elle vise un
nœud) et `message`, afin que le builder puisse afficher l’erreur près du bon
nœud. Les erreurs de forme du corps de requête restent des erreurs `422`.
Le contrat complet des routes et réponses est servi dans Swagger sur `/docs` et
OpenAPI sur `/openapi.json`.
