# Étude comparative : ORM

Gabriel Witkiewicz, 2026-12-08

Milestone 2 (MVP). Statut : Proposé.

---

## Objectif

Choisir l'ORM du serveur AREA, avec **NestJS** (voir [étude backend](backend-benchmark.md)) et **PostgreSQL** (voir [étude persistance](etude-persistance.md)). Trois candidats : Prisma, TypeORM et Drizzle.

## Critères

- **Prise en main** : l'équipe n'a qu'une légère connaissance de PostgreSQL, et certains membres ont déjà utilisé Prisma.
- **Typage** : détecter les erreurs de requête à la compilation.
- **Migrations** : faire évoluer le schéma de façon versionnée.
- **Intégration NestJS**.
- **Stabilité** de la version utilisée.
- **Accès aux fonctions de PostgreSQL** dont le modèle a besoin (`JSONB`, `ON CONFLICT`, `CHECK`).

## Comparaison

| | Prisma (7) | TypeORM (1.0) | Drizzle (0.45) |
|---|---|---|---|
| Principe | Schéma dédié, client généré | Classes et décorateurs | Schéma en TypeScript, requêtes proches du SQL |
| Prise en main | Facile, déjà connu dans l'équipe | Moyenne | Demande d'être à l'aise en SQL |
| Typage | Strict | Moins strict | Strict |
| Migrations | Générées et guidées | Générées, à relire | Générées par `drizzle-kit` |
| NestJS | [Recette officielle](https://docs.nestjs.com/recipes/prisma) | [Package `@nestjs/typeorm`](https://docs.nestjs.com/techniques/sql) | [Package `@nestjs/drizzle`](https://docs.nestjs.com/techniques/sql) |

### Prisma

- **Avantages** : prise en main rapide, schéma lisible, types générés, migrations guidées. La [version 7](https://www.prisma.io/blog/announcing-prisma-orm-7-0-0) a supprimé le moteur Rust, ce qui réduit son poids.
- **Inconvénients** : un client à régénérer après chaque changement de schéma, et certaines fonctions de PostgreSQL demandent du SQL écrit à la main.

### TypeORM

- **Avantages** : intégration ancienne avec NestJS, style à décorateurs cohérent avec le framework.
- **Inconvénients** : typage moins strict. La [version 1.0](https://typeorm.io/docs/releases/1.0/upgrading-from-0.3/) a changé des usages de la 0.3, donc une partie des exemples en ligne est périmée.

### Drizzle

- **Avantages** : léger, proche du SQL, pas de client à générer, bon accès aux fonctions de PostgreSQL.
- **Inconvénients** : demande une bonne maîtrise de SQL. La version stable est en 0.45 et la [1.0 est encore en release candidate](https://github.com/drizzle-team/drizzle-orm/releases) : une montée de version est à prévoir.

## Décision

**Prisma**, en version stable (majeure 7).

- C'est le choix le plus accessible pour une équipe qui connaît peu PostgreSQL.
- L'expérience de certains membres réduit le temps d'apprentissage et permet d'aider les autres.
- Le typage et les migrations guidées limitent les erreurs sur le schéma.

Drizzle était l'alternative envisagée pour sa légèreté. Mais cet avantage, pèse moins pour un projet de cette taille, que la prise en main. TypeORM n'apporte pas d'avantage décisif sur les deux autres.


## Compromis acceptés

- Les contraintes `CHECK` et la protection de l'historique des exécutions (SYS-OBS : droits ou trigger) seront écrites en SQL dans les migrations.
- Quelques requêtes pourront passer par `$queryRaw`, toujours avec des paramètres, jamais par concaténation.

## Limites de l'étude

Aucun PoC ni mesure de performance : la comparaison repose sur la documentation et sur l'expérience de l'équipe.
