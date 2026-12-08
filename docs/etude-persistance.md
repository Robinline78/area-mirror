# Étude technologique : persistance

| | |
|---|---|
| Livrable | Milestone 1 (Plan), document de sélection technologique « persistance » |
| Statut | Choix retenu, appuyé par les POC du 2026-11-30 |
| Date | 2026-11-30 |
| Auteur(s) | Gabriel Witkiewicz |

> Ce document compare plusieurs moteurs de stockage pour AREA et propose un choix.
> Les affirmations marquées **[POC-n]** ont été vérifiées par le code exploratoire
> du dossier [`poc/persistence/`](../poc/persistence/). Les résultats, y compris
> ceux qui contredisent nos hypothèses de départ, sont en section 9. Tout se
> rejoue avec `poc/persistence/run.sh`.

---

## 1. Objectif

Choisir le système de persistance principal du serveur d'application AREA :
où vivent les comptes, les identités externes, les jetons délégués, les
workflows, l'état des hooks et l'historique des exécutions.

Le sujet ne demande pas la base « la plus rapide ». Il demande un choix
justifié par les besoins du produit, comparé à des alternatives réelles, avec
la sécurité parmi les critères, et appuyé par une preuve pratique.

---

## 2. Ce que la persistance doit stocker

Inventaire déduit du sujet (common base). Il sert de base au modèle de données
et aux critères de la section 4.

| Donnée | Nature | Contraintes particulières |
|---|---|---|
| Utilisateurs locaux | Relationnelle | Unicité de l'email ou du nom, mot de passe haché, état « confirmé » |
| Identités externes (OIDC) | Relationnelle, liée à un utilisateur | Unicité du couple (fournisseur, `sub`), une identité appartient à un seul utilisateur |
| Abonnements aux services | Relationnelle | Un utilisateur s'abonne à N services |
| Jetons délégués (OAuth 2.0) | Secrets, liés à un abonnement | Confidentialité, rafraîchissement, révocation, expiration |
| Catalogue services / actions / réactions | Déclaré par le code serveur | Exposé via l'endpoint de découverte, pas forcément en base |
| Workflows | Relationnelle + paramètres variables | Un déclencheur, N réactions, au plus une condition, deux branches |
| Nœuds et paramètres | Structure variable selon le type de nœud | Clés publiées déclarées, références `{{ node.key }}` validées à l'enregistrement |
| État des hooks | Relationnelle | Ne jamais traiter deux fois le même événement, curseur de polling |
| Exécutions (runs) | Append-only, volumineuse | Horodatage, statut, entrées/sorties par nœud |
| Travaux en attente | File de messages | Pas de perte, pas de double traitement (selon les features retenues) |

**Constat principal** : le cœur du modèle est fortement relié (utilisateur →
identités → abonnements → jetons → workflows → nœuds → exécutions), avec une
seule zone à structure variable, les paramètres et sorties des nœuds.

---

## 3. Exigences issues du sujet

Chaque exigence est rattachée à sa source pour qu'un évaluateur puisse la
retrouver.

### 3.1 Common base

| # | Exigence | Source (`area-project.pdf`) | Conséquence pour la persistance |
|---|---|---|---|
| E1 | Lier les identités externes aux utilisateurs locaux et documenter le cycle de vie des jetons délégués | Authentication and delegated access | Clés étrangères, contraintes d'unicité, colonnes d'expiration |
| E2 | Les hooks ne doivent pas traiter indéfiniment la même occurrence comme un nouvel événement ; l'identification et la persistance des événements sont à défendre | Hooks | Déduplication garantie même avec plusieurs processus concurrents |
| E3 | Validité structurelle vérifiée à l'enregistrement ; pas de « 4 » comme maximum structurel | Workflows | Nombre de nœuds non borné par le schéma, transactions pour enregistrer un workflow entier ou rien |
| E4 | Chaque type de nœud déclare ses clés publiées | Data between nodes | Paramètres et sorties de forme variable |
| E5 | Construction reproductible avec Docker Compose | Reproducible construction | Image officielle, initialisation scriptable |
| E6 | Justifier les choix de persistance et de structures de données | Milestone 3 | Modèle explicable, pas de « magie » |
| E7 | Tests unitaires et fonctionnels en CI | Milestones 2 et 3 | Base démarrable rapidement en CI |

### 3.2 Features additionnelles qui dépendent fortement de la persistance

La sélection n'est pas encore figée. Ces features sont listées parce qu'elles
pèsent sur le choix si elles sont retenues.

| Feature | Ce qu'elle demande à la base |
|---|---|
| SEC-CRYPTO | Jetons tiers chiffrés au repos, dump lisible en chiffré seulement, clé hors de la base |
| SEC-GDPR | Suppression de compte sans données résiduelles, export, rétention des exécutions appliquée techniquement |
| SYS-BACKUP | Sauvegardes horodatées planifiées, restauration par une seule commande |
| SYS-HEALTH | Sonde de santé de la base bornée à moins d'une seconde |
| SYS-OBS | Historique des exécutions jamais réécrit, agrégats (nombre de runs, taux d'échec, durée) |
| ENG-ASYNC | File de travaux durable, worker arrêté puis relancé sans perte |
| ENG-RETRY | Dead letter store, idempotence des réactions à effet de bord |
| AI-REVIEW | Run suspendu qui survit au redémarrage du serveur |
| ENG-ADMIN | Journal d'audit des actions d'administration |

---

## 4. Critères d'évaluation

Chaque critère est noté de 1 (mauvais) à 5 (excellent) pour chaque option.
Le poids reflète l'importance pour AREA, pas une importance générale.

| Code | Critère | Poids | Pourquoi ce poids |
|---|---|---|---|
| C1 | Intégrité relationnelle (clés étrangères, unicité, transactions multi-objets) | 3 | Modèle très relié (section 2), E1, E3 |
| C2 | Souplesse pour les données de forme variable | 2 | E4, mais limitée aux paramètres et sorties de nœuds |
| C3 | Concurrence : plusieurs écrivains, déduplication, file de travaux | 3 | E2, ENG-ASYNC, ENG-RETRY |
| C4 | Sécurité (authentification, droits fins, chiffrement, TLS, isolement des données) | 3 | Exigé explicitement par le sujet, jetons OAuth stockés |
| C5 | Exploitation (Docker, sauvegarde/restauration, sonde de santé, CI) | 2 | E5, E7, SYS-BACKUP, SYS-HEALTH |
| C6 | Écosystème côté serveur (pilotes, ORM, outils de migration) | 2 | Doit fonctionner quel que soit le langage retenu dans l'étude back-end |
| C7 | Maîtrise par l'équipe et qualité de la documentation | 1 | Réduit le risque, mais ne doit pas dicter le choix seul |
| C8 | Licence et coût | 1 | Projet étudiant, pas d'édition payante |

Total des poids : 17. Score maximal : 85.

---

## 5. Options étudiées

### 5.1 PostgreSQL

SGBD relationnel open source (licence PostgreSQL, de type BSD).

- Transactions ACID, clés étrangères, contraintes `UNIQUE`, `CHECK`, index
  partiels.
- Type `JSONB` indexable (index GIN) pour les données de forme variable, dans
  la même transaction que les données relationnelles.
- `INSERT ... ON CONFLICT DO NOTHING` : déduplication atomique d'un événement
  sur une contrainte d'unicité.
- `SELECT ... FOR UPDATE SKIP LOCKED` : plusieurs workers prennent chacun un
  travail différent sans se bloquer.
- `LISTEN / NOTIFY` : réveil d'un worker sans polling serré.
- Sécurité : authentification `scram-sha-256`, rôles et privilèges par table et
  par colonne, Row-Level Security, TLS, extension `pgcrypto`.
- Exploitation : image Docker officielle, `pg_dump` / `pg_restore`,
  `pg_isready`.

### 5.2 MySQL / MariaDB

SGBD relationnel open source (GPL pour MySQL Community et MariaDB).

- Transactions ACID et clés étrangères avec InnoDB.
- Type `JSON` (MySQL) ou alias de texte validé (MariaDB). L'indexation passe par
  des colonnes générées, moins direct qu'un index GIN.
- `INSERT IGNORE` / `ON DUPLICATE KEY UPDATE` pour la déduplication.
- `SKIP LOCKED` disponible depuis MySQL 8.0 et MariaDB 10.6.
- Pas de Row-Level Security native.
- Image Docker officielle, `mysqldump`, outils de sauvegarde matures.

### 5.3 MongoDB

Base orientée documents (licence SSPL pour l'édition Community).

- Documents JSON (BSON) sans schéma imposé, validation optionnelle par
  `$jsonSchema`.
- Pas de clés étrangères : l'intégrité entre collections est à la charge du code.
- Transactions multi-documents disponibles, mais elles exigent un replica set,
  même en local.
- Index unique utilisable pour la déduplication d'événements.
- Pas d'équivalent direct de `SKIP LOCKED` : une file de travaux se construit avec
  `findOneAndUpdate` sur un champ de statut.
- Le chiffrement automatique au niveau des champs et le chiffrement au repos du
  moteur relèvent de l'édition Enterprise ou d'Atlas ; en Community, le
  chiffrement des jetons se fait côté application.

### 5.4 SQLite

Moteur relationnel embarqué, base stockée dans un fichier (domaine public).

- Transactions ACID, clés étrangères (à activer explicitement), JSON basique.
- Un seul écrivain à la fois, même en mode WAL.
- Pas de serveur réseau : le serveur d'application et un éventuel worker séparé
  (ENG-ASYNC) devraient partager un fichier via un volume, ce qui est fragile.
- Aucune gestion d'utilisateurs ni de droits : la sécurité repose entièrement
  sur les permissions du fichier.
- Très simple pour les tests et les prototypes.

### 5.5 Options écartées d'emblée

| Option | Raison de l'écarter comme base principale |
|---|---|
| Redis | Stockage clé-valeur en mémoire, persistance optionnelle, pas de modèle relationnel. Reste un **complément** possible (cache, file de travaux, limitation de débit pour SEC-AUTH). |
| Bases orientées graphe (Neo4j…) | Le workflow est un graphe, mais un graphe borné et presque linéaire (au plus une condition, pas de fusion). Une table de nœuds avec un ordre et une branche suffit. Le reste du modèle n'a rien d'un graphe. |
| Services managés propriétaires (Firestore, DynamoDB…) | Incompatibles avec une stack reproductible entièrement en Docker Compose. |

---

## 6. Comparaison détaillée

### C1 — Intégrité relationnelle

| PostgreSQL | MySQL / MariaDB | MongoDB | SQLite |
|---|---|---|---|
| Clés étrangères, `CHECK`, index uniques partiels, contraintes différables | Clés étrangères et unicité ; `CHECK` appliqué depuis MySQL 8.0.16 | Pas de clés étrangères ; suppression en cascade et unicité entre collections à coder | Clés étrangères désactivées par défaut, `PRAGMA foreign_keys=ON` à chaque connexion |
| **5** | **4** | **2** | **3** (révisé, voir POC-6) |

Exemple concret : avec des clés étrangères `ON DELETE CASCADE`, supprimer un
utilisateur supprime ses identités, abonnements, jetons, workflows, nœuds, hooks,
événements et exécutions dans la même transaction. **[POC-1]** C'est
directement utile pour SEC-GDPR. Avec MongoDB, il faut écrire et tester cette
cascade à la main.

Les règles structurelles du sujet sont aussi portées par le schéma : déclencheur
unique en tête de chaîne, au plus une condition, pas de condition dans une
branche, pas de maximum sur le nombre de réactions. **[POC-1]** La validation
applicative reste nécessaire (messages d'erreur lisibles, clés publiées), mais
la base sert de dernier rempart.

Révision après POC-6 : un workflow orphelin est accepté par MongoDB et par
SQLite dans sa configuration par défaut. Pour SQLite, le `PRAGMA foreign_keys`
est en plus **ignoré sans erreur** s'il est exécuté dans une transaction
ouverte, et notre premier POC est tombé dans ce piège. La note de SQLite passe
de 4 à 3.

### C2 — Données de forme variable

| PostgreSQL | MySQL / MariaDB | MongoDB | SQLite |
|---|---|---|---|
| `JSONB` binaire, opérateurs de requête, index GIN | `JSON` (MySQL), indexation par colonnes générées | Natif, c'est son modèle | Fonctions JSON, pas d'index dédié |
| **4** | **3** | **5** | **2** |

MongoDB est meilleur sur ce seul critère. Mais la variabilité est limitée aux
paramètres et sorties des nœuds : une colonne `JSONB` dans une base relationnelle
couvre ce besoin sans sacrifier C1. Sur 200 000 nœuds, retrouver ceux configurés
sur un dépôt GitHub donné prend 14 ms en parcours complet et 0,05 ms avec un
index GIN. **[POC-4]**

### C3 — Concurrence, déduplication, file de travaux

| PostgreSQL | MySQL / MariaDB | MongoDB | SQLite |
|---|---|---|---|
| MVCC, `ON CONFLICT`, `SKIP LOCKED`, `LISTEN/NOTIFY` | InnoDB, `INSERT IGNORE`, `SKIP LOCKED` | Index unique, `findOneAndUpdate` atomique | Un seul écrivain, verrou au niveau de la base |
| **5** | **4** | **4** (révisé, voir POC-6) | **2** (révisé, voir POC-6) |

- **Déduplication des hooks (E2)** : une contrainte
  `UNIQUE (hook_id, external_event_id)` et un
  `INSERT ... ON CONFLICT DO NOTHING` garantissent qu'un événement n'est
  enregistré qu'une fois, même si deux pollings concurrents le voient en même
  temps. La garantie est portée par la base, pas par le code. Avec 10 processus
  lancés en même temps sur le même événement, 100 fois de suite, il y a toujours
  exactement un gagnant. Sans la contrainte, l'approche naïve « SELECT puis
  INSERT » a enregistré 1000 lignes au lieu de 100. **[POC-2]**
- **File de travaux (ENG-ASYNC / ENG-RETRY)** : `SKIP LOCKED` permet d'avoir N
  workers sans double traitement et sans broker supplémentaire. Le sujet précise
  qu'ENG-RETRY ne doit pas exiger de broker : une table de travaux dans la base
  principale répond à cette contrainte. Avec 2000 travaux et 1 à 8 workers, il
  n'y a eu ni perte ni doublon. Un worker tué en plein traitement voit son
  travail repris. **[POC-3]**

**Révision après POC-6.** Nous pensions que ce critère départagerait le plus
les moteurs. La mesure dit autre chose : la déduplication est correcte et aussi
simple à écrire sur les trois moteurs testés (une contrainte d'unicité et une
instruction). MongoDB passe de 3 à 4. SQLite reste correct, mais son débit est
environ 5 fois plus faible que celui de PostgreSQL avec 10 processus : il passe
de 1 à 2. Ce critère ne suffit donc plus à écarter MongoDB. Ce qui l'écarte,
c'est C1 (intégrité) et C5 (transactions soumises à un replica set).

### C4 — Sécurité

| Aspect | PostgreSQL | MySQL / MariaDB | MongoDB (Community) | SQLite |
|---|---|---|---|---|
| Authentification | `scram-sha-256` | `caching_sha2_password` | SCRAM | Aucune |
| Droits fins | Par table, colonne, Row-Level Security | Par table et colonne, pas de RLS | Rôles par collection | Aucun |
| TLS client-serveur | Oui | Oui | Oui | Sans objet (pas de réseau) |
| Chiffrement des jetons | Côté application ou `pgcrypto` | Côté application ou fonctions `AES_*` | Côté application (le chiffrement automatique est en Enterprise/Atlas) | Côté application |
| Historique d'injections | Requêtes paramétrées standard | Requêtes paramétrées standard | Risque d'injection d'opérateurs (`$ne`, `$gt`) si les entrées JSON ne sont pas filtrées | Requêtes paramétrées standard |
| **Note** | **5** | **4** | **3** | **1** |

Décisions de sécurité indépendantes du moteur, valables pour toutes les options :

- les jetons OAuth sont chiffrés **côté application** en AES-256-GCM, la clé
  étant fournie par l'environnement et jamais stockée en base. Un `pg_dump`
  complet ne contient ni le jeton ni la clé. Un bit modifié en base, un chiffré
  recopié sur un autre abonnement ou une mauvaise clé sont tous refusés à la
  lecture. **[POC-5]** ;
- le serveur d'application se connecte avec un rôle sans droits d'administration
  (pas de `CREATE ROLE`, pas de `DROP DATABASE`) ;
- la base n'est exposée que sur le réseau interne de Docker Compose, sans port
  publié en production.

La Row-Level Security de PostgreSQL est un plus (isolation par utilisateur en
défense en profondeur), mais elle n'est pas indispensable : elle sera évaluée,
pas imposée.

### C5 — Exploitation

| PostgreSQL | MySQL / MariaDB | MongoDB | SQLite |
|---|---|---|---|
| Image officielle, `pg_dump`/`pg_restore`, `pg_isready`, scripts d'init `/docker-entrypoint-initdb.d` | Image officielle, `mysqldump`, `mysqladmin ping` | Image officielle, `mongodump`, mais replica set nécessaire pour les transactions | Aucun conteneur, copie de fichier ; partage entre conteneurs fragile |
| **5** | **5** | **3** | **2** |

Constaté sur MongoDB 8 : une transaction multi-documents sur une instance seule
est refusée (« Transaction numbers are only allowed on a replica set member or
mongos »). Enregistrer un workflow et ses nœuds de façon atomique imposerait
donc de configurer un replica set, même à un seul nœud. **[POC-6]**

Pour SYS-BACKUP, `pg_dump` produit une sauvegarde cohérente sans arrêter la base,
et `pg_restore` permet une restauration en une commande. Pour SYS-HEALTH, un
`SELECT 1` avec un `statement_timeout` court borne la sonde.

### C6 — Écosystème côté serveur

Les quatre moteurs ont des pilotes matures dans tous les langages envisagés pour
le back-end. Les ORM et outils de migration courants (Prisma, TypeORM, Drizzle,
SQLAlchemy/Alembic, GORM, Flyway, Liquibase…) prennent tous en charge PostgreSQL
et MySQL en priorité ; MongoDB a ses propres outils (Mongoose…).

| PostgreSQL | MySQL / MariaDB | MongoDB | SQLite |
|---|---|---|---|
| **5** | **5** | **4** | **4** |

Le choix de l'ORM et de l'outil de migration dépend du langage retenu dans
l'étude back-end ; il est traité dans ce document-là.

### C7 — Maîtrise par l'équipe


| PostgreSQL | MySQL / MariaDB | MongoDB | SQLite |
|---|---|---|---|
| **1** | **3** | **0** | **0** |

Ce critère n'a qu'un poids de 1 : le sujet demande de choisir contre nos
faiblesses plutôt que pour notre confort.

### C8 — Licence et coût

| PostgreSQL | MySQL / MariaDB | MongoDB | SQLite |
|---|---|---|---|
| Licence PostgreSQL (permissive) | GPL v2 | SSPL ; fonctions de sécurité avancées payantes | Domaine public |
| **5** | **4** | **3** | **5** |

---

## 7. Grille de synthèse

Notes de la section 6, multipliées par le poids, après les révisions issues des
POC (C1 SQLite, C3 MongoDB et SQLite).

| Critère | Poids | PostgreSQL | MySQL / MariaDB | MongoDB | SQLite |
|---|---|---|---|---|---|
| C1 Intégrité | 3 | 5 → 15 | 4 → 12 | 2 → 6 | 3 → 9 |
| C2 Souplesse | 2 | 4 → 8 | 3 → 6 | 5 → 10 | 2 → 4 |
| C3 Concurrence | 3 | 5 → 15 | 4 → 12 | 4 → 12 | 2 → 6 |
| C4 Sécurité | 3 | 5 → 15 | 4 → 12 | 3 → 9 | 1 → 3 |
| C5 Exploitation | 2 | 5 → 10 | 5 → 10 | 3 → 6 | 2 → 4 |
| C6 Écosystème | 2 | 5 → 10 | 5 → 10 | 4 → 8 | 4 → 8 |
| C7 Maîtrise | 1 | 1 → 1 | 3 → 3 | 0 → 0 | 0 → 0 |
| C8 Licence | 1 | 5 → 5 | 4 → 4 | 3 → 3 | 5 → 5 |
| **Total (/85)** | | **79** | **69** | **54** | **39** |

Avant les POC, les totaux (sans C7) étaient 78 / 66 / 51 / 39 : les révisions
resserrent l'écart avec MongoDB sans changer le classement.

Lecture de la grille :

- **SQLite** est éliminé par C4 et par l'absence de serveur : pas de droits, et
  un fichier à partager entre conteneurs. La performance n'est pas en cause :
  environ 2 000 insertions dédupliquées par seconde suffiraient à AREA.
  **[POC-6]** Il reste tentant pour les tests unitaires, mais tester sur un autre
  moteur qu'en production masquerait justement les différences de comportement
  (le piège du `PRAGMA` en est un exemple). Nous préférons un PostgreSQL éphémère
  en CI.
- **MongoDB** gagne sur la souplesse et fait aussi bien sur la déduplication,
  mais il perd sur l'intégrité, qui pèse plus lourd dans notre modèle. Ses
  transactions exigent un replica set, ce qui complique la stack Docker.
  **[POC-6]**
- **MySQL / MariaDB** est une alternative crédible, proche de PostgreSQL. L'écart
  vient du JSON moins pratique à indexer, de l'absence de Row-Level Security et
  d'outils de concurrence moins complets (`LISTEN/NOTIFY` n'existe pas).

---

## 8. Décision

**PostgreSQL**, image Docker officielle, version majeure stable courante, comme
unique base de données du produit.

Usages prévus :

| Besoin | Mécanisme PostgreSQL |
|---|---|
| Modèle relationnel (utilisateurs, identités, abonnements, workflows) | Tables, clés étrangères, contraintes |
| Paramètres et sorties de nœuds | Colonnes `JSONB` |
| Déduplication des événements de hooks | `UNIQUE` + `INSERT ... ON CONFLICT DO NOTHING` |
| File de travaux, retries, dead letters (si retenus) | Table de travaux + `SELECT ... FOR UPDATE SKIP LOCKED` |
| Historique des exécutions jamais réécrit (si SYS-OBS) | Droits `INSERT` seulement pour le rôle applicatif sur les runs terminés, ou trigger refusant `UPDATE` |
| Jetons OAuth | `BYTEA` contenant le chiffré produit côté application |
| Sauvegarde / restauration (si SYS-BACKUP) | `pg_dump` planifié, `pg_restore` |
| Sonde de santé (si SYS-HEALTH) | `SELECT 1` avec timeout |

### Compromis acceptés

- **Migrations de schéma obligatoires.** Chaque évolution du modèle passe par une
  migration versionnée. C'est plus lourd qu'avec MongoDB, mais c'est aussi ce qui
  rend le modèle documentable et vérifiable.
- **Pas de broker dédié au départ.** La file de travaux en base suffit à notre
  volume. Si ENG-ASYNC est retenue et qu'un broker devient justifié, ce sera une
  décision séparée (ADR).
- **Un seul point de défaillance.** Une seule instance PostgreSQL, sans
  réplication. Acceptable pour le périmètre du projet ; compensé par les
  sauvegardes si SYS-BACKUP est retenue.
- **Le JSONB n'est pas validé par la base.** La validation des paramètres de
  nœuds se fait dans le code serveur à l'enregistrement du workflow (E3, E4).
- **La file garantit « au moins une fois », pas « exactement une fois ».** Si un
  worker meurt après avoir appelé un service tiers mais avant de valider, le
  travail est repris et l'appel est rejoué. **[POC-3]** Les réactions à effet de
  bord devront donc porter une clé d'idempotence (sujet d'ENG-RETRY).
- **Le verrou est tenu pendant tout le traitement.** C'est simple et le verrou
  d'un processus mort est libéré en ~2 ms **[POC-3]**, mais une transaction
  reste ouverte pendant un appel tiers potentiellement lent. Si cela pose
  problème, on passera à un bail (`locked_until`) pris dans une transaction
  courte.

### Conditions de remise en cause

Le choix serait revu si un besoin qui n'apparaît pas aujourd'hui rendait la
souplesse du modèle document plus importante que l'intégrité, ou si le volume
d'écriture dépassait de loin ce que mesure POC-2. Tout changement sera
documenté avec sa raison et ses conséquences, comme le demande le sujet.

---

## 9. Preuves pratiques (POC)

Code, schéma et mode d'emploi : [`poc/persistence/`](../poc/persistence/README.md).
Rapports bruts : [`poc/persistence/results/`](../poc/persistence/results/).

```sh
cd poc/persistence
./run.sh        # démarre PostgreSQL 18 et MongoDB 8, lance les 6 POC (~1 min)
./run.sh 3      # un seul POC
./run.sh down   # arrête la stack et supprime ses données
```

Conditions de mesure : exécution du 2026-11-30, WSL2 sur 6 CPU et 27 Go de RAM,
PostgreSQL 18.7, MongoDB 8.3, SQLite 3.46, scripts Python 3.12. Tout tourne sur
la même machine, scripts et base compris. Les débits sont des ordres de
grandeur pour comparer les moteurs, pas des performances de production.

### 9.1 Résultats

| Id | Hypothèse | Protocole | Résultat | Verdict |
|---|---|---|---|---|
| POC-1 | Le modèle tient dans un schéma relationnel, sans maximum sur le nombre de nœuds | Workflows de 1, 6 (avec condition) et 50 réactions ; 7 cas invalides ; suppression d'un utilisateur | Les 3 workflows valides sont acceptés. Les 7 cas invalides sont refusés par une contrainte nommée, sans rien laisser en base (atomicité). Une identité OIDC ne peut pas être liée à deux comptes. La suppression d'un utilisateur vide les 9 tables liées. | Confirmée |
| POC-2 | La déduplication est garantie par la base sous concurrence | 10 processus × 100 événements identiques, synchronisés par barrière ; témoin naïf sans contrainte ; débit avec 5000 événements livrés 2 fois | Toujours exactement 1 gagnant et 100 lignes, 0 erreur. Le témoin naïf enregistre 1000 lignes au lieu de 100. Débit : 1 656 / 6 031 / 11 645 tentatives par seconde avec 1 / 5 / 10 processus, 5000 lignes à chaque fois. | Confirmée |
| POC-3 | La file en base ne perd ni ne double aucun travail | 2000 travaux (effet de 2 ms), 1, 4 et 8 workers ; puis un worker tué entre l'effet et le commit | 0 doublon, 0 perte, travail réparti également (8 workers : 1 432 travaux/s). Prise d'un travail : 0,18 ms en médiane, 0,33 ms au p95. Verrou du worker tué libéré en 2,2 ms, travail repris et terminé ; **son effet a été exécuté deux fois**. | Confirmée, avec une réserve : « au moins une fois » |
| POC-4 | Une recherche dans les paramètres JSONB reste rapide avec un index | 200 000 nœuds de 5 types ; recherche des nœuds d'un dépôt GitHub (`params @> '{"repo": …}'`), médiane de 7 `EXPLAIN ANALYZE` | Sans index : Parallel Seq Scan, 13,9 ms. Avec un index GIN `jsonb_path_ops` (5,6 Mo, créé en 0,9 s) : Bitmap Index Scan, 0,047 ms, mêmes 11 lignes. | Confirmée |
| POC-5 | Un dump ne révèle pas les jetons | Un jeton témoin en clair et un jeton chiffré (AES-256-GCM, clé en variable d'environnement) ; `pg_dump` complet ; recherche en clair et en hexadécimal | Le témoin en clair est trouvé, ce qui prouve que la recherche fonctionne. Le jeton chiffré et la clé sont absents. Un bit modifié, un chiffré déplacé sur un autre abonnement ou une mauvaise clé : les trois sont refusés (`InvalidTag`). | Confirmée |
| POC-6 | MongoDB et SQLite ne donnent pas la même garantie aussi simplement | Protocoles A et B de POC-2 sur chaque moteur ; insertion d'un workflow orphelin ; transaction MongoDB sur une instance seule | Voir 9.2 | **Infirmée pour la déduplication**, confirmée pour l'intégrité et les transactions |

### 9.2 Comparatif (POC-6)

| | PostgreSQL | SQLite (WAL) | MongoDB | MongoDB `j:true` |
|---|---|---|---|---|
| Déduplication correcte (10 × 100) | Oui | Oui | Oui | Oui |
| Code nécessaire | 1 contrainte + 1 instruction | 1 contrainte + 1 instruction | 1 index + 1 `try/except` | idem |
| Tentatives/s, 10 processus | 11 929 | 2 183 | 34 171 | 5 641 |
| Workflow orphelin | Refusé | Accepté par défaut, refusé avec `PRAGMA foreign_keys=ON` | Accepté | Accepté |
| Transaction multi-objets | Oui | Oui | Refusée sans replica set | idem |

Lecture honnête de ces chiffres :

- **MongoDB est le plus rapide dans sa configuration par défaut**, parce qu'il
  acquitte une écriture avant de l'écrire dans son journal sur disque (jusqu'à
  ~100 ms de données perdues en cas d'arrêt brutal). À durabilité égale
  (`j:true`, comparable à un `COMMIT` PostgreSQL), il passe derrière PostgreSQL.
- La déduplication **ne départage pas** les moteurs : notre hypothèse était
  fausse, et la note C3 a été corrigée (section 6).
- Ce qui départage, ce sont l'intégrité référentielle et les transactions
  (C1, C5) : seul PostgreSQL refuse un orphelin et enregistre un workflow
  atomiquement sans configuration particulière.

### 9.3 Limites des POC

- Une seule machine, sans réseau réel entre l'application et la base, et des
  durées courtes : ce ne sont pas des tests de charge.
- MySQL/MariaDB n'a pas été mesuré. Son classement repose sur la documentation
  (section 6).
- La file de travaux de MongoDB (`findOneAndUpdate`) n'a pas été testée.
- POC-5 ne couvre ni la rotation de clé effective (re-chiffrement), ni les
  journaux applicatifs, ni les sauvegardes.
- Le schéma de `poc/persistence/schema.sql` est un schéma d'exploration, pas le
  modèle final.

---

## 10. Questions ouvertes

- **ORM et outil de migration** : dépend du langage choisi dans l'étude back-end.
- **Rétention des exécutions** : durée à fixer (SEC-GDPR, SYS-OBS) et mécanisme de
  purge (tâche planifiée, partitionnement par date).
- **Row-Level Security** : à évaluer pour l'isolation par utilisateur, en
  mesurant son coût de mise en place avec l'ORM retenu.
- **Rotation de la clé de chiffrement des jetons** (SEC-CRYPTO) : format de
  stockage avec identifiant de clé pour permettre une rotation progressive.

---

## 11. Références

- Sujet : `area-project.pdf`, `area-additional_features.pdf`,
  `area-security_evidence.pdf`
- PostgreSQL, documentation officielle : <https://www.postgresql.org/docs/current/>
  - `INSERT ... ON CONFLICT` : <https://www.postgresql.org/docs/current/sql-insert.html>
  - `SELECT ... FOR UPDATE SKIP LOCKED` : <https://www.postgresql.org/docs/current/sql-select.html#SQL-FOR-UPDATE-SHARE>
  - JSONB et index GIN : <https://www.postgresql.org/docs/current/datatype-json.html>
  - Row-Level Security : <https://www.postgresql.org/docs/current/ddl-rowsecurity.html>
- MySQL, verrouillage `SKIP LOCKED` : <https://dev.mysql.com/doc/refman/8.0/en/innodb-locking-reads.html>
- MongoDB, transactions : <https://www.mongodb.com/docs/manual/core/transactions/>
- SQLite, concurrence et WAL : <https://www.sqlite.org/wal.html>
