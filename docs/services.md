# Ajouter un service au catalogue AREA

Chaque service déclare ses Actions (événements détectés par un hook) et ses
REActions (opérations exécutées par AREA) dans un `ServiceDefinition`. Les types
sont globaux et préfixés par l'identifiant du service, par exemple
`echo.message_received`.

Une action et une réaction déclarent leur nom, leurs paramètres typés et les
clés qu'elles publient. Les réactions ajoutent une fonction `run` qui reçoit
des paramètres déjà validés et renvoie un objet dont les clés doivent être
déclarées dans `outputs`.

## Ajouter un connecteur

1. Créer une définition dans `server/src/services/examples/` (voir
   [`echo.service.ts`](../server/src/services/examples/echo.service.ts)).
2. Déclarer ses actions et réactions, les paramètres requis et facultatifs,
   leurs types (`string`, `number`, `boolean`, `object`) et les sorties
   accessibles aux nœuds suivants.
3. Implémenter `run` pour chaque réaction. Cette fonction doit gérer l'appel au
   service externe et renvoyer uniquement les sorties annoncées.
4. Ajouter la définition à la liste passée au `ServiceCatalog` dans
   [`services.module.ts`](../server/src/services/services.module.ts).
5. Ajouter des tests de validation, d'exécution et de clés publiées.

Le catalogue stocke les types dans une `Map`, sait distinguer les triggers
(`actions`) des réactions et fournit `outputsOf(type)`,
`validateParams(type, params)` et `runReaction(type, params)`. Le moteur peut
consommer cette interface sans importer ni modifier le code des connecteurs.

Ce catalogue constitue le socle des futures descriptions machine-lisibles
`about.json` et du HOWTOCONTRIBUTE. Il ne fait pas encore l'authentification
OAuth d'un service externe ni la détection effective de ses événements.
