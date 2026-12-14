# ADR-0005 : Nœud condition, key paths et validation des workflows

- Statut : Accepté
- Date : 2026-12-12

## Contexte

Un nœud condition compare deux valeurs et envoie l'exécution dans la branche `THEN` ou `ELSE` (voir [ADR-0002](ADR-0002-db-schema.md)). Le sujet impose que la substitution des key paths n'évalue jamais de code fourni par l'utilisateur, et que les valeurs manquantes soient traitées de façon déterministe et documentée. Les valeurs publiées par les nœuds n'ont pas toutes le même type : un montant peut arriver en texte (`"742"`) ou en nombre (`742`). Enfin, la structure d'un workflow et ses références de données doivent être vérifiées à l'enregistrement, et il faut décider si une branche vide est valide.

## Options envisagées

- **Liste fermée d'opérateurs**, choisie dans le builder. Le serveur fait un `switch` sur le nom de l'opérateur.
- Expression libre (`amount > 500`) évaluée par le serveur. Plus souple, mais c'est exécuter du texte de l'utilisateur, ce que le sujet interdit. Écarté.
- Valeur manquante qui fait échouer l'exécution. Plus strict, mais un champ optionnel absent (pièce jointe, libellé) arrêterait des workflows valides. Écarté au profit d'une règle fixe.
- Moteur de template (Handlebars, Mustache) pour les key paths. Ses helpers et sa logique dépassent le besoin, qui est de remplacer des données. Écarté au profit d'un remplacement simple.
- Validation à l'exécution seulement. Une erreur de structure ou une référence cassée ne serait découverte qu'au premier déclenchement. Écarté : le workflow est refusé dès l'enregistrement.

## Décision

Opérateurs : `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `contains`, `not_contains`, `is_empty`, `is_not_empty`.

| Cas | Règle |
|---|---|
| Texte comparé à un nombre (`eq` … `lte`) | Le texte est converti en nombre |
| Comparaison d'ordre (`gt`, `gte`, `lt`, `lte`) impossible (`"abc"`) | Faux |
| `contains`, `not_contains` | Les nombres sont convertis en texte
| Valeur manquante (`null`, absente) | `is_empty` est vrai, tous les autres opérateurs sont faux
| Branche choisie vide | L'exécution se termine en `SUCCEEDED` |

### Substitution des key paths

Un paramètre peut contenir des chemins vers les sorties des nœuds précédents : `{{ trigger.subject }}`, `{{ node_2.url }}`.

| Cas | Règle |
|---|---|
| Paramètre réduit à un seul chemin (`"{{ trigger.amount }}"`) | La valeur garde son type (nombre, liste…) |
| Chemin au milieu d'un texte | La valeur est convertie en texte, les objets en JSON |
| Valeur manquante, paramètre réduit à un seul chemin | Valeur absente : la condition la traite comme manquante |
| Valeur manquante ou `null` au milieu d'un texte | Texte vide |
| Propriété héritée (`__proto__`, `constructor`) | Traitée comme manquante |

Le remplacement se fait en un seul passage : une valeur insérée n'est jamais relue, donc `{{ … }}` ou `${…}` dans une donnée reste du texte. Rien entre les accolades n'est évalué : `{{ 1 + 1 }}` est un chemin inconnu.

### Validation à l'enregistrement

Le serveur refuse l'enregistrement et renvoie toutes les erreurs à la fois si une de ces règles n'est pas respectée. L'API des workflows appelle cette validation à chaque création et modification, et répond 400. Les types, leur rôle, leurs paramètres et leurs sorties viennent du catalogue des services ([`docs/services.md`](../services.md)).

| Règle | Détail |
|---|---|
| Un seul trigger | Exactement un, premier nœud de `MAIN` |
| Au plus une condition, non imbriquée | Dans `MAIN`, jamais dans `THEN` ou `ELSE` |
| Les branches ne fusionnent pas | La condition est le dernier nœud de `MAIN` : rien ne peut s'exécuter après `THEN` et `ELSE` |
| Pas de branche sans condition | `THEN` et `ELSE` n'existent que s'il y a une condition |
| Positions et clés | Positions de 0 à n−1 sans trou dans chaque branche, clés uniques |
| Type du nœud | Le type existe dans le catalogue et a le bon rôle : un trigger pour le nœud `TRIGGER`, une réaction pour un nœud `REACTION` (règle `wrong_kind`) |
| Paramètres | Les paramètres obligatoires sont présents, aucun paramètre inconnu, les types sont respectés. Une valeur qui contient un `{{ }}` n'est vérifiée qu'à l'exécution, après substitution |
| Références `{{ noeud.cle }}` | Le nœud cité s'exécute avant : `MAIN` avant lui, ou tout `MAIN` puis sa propre branche avant lui. `THEN` et `ELSE` ne se citent jamais. La clé fait partie des sorties déclarées par le nœud cité ; une condition n'en déclare aucune |

**Branches vides**

| Cas | Valide ? |
|---|---|
| `MAIN` sans aucun nœud après le trigger | Non : le workflow ne ferait rien |
| `THEN` vide ou `ELSE` vide | Oui : « si … alors X, sinon rien », ou l'inverse |
| `THEN` et `ELSE` tous les deux vides | Non : la condition ne servirait à rien |

## Conséquences

- Aucune entrée utilisateur n'est interprétée comme du code : l'opérateur est un nom pris dans une liste, et un key path est seulement lu dans les sorties des nœuds.
- Une valeur manquante envoie toujours vers `ELSE` (sauf `is_empty`) : le comportement est prévisible, mais une erreur de donnée en amont peut passer inaperçue. L'historique d'exécution (`run_steps`) garde la forme des valeurs comparées (`number`, `absent`…) pour le diagnostic, jamais les valeurs elles-mêmes ([ADR-0007](ADR-0007-historique-executions.md)).
- Une faute de frappe dans un chemin est refusée à l'enregistrement. Elle donnerait sinon une valeur vide à l'exécution.
- La validation dépend du catalogue : sorties, rôle et paramètres de chaque type de nœud. Seules une liste ou une valeur attendue venant du catalogue sont acceptées, pour qu'une propriété héritée (`toString`) ne passe pas pour un type connu.
- Ajouter un opérateur demande une modification du serveur et du builder.
- Implémentation : [`condition.ts`](../../server/src/workflows/engine/condition.ts), [`keypath.ts`](../../server/src/workflows/engine/keypath.ts), [`saveValidation.ts`](../../server/src/workflows/engine/saveValidation.ts).
