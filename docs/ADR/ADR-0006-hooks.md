# ADR-0006 : Hooks, détection et déduplication des événements

- Statut : Accepté
- Date : 2026-12-14

## Contexte

Un hook détecte les Actions et lance le workflow correspondant sans qu'aucun client soit ouvert. Le sujet impose qu'une même occurrence ne soit jamais traitée indéfiniment comme un nouvel événement, et demande de documenter comment les événements sont identifiés, planifiés et persistés. Le schéma (`hooks`, `hook_events`, [ADR-0002](ADR-0002-db-schema.md)) prévoit déjà un curseur par hook et une contrainte `UNIQUE(hookId, externalEventId)`, validée sous concurrence par POC-2.

## Options envisagées

- **Planification** : une boucle `setTimeout` dans le serveur, ou `@nestjs/schedule`. La librairie est plus déclarative, mais ajoute une dépendance pour un besoin couvert en quelques lignes.
- **Déduplication** : lire puis insérer (le témoin de POC-2 montre des doublons sous concurrence, écarté), ou laisser la base trancher avec la contrainte d'unicité.
- **Crash entre l'enregistrement d'un événement et son exécution** : au plus une fois (l'événement est perdu), ou au moins une fois (stocker le payload et reprendre les événements sans run). La reprise relève de ENG-RETRY, qui n'est pas une feature retenue.
- **Erreur d'un poll** : colonne `lastError` sur le hook, ou journalisation.

## Décision

**Planification.** Une boucle `setTimeout` démarre avec le serveur et fait un tour toutes les 30 s (`HOOK_POLL_INTERVAL_MS`, `0` désactive les hooks). Le tour suivant ne part qu'à la fin du précédent : deux tours ne se chevauchent jamais. Chaque tour interroge le trigger de chaque workflow activé ; la ligne `hooks` est créée au premier passage.

**Détection.** Chaque Action implémente `poll(params, context)`, qui renvoie `{ events: [{ id, payload }], cursor }` (voir [`docs/services.md`](../services.md)). Le hook ne connaît aucun service : il appelle `pollAction` du catalogue, avec le curseur précédent, l'heure courante, un signal de timeout (30 s) et le token OAuth si le service en demande un.

**Identification.** L'`id` d'un événement est l'identifiant stable de l'occurrence chez le service : id du mail, de l'issue, ou créneau horaire pour le Timer (`daily:09:00:Europe/Paris:2026-12-14`). La même occurrence donne toujours le même id.

**Déduplication.** Chaque événement est inséré dans `hook_events`. Si la contrainte `UNIQUE(hookId, externalEventId)` le refuse (erreur Prisma `P2002`), l'événement a déjà été vu et rien n'est exécuté. C'est la base qui tranche, pas une lecture préalable.

| Cas | Comportement |
|---|---|
| Premier poll d'un hook | Le curseur est enregistré, rien n'est exécuté |
| Nouvel événement | Inséré, puis le workflow est exécuté avec son payload |
| Événement déjà vu | Refusé par la base, rien n'est exécuté |
| Poll en erreur (paramètres, API, compte à reconnecter) | Journalisé ; le curseur ne bouge pas ; les autres hooks continuent |
| Workflow mis en pause par son propriétaire | Pas de poll ; repart de maintenant à la réactivation, par l'interrupteur ou en modifiant le workflow |
| Service désactivé par un admin, sur le trigger ou une réaction | Pas de poll ; repart de maintenant à la réactivation ([ADR-0010](ADR-0010-administration.md)) |
| Utilisateur désactivé par un admin | Pas de poll ; repart de maintenant à la réactivation |
| Crash entre l'insertion et l'exécution | L'événement est perdu (au plus une fois) |

## Conséquences

- Un même événement ne déclenche jamais deux exécutions, même si le service le renvoie à chaque poll ; c'est garanti par la base et vérifié par les tests et par POC-2.
- Ajouter un trigger ne modifie pas le hook : il suffit d'écrire son `poll`.
- Au plus une fois : un crash au mauvais moment perd un événement. Le payload n'est pas stocké dans `hook_events`, ce qui évite aussi d'y garder des données personnelles.
- Les erreurs de poll ne sont visibles que dans les logs du serveur, pas encore par l'utilisateur.
- Une seule instance du serveur : avec plusieurs instances, la base empêche toujours le doublon d'événement, mais les pollers interrogeraient les mêmes services en double. L'exécution distribuée relève de ENG-ASYNC, non retenue.
- Les hooks sont interrogés l'un après l'autre : un service lent retarde les suivants, dans la limite du timeout de 30 s.
- Implémentation : [`hook-poller.service.ts`](../../server/src/workflows/hooks/hook-poller.service.ts), [`timer.service.ts`](../../server/src/services/timer/timer.service.ts).
