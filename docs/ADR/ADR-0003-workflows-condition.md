# ADR-0003 : Évaluation du nœud condition

- Statut : Proposé
- Date : 2026-12-12

## Contexte

Un nœud condition compare deux valeurs et envoie l'exécution dans la branche `THEN` ou `ELSE` (voir [ADR-0002](ADR-0002-db-schema.md)). Le sujet impose que la substitution des key paths n'évalue jamais de code fourni par l'utilisateur, et que les valeurs manquantes soient traitées de façon déterministe et documentée. Les valeurs publiées par les nœuds n'ont pas toutes le même type : un montant peut arriver en texte (`"742"`) ou en nombre (`742`).

## Options envisagées

- **Liste fermée d'opérateurs**, choisie dans le builder. Le serveur fait un `switch` sur le nom de l'opérateur.
- Expression libre (`amount > 500`) évaluée par le serveur. Plus souple, mais c'est exécuter du texte de l'utilisateur, ce que le sujet interdit. Écarté.
- Valeur manquante qui fait échouer l'exécution. Plus strict, mais un champ optionnel absent (pièce jointe, libellé) arrêterait des workflows valides. Écarté au profit d'une règle fixe.

## Décision

Opérateurs : `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `contains`, `not_contains`, `is_empty`, `is_not_empty`.

| Cas | Règle |
|---|---|
| Texte comparé à un nombre (`eq` … `lte`) | Le texte est converti en nombre |
| Comparaison d'ordre (`gt`, `gte`, `lt`, `lte`) impossible (`"abc"`) | Faux |
| `contains`, `not_contains` | Les nombres sont convertis en texte
| Valeur manquante (`null`, absente) | `is_empty` est vrai, tous les autres opérateurs sont faux
| Branche choisie vide | L'exécution se termine en `SUCCEEDED` |

## Conséquences

- Aucune entrée utilisateur n'est interprétée comme du code : l'opérateur est un nom pris dans une liste.
- Une valeur manquante envoie toujours vers `ELSE` (sauf `is_empty`) : le comportement est prévisible, mais une erreur de donnée en amont peut passer inaperçue. L'historique d'exécution (`run_steps`) garde les valeurs comparées pour le diagnostic.
- Ajouter un opérateur demande une modification du serveur et du builder.
- Implémentation : [`server/src/workflows/engine/condition.ts`](../../server/src/workflows/engine/condition.ts).
