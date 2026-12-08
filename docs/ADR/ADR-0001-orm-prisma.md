# ADR-0001 : Prisma comme ORM du serveur

- Statut : Proposé
- Date : 2026-12-08

## Contexte

Le serveur AREA est développé avec NestJS et stocke ses données dans PostgreSQL. Il lui faut un ORM typé, avec des migrations versionnées. L'équipe n'a qu'une légère connaissance de PostgreSQL, et certains membres ont déjà utilisé Prisma. Détail de la comparaison : [étude ORM](../etude-orm.md).

## Options envisagées

- Prisma : prise en main facile, types générés, migrations guidées, mais un client à régénérer et du SQL à la main pour certaines fonctions de PostgreSQL.
- Drizzle : léger et proche du SQL, mais demande d'être à l'aise en SQL et sa version 1.0 n'est pas encore stable.
- TypeORM : intégration ancienne avec NestJS, mais typage moins strict.

## Décision

Le serveur utilise Prisma, en version stable (majeure 7).

## Conséquences

- Prise en main rapide : les membres qui connaissent Prisma peuvent aider les autres.
- Le client Prisma doit être régénéré après chaque changement de schéma, y compris dans la CI et le build Docker.
- Les contraintes `CHECK` et la protection de l'historique des exécutions (SYS-OBS) sont écrites en SQL dans les migrations.
- Les requêtes en SQL brut (`$queryRaw`) sont toujours paramétrées, jamais construites par concaténation.
