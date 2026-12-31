# Architecture : comment un workflow s'exécute

Un workflow tourne entièrement dans le serveur : un hook détecte l'Action, l'exécuteur parcourt les nœuds dans l'ordre, et chaque exécution laisse un historique. Les clients web et mobile ne font que créer, activer et consulter les workflows.

## Vue d'ensemble des composants

```mermaid
flowchart LR
  web[Client web<br/>React, builder] -->|HTTP + session| api
  mobile[Client mobile<br/>Expo, Android] -->|HTTP + session| api

  subgraph server[Serveur NestJS]
    api[API<br/>auth, workflows, about.json]
    catalog[Catalogue des services<br/>Timer, echo…]
    hooks[Hooks<br/>polling toutes les 30 s]
    executor[Exécuteur]
    history[Historique<br/>lecture + conservation]
  end

  api -->|valide avec| catalog
  hooks -->|poll| catalog
  hooks -->|nouvel événement| executor
  executor -->|lance les réactions| catalog
  catalog -->|appels API, token OAuth| ext[Services externes]

  api --> db[(PostgreSQL)]
  hooks --> db
  executor --> db
  history --> db
```

| Composant | Rôle | Code |
|---|---|---|
| API | Inscription, session, OAuth des services, CRUD des workflows, `about.json`. Valide un workflow avant de l'enregistrer | `server/src/auth/`, `server/src/services/oauth/`, `server/src/workflows/workflows.controller.ts`, `server/src/services/about/` |
| Catalogue des services | Liste les services, leurs Actions (`poll`) et REActions (`run`), leurs paramètres et leurs sorties | `server/src/services/` ([guide](services.md)) |
| Hooks | Interrogent le trigger de chaque workflow activé, sans client ouvert, et dédupliquent les événements | `server/src/workflows/hooks/` ([ADR-0006](ADR/ADR-0006-hooks.md)) |
| Exécuteur | Parcourt les nœuds, substitue les key paths, évalue la condition, lance les réactions | `server/src/workflows/engine/`, `server/src/workflows/executor.service.ts` |
| Historique | Enregistre chaque run et chaque nœud, sans le contenu des données ; supprime le détail après 7 jours | `server/src/workflows/history/` ([ADR-0007](ADR/ADR-0007-historique-executions.md)) |
| Administration | Désactive un compte ou un service, consulte les workflows d'un utilisateur sans ses identifiants, tient un journal des actions | `server/src/admin/` ([ADR-0010](ADR/ADR-0010-administration.md)) |
| Métriques | Publie les totaux des exécutions pour Prometheus, calculés depuis PostgreSQL à chaque lecture | `server/src/metrics/` ([ADR-0009](ADR/ADR-0009-metriques.md)) |
| PostgreSQL | Utilisateurs, abonnements, workflows, hooks, événements, exécutions, via Prisma | `server/prisma/schema.prisma` ([ADR-0002](ADR/ADR-0002-db-schema.md)) |

Docker Compose lance `db` (PostgreSQL), `server` (port 3000, OpenAPI sur `/openapi.json`, Swagger sur `/docs`), `web` (port 8080) `prometheus` et `grafana` (port 3001) pour la supervision, et `mobile`, qui construit l'APK dans `apk/area.apk` puis s'arrête.

## Le modèle de workflow

Un workflow est une liste de nœuds. Chaque nœud a une place fixe, donnée par sa branche et sa position, plutôt que des liens vers d'autres nœuds ([ADR-0002](ADR/ADR-0002-db-schema.md)).

| Champ | Valeurs | Rôle |
|---|---|---|
| `key` | `trigger`, `node_2`… | Nom utilisé dans les key paths : `{{ node_2.url }}` |
| `kind` | `TRIGGER`, `REACTION`, `CONDITION` | Rôle du nœud |
| `type` | `timer.every_day`, `echo.repeat_message`… | Identifiant dans le catalogue des services |
| `branch` | `MAIN`, `THEN`, `ELSE` | Chaîne principale, ou branche de la condition |
| `position` | 0, 1, 2… | Ordre dans sa branche |
| `params` | objet JSON | Paramètres saisis, avec des `{{ chemin }}` |

```mermaid
flowchart LR
  T[trigger<br/>MAIN 0] --> R1[node_2<br/>MAIN 1] --> C{node_3<br/>condition}
  C -->|vrai| A[node_4<br/>THEN 0] --> B[node_5<br/>THEN 1]
  C -->|faux| E[node_6<br/>ELSE 0]
```

Les règles de structure (un seul trigger, au plus une condition en fin de `MAIN`, branches qui ne fusionnent pas, branches vides) sont vérifiées à l'enregistrement ([ADR-0005](ADR/ADR-0005-workflows-condition.md)). Les routes et les erreurs de validation sont décrites dans [workflows.md](workflows.md).

## Comment un workflow s'exécute

1. **Détection.** Toutes les 30 s, les hooks appellent `poll` sur le trigger de chaque workflow activé. Un événement a un identifiant stable ; s'il a déjà été vu, la contrainte `UNIQUE(hookId, externalEventId)` de la base le refuse et rien ne s'exécute. Le premier poll d'un hook ne déclenche rien.
2. **Run.** Pour un nouvel événement, l'exécuteur crée un `WorkflowRun` en `RUNNING`. Le contexte d'exécution commence par `{ trigger: <payload de l'événement> }`.
3. **Nœuds de `MAIN`**, dans l'ordre des positions. Pour chaque nœud :
    1. les `{{ chemin }}` de ses paramètres sont remplacés par les valeurs du contexte. Aucun code n'est évalué ;
    2. le token OAuth de l'utilisateur est rafraîchi si nécessaire, puis une réaction est lancée par le catalogue avec ce token si le service en demande un et un timeout de 30 s ;
    3. sa sortie est ajoutée au contexte sous sa `key`, pour les nœuds suivants.
4. **Condition.** Le dernier nœud de `MAIN`, s'il y en a une, compare deux valeurs avec un opérateur pris dans une liste fermée, puis choisit `THEN` ou `ELSE`.
5. **Branche choisie**, dans l'ordre des positions, de la même façon. L'autre branche n'est jamais exécutée.
6. **Fin.** Le run passe en `SUCCEEDED` ou `FAILED`, avec sa date de fin.

Chaque nœud produit un `run_step` : créé en `RUNNING` avant le nœud, complété après. Il garde les paramètres avant substitution et la **forme** des valeurs (`string(42)`, `number`, `absent`), jamais leur contenu ([ADR-0007](ADR/ADR-0007-historique-executions.md)). Une fois terminé, un run n'est plus modifiable : un trigger PostgreSQL refuse toute réécriture, et supprimer le workflow garde ses runs ([ADR-0008](ADR/ADR-0008-runs-immuables.md)).

## Sémantique d'échec

**Une réaction qui échoue arrête le run.** Son step passe en `FAILED` avec le message d'erreur, le run passe en `FAILED` avec `"<key du nœud>: <message>"`, et les nœuds suivants ne sont pas lancés. Ils pourraient dépendre de la sortie manquante. Il n'y a pas de nouvelle tentative. Les réactions déjà terminées ne sont pas annulées : un message envoyé reste envoyé.

| Situation | Résultat |
|---|---|
| Le service renvoie une erreur | Step et run `FAILED`, run arrêté |
| La réaction dépasse 30 s | `FAILED`, « Timed out after 30000 ms » ; l'appel HTTP est annulé |
| Le service est désactivé par un admin | `FAILED`, « Service X is disabled » |
| Le compte OAuth est absent, révoqué ou son token ne peut pas être rafraîchi | `FAILED`, « Reconnect your X account » ; le service n'est pas appelé |
| Un paramètre est invalide après substitution, ou la réaction renvoie une sortie non déclarée | `FAILED`, avec le message du catalogue |
| Opérateur de condition invalide | `FAILED` |
| Erreur interne (échec d'une écriture de l'historique) | Run `FAILED`, « Internal error while running the workflow » |
| Serveur arrêté pendant un run, ou base toujours indisponible à la fin du run | Le run reste `RUNNING`, puis passe en `FAILED` au prochain démarrage du serveur, « Interrupted by a server restart » |
| Valeur manquante dans un `{{ chemin }}` | **Pas un échec** : valeur absente, ou texte vide au milieu d'un texte |
| Valeur manquante dans la condition | **Pas un échec** : `is_empty` vrai, les autres opérateurs faux, donc `ELSE` |
| Branche choisie vide | `SUCCEEDED` |
| Workflow désactivé | Aucun run |

Le run et chaque step ne gardent que le **message** de l'erreur, limité à 500 caractères : un objet d'erreur HTTP peut contenir le header `Authorization`, donc le token.

**Un run interrompu est fermé, pas repris.** Au démarrage, avant les hooks, le serveur passe en `FAILED` les runs restés `RUNNING` et leur nœud en cours. La réaction interrompue a pu avoir lieu : la relancer risquerait de la faire deux fois. Les runs `SUSPENDED` ne sont pas touchés ([ADR-0008](ADR/ADR-0008-runs-immuables.md)).

**Les échecs de détection ne créent pas de run.** Si le poll d'un trigger échoue (paramètre invalide, API en panne, compte déconnecté, service désactivé), l'erreur est journalisée, le curseur du hook ne bouge pas et les autres hooks continuent. Le poll suivant réessaie.

**Au plus une fois.** Si le serveur s'arrête entre l'enregistrement d'un événement et son run, l'événement est perdu : la reprise relève de ENG-RETRY, qui n'est pas une feature retenue ([ADR-0006](ADR/ADR-0006-hooks.md)).

## Pour aller plus loin

| Sujet | Document |
|---|---|
| Ajouter un service, une Action, une REAction | [services.md](services.md) |
| Routes et erreurs de l'API des workflows | [workflows.md](workflows.md) |
| Schéma de la base | [ADR-0002](ADR/ADR-0002-db-schema.md) |
| Condition, key paths, validation | [ADR-0005](ADR/ADR-0005-workflows-condition.md) |
| Hooks et déduplication | [ADR-0006](ADR/ADR-0006-hooks.md) |
| Historique et données personnelles | [ADR-0007](ADR/ADR-0007-historique-executions.md) |
| Runs terminés jamais réécrits | [ADR-0008](ADR/ADR-0008-runs-immuables.md) |
| Métriques et requêtes Prometheus | [metriques.md](metriques.md) |
