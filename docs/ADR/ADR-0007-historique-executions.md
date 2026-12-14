# ADR-0007 : Historique des exécutions et données personnelles

- Statut : Accepté
- Date : 2026-12-14

## Contexte

Chaque exécution est enregistrée (`workflow_runs`, `run_steps`) pour les clients et pour SYS-OBS. Mais les valeurs qui traversent un workflow (sujet d'un mail, contenu d'une issue) sont des données personnelles : stockées telles quelles, elles feraient de la base une copie des comptes de chaque utilisateur. Il faut pouvoir diagnostiquer sans garder le contenu.

## Options envisagées

- **Tout stocker en clair** : la base copie les données personnelles. Écarté.
- **Chiffrer l'historique** : la clé ne peut venir ni du mot de passe (les workflows tournent sans l'utilisateur, comptes OIDC) ni d'une clé publique (illisible pour SYS-OBS). Surtout, les tokens OAuth sont en clair ([ADR-0002](ADR-0002-db-schema.md)) : c'est là qu'une fuite fait le plus de mal. Écarté ; si on chiffre un jour, on commence par les tokens (SEC-CRYPTO).
- **Une table de résumé séparée** : deux sources d'exécutions à garder cohérentes, alors que SYS-OBS en demande une seule. Écarté.
- **Garder la forme des valeurs, pour un temps limité** : retenu.

## Décision

**La forme plutôt que le contenu**, appliquée par l'exécuteur au moment d'écrire. Les nœuds suivants reçoivent les vraies valeurs, qui ne passent jamais par la base.

| Step | `input` | `output` |
|---|---|---|
| Trigger | — | forme de chaque clé du payload |
| Réaction | paramètres **avant substitution** et forme des valeurs injectées | forme de chaque clé |
| Condition | paramètres avant substitution et forme de `left` et `right` | `{ result, branch }` tel quel |

Formes : `string(42)`, `number`, `boolean`, `null`, `absent`, `list(3)`, `object`. On voit qu'une condition est partie en `ELSE` parce que `amount` était `absent`, sans voir le mail.

**Valeurs gardées sur déclaration.** Une action ou une réaction peut lister dans `recordedOutputs` des sorties sans donnée personnelle (identifiants, dates, statuts). Par défaut, aucune ; le Timer déclare les siennes.

**7 jours de détail.** Toutes les heures, les `run_steps` des runs terminés depuis plus de `RUN_RETENTION_DAYS` jours (7 par défaut) sont supprimés. Les runs eux-mêmes ne sont jamais modifiés ni supprimés ([ADR-0008](ADR-0008-runs-immuables.md)) : ils restent la source unique de l'historique et des métriques. Un run sans détail est rendu avec `stepsPurged: true`.

**Lecture par utilisateur.** `RunHistory` ne rend que les runs de l'utilisateur ; ceux des autres sont introuvables.

## Conséquences

- La base ne contient pas le contenu des mails ni des projets : les tests vérifient qu'une valeur d'événement n'apparaît nulle part dans `run_steps`.
- On voit le chemin suivi, les statuts, les durées et la présence des valeurs, mais pas la valeur exacte qui a fait échouer une réaction.
- Les valeurs fixes saisies par l'utilisateur (une adresse de destinataire) apparaissent, comme dans `workflow_nodes`. Le message d'erreur (500 caractères au plus) pourrait citer une donnée.
- Au-delà de 7 jours, on sait combien un workflow a tourné et échoué, mais plus quel nœud a échoué.
- **AI-REVIEW** (#87) : un run `SUSPENDED` gardera son contexte complet à part, supprimé à la validation ou au refus. Un run `RUNNING` ou `SUSPENDED` n'est jamais purgé.
- Implémentation : [`minimize.ts`](../../server/src/workflows/engine/minimize.ts), [`run-history.service.ts`](../../server/src/workflows/history/run-history.service.ts), [`run-retention.service.ts`](../../server/src/workflows/history/run-retention.service.ts).
