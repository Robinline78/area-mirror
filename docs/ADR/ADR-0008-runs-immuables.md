# ADR-0008 : Un run terminé n'est jamais réécrit

- Statut : Accepté
- Date : 2026-12-14

## Contexte

SYS-OBS demande qu'une exécution terminée ne soit jamais réécrite, et qu'on explique comment c'est garanti. L'historique, les métriques et les vues web lisent tous `workflow_runs` ([ADR-0007](ADR-0007-historique-executions.md)). Or supprimer un workflow effaçait ses runs (`ON DELETE CASCADE`), et seul le code de l'exécuteur évitait de modifier un run terminé.

## Options envisagées

- **Runs d'un workflow supprimé** : soft delete du workflow (chaque requête doit filtrer les supprimés), ou `SET NULL` avec une copie de `userId` et `workflowName` dans le run. Retenu : le run se suffit à lui-même.
- **Garantie** : dans le code seulement (contournable par une écriture directe en base), droits PostgreSQL (ne distinguent pas un run en cours d'un run terminé), ou trigger. Retenu : le trigger, appliqué par la base quel que soit le code qui écrit.

## Décision

- **Un run est terminé quand `finishedAt` est renseigné.** Un `CHECK` l'impose : `RUNNING` et `SUSPENDED` n'en ont pas, les statuts finaux en ont un.
- **`workflow_runs_freeze_finished`** refuse tout `UPDATE` ou `DELETE` d'un run terminé. Seule exception : `workflowId` ou `eventId` qui passent à `NULL` quand leur cible est supprimée. Le reste de la ligne est comparé en entier (`to_jsonb`), ce qui protège aussi les colonnes ajoutées plus tard.
- **`run_steps_freeze_finished_run`** refuse d'ajouter ou de modifier un nœud d'un run terminé. La suppression reste permise pour la rétention de 7 jours.
- **`userId` en `ON DELETE RESTRICT`** : supprimer un compte qui a des runs devra décider explicitement de leur sort.

Migration : [`20261214175544_run_immutability`](../../server/prisma/migrations/20261214175544_run_immutability/migration.sql). Prisma ne connaît ni les triggers ni les `CHECK` : ils n'existent que dans cette migration.

## Conséquences

- Supprimer un workflow garde ses runs, donc les compteurs de SYS-OBS ne reculent jamais.
- La purge des nœuds après 7 jours ne réécrit pas le run : le statut, la durée et l'erreur restent.
- Corriger un run terminé exige une migration qui désactive le trigger : l'opération est visible dans git.

## Runs interrompus (ajout du 27-12-2026)

Un arrêt du serveur pendant un run, ou une panne de la base à sa fin, laissait le run en `RUNNING` pour toujours : ni terminé, ni compté comme un échec.

- **Au démarrage, avant les hooks, les runs `RUNNING` passent en `FAILED`** avec « Interrupted by a server restart ». `SUSPENDED` est exclu : une revue humaine doit survivre à un redémarrage.
- **`finishedAt` est la dernière activité connue du run**, pas la date du redémarrage : le temps d'arrêt fausserait la durée, et un run terminé ne se corrige plus.
- Reprendre le run au nœud interrompu a été écarté : sa réaction a pu avoir lieu, et rien ne protège d'un doublon (ENG-RETRY n'est pas retenue).
- Limite : cela suppose un seul serveur. Avec plusieurs, un démarrage fermerait les runs en cours des autres. Et tant que le serveur ne redémarre pas, un run touché par une panne de la base reste `RUNNING`.

Implémentation : [`run-recovery.service.ts`](../../server/src/workflows/history/run-recovery.service.ts).
