# ADR-0007 : Historique des exécutions et données personnelles

- Statut : Accepté
- Date : 2026-12-14

## Contexte

Chaque exécution est enregistrée (`workflow_runs`, `run_steps`) pour que les clients montrent ce qu'un workflow a fait et pour SYS-OBS. Mais les valeurs qui traversent un workflow viennent des services connectés : sujet et expéditeur d'un mail, contenu d'une issue d'un projet pro. Stockées telles quelles, elles feraient de la base une copie des données personnelles de chaque utilisateur, exposée en cas de fuite. Il faut garder assez pour diagnostiquer, sans garder le contenu.

## Options envisagées

- **Tout stocker en clair.** Diagnostic complet, mais la base copie les données personnelles. Écarté.
- **Chiffrer l'historique.** Avec le mot de passe : impossible, les workflows tournent sans l'utilisateur et seul le hash est gardé. Avec une clé publique : pas de mot de passe pour les comptes OIDC, historique perdu avec un mot de passe oublié, illisible pour SYS-OBS. Surtout, les tokens OAuth sont en clair ([ADR-0002](ADR-0002-db-schema.md)) : une fuite donne accès à tous les mails, pas seulement à ceux passés par un workflow. Chiffrer l'historique protégerait le mauvais endroit. Écarté ; si on chiffre un jour, on commence par les tokens (SEC-CRYPTO, non retenue).
- **Une table de résumé séparée, gardée plus longtemps.** Ferait deux sources d'exécutions à garder cohérentes, alors que SYS-OBS demande une source unique. Écarté.
- **Garder la forme des valeurs, et seulement pour un temps limité.** Retenu.

## Décision

**La forme plutôt que le contenu**, appliquée par l'exécuteur au moment d'écrire : la valeur complète ne passe jamais par la base. Le contexte d'exécution reste complet en mémoire, et les nœuds suivants reçoivent les vraies valeurs.

| Step | `input` | `output` |
|---|---|---|
| Trigger | — | forme de chaque clé du payload |
| Réaction | paramètres **avant substitution**, et forme de chaque valeur injectée | forme de chaque clé |
| Condition | paramètres avant substitution, et forme de `left` et `right` | `{ result, branch }` tel quel |

Formes : `string(42)`, `number`, `boolean`, `null`, `absent`, `list(3)`, `object`. On voit ainsi qu'une condition est partie en `ELSE` parce que `amount` était `absent`, sans voir le mail.

**Quelques valeurs gardées, déclarées par le catalogue.** Une action ou une réaction peut lister dans `recordedOutputs` les sorties sans donnée personnelle (identifiants, dates, statuts) gardées telles quelles. Par défaut, aucune : un connecteur qui ne déclare rien n'a que des formes. Le Timer déclare ses trois sorties (date et heure).

**7 jours de détail, des runs gardés.** Toutes les heures, le détail des nœuds (`run_steps`) des runs terminés depuis plus de `RUN_RETENTION_DAYS` jours (7 par défaut) est supprimé. Les runs eux-mêmes (statut, dates, message d'erreur) ne sont jamais modifiés ni supprimés : ils restent la source unique de l'historique et des métriques. Un run sans détail est rendu avec `stepsPurged: true`.

**Lecture par utilisateur.** `RunHistory` liste les runs d'un workflow et rend un run avec ses nœuds (résultat, durée, erreur). Un run d'un autre utilisateur est introuvable, pour ne pas révéler qu'il existe. L'API HTTP est exposée par #42.

## Conséquences

- La base ne contient ni le contenu des mails ni celui des projets ; les tests vérifient qu'une valeur d'un événement n'apparaît nulle part dans `run_steps`.
- Le diagnostic reste possible (chemin suivi, statuts, durées, types et présence des valeurs), mais pas la valeur exacte qui a fait échouer une réaction.
- Les paramètres avant substitution sont stockés : c'est la définition du workflow, déjà en base dans `workflow_nodes`. Une valeur fixe saisie par l'utilisateur (une adresse de destinataire) y apparaît donc.
- Le message d'erreur d'un run est gardé : il est limité à 500 caractères et ne contient jamais l'objet d'erreur, mais un service pourrait y citer une donnée.
- Au-delà de 7 jours, on sait combien un workflow a tourné et échoué, mais plus quel nœud a échoué.
- **AI-REVIEW** (#87) : un run `SUSPENDED` aura besoin de son contexte complet pendant la review, et la personne qui valide devra voir les vraies valeurs. Ce contexte sera stocké à part et supprimé dès que le run est validé ou refusé. Un run `RUNNING` ou `SUSPENDED` n'est jamais purgé.
- Implémentation : [`minimize.ts`](../../server/src/workflows/engine/minimize.ts), [`run-history.service.ts`](../../server/src/workflows/history/run-history.service.ts), [`run-retention.service.ts`](../../server/src/workflows/history/run-retention.service.ts).
