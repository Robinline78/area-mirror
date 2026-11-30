# Étude comparative — Backend

## 1. Objectif de l'étude

L'objectif de cette étude est de choisir une technologie backend adaptée au projet AREA.

Le backend est la partie serveur de l'application. Il reçoit les requêtes des clients (site web et application mobile), applique les règles métier, communique avec la base de données et déclenche les traitements nécessaires.

Dans AREA, le backend devra notamment :
- gérer les utilisateurs, l'authentification et les autorisations ;
- gérer les services connectés et leurs comptes ;
- enregistrer les workflows créés par les utilisateurs ;
- gérer les actions, réactions, déclencheurs et paramètres des workflows ;
- exécuter les workflows et gérer les erreurs ;
- conserver l'historique des exécutions ;
- exposer une API utilisable par le frontend web et l'application mobile.

Le backend doit donc être suffisamment structuré pour accueillir plusieurs fonctionnalités, tout en restant maintenable par l'équipe.

## 2. Critères de comparaison

Les technologies sont comparées selon les critères suivants :

| Critère | Ce qu'il faut vérifier |
|---|---|
| Facilité de prise en main | Temps nécessaire pour comprendre et commencer à développer |
| Organisation du code | Possibilité de séparer proprement les fonctionnalités |
| Performance | Capacité à traiter des requêtes et des traitements concurrents |
| API REST | Facilité à créer des routes HTTP pour les clients web et mobile |
| Documentation API | Possibilité de générer ou maintenir une documentation OpenAPI/Swagger |
| Validation des données | Outils pour vérifier les données reçues par l'API |
| Authentification et autorisations | Outils pour identifier les utilisateurs et gérer leurs droits d'accès |
| Sécurité | Protection contre les attaques courantes, gestion des entrées, des sessions, des secrets et des données sensibles |
| Écosystème | Quantité et maturité des bibliothèques disponibles |
| Maintenance | Facilité à faire évoluer le projet et à travailler à plusieurs |
| Conteneurisation | Facilité à exécuter le backend dans Docker |

Ces critères sont qualitatifs. Ils ne constituent pas un benchmark de performances mesurées. Pour comparer objectivement les performances, il faudrait exécuter les mêmes tests sur chaque technologie.

## 3. Technologies étudiées

### 3.1 JavaScript / TypeScript — Node.js

Node.js permet d'exécuter JavaScript côté serveur. TypeScript ajoute un système de types qui permet de détecter certaines erreurs avant l'exécution.

#### Express

Express est un framework minimaliste pour créer des serveurs et des API HTTP.

**Avantages :**
- simple à prendre en main ;
- très répandu et doté d'un grand écosystème ;
- grande liberté dans l'organisation du projet ;
- nombreuses bibliothèques disponibles.

**Inconvénients :**
- fournit peu de structure par défaut ;
- il faut choisir et organiser soi-même plusieurs éléments du projet ;
- sur un projet qui grandit, une architecture mal définie peut devenir difficile à maintenir.

**Pertinence pour AREA :** Express peut convenir pour une API simple. Pour AREA, qui comporte plusieurs domaines fonctionnels (utilisateurs, services, workflows, exécutions), il faudra imposer une architecture claire à l'équipe.

#### Fastify

Fastify est un framework Node.js orienté vers la création d'API avec une attention particulière portée aux performances et à la validation.

**Avantages :**
- léger et rapide ;
- système de plugins ;
- validation des entrées avec des schémas ;
- possibilité d'ajouter la génération de documentation OpenAPI avec des plugins.

**Inconvénients :**
- moins structurant que NestJS ;
- certains choix d'architecture restent à la charge de l'équipe ;
- écosystème et exemples parfois moins familiers que ceux d'Express.

**Pertinence pour AREA :** Fastify est intéressant pour construire une API efficace, mais l'équipe devra définir elle-même les conventions d'organisation.

#### NestJS

NestJS est un framework backend TypeScript qui fournit une architecture organisée autour de modules, contrôleurs et services. Il utilise notamment l'injection de dépendances.

**Avantages :**
- structure claire et adaptée aux projets de taille moyenne ou importante ;
- TypeScript utilisé nativement ;
- séparation des fonctionnalités en modules ;
- injection de dépendances intégrée ;
- intégration possible avec Swagger/OpenAPI ;
- intégration avec plusieurs solutions de base de données et ORM ;
- facilite le travail à plusieurs grâce à des conventions communes.

**Inconvénients :**
- demande davantage d'apprentissage qu'Express ;
- certaines notions (modules, décorateurs, injection de dépendances) peuvent être nouvelles ;
- peut être trop structuré pour une toute petite API.

**Pertinence pour AREA :** NestJS correspond bien à la séparation des domaines du projet : utilisateurs, services, workflows, actions, réactions et exécutions. Sa structure peut aider l'équipe à garder un code organisé à mesure que le projet évolue.

### 3.2 Go — Gin, Echo et Fiber

Go est un langage compilé, conçu notamment pour les programmes serveur et les applications concurrentes.

#### Gin

Gin est un framework web Go utilisé pour construire des API HTTP.

**Avantages :**
- léger et performant ;
- syntaxe relativement simple ;
- gestion des routes et middlewares ;
- adapté aux API REST ;
- compilation en un exécutable.

**Inconvénients :**
- fournit moins de fonctionnalités intégrées qu'un framework complet comme NestJS ou Rails ;
- il faut sélectionner et assembler plusieurs bibliothèques ;
- l'équipe doit apprendre Go si elle ne le connaît pas déjà.

**Pertinence pour AREA :** Gin peut convenir à une API backend performante. Il faudra toutefois prévoir l'intégration des composants nécessaires à l'authentification, à la documentation API et à l'accès à la base de données.

#### Echo

Echo est un autre framework web Go.

**Avantages :**
- léger ;
- prise en charge des routes, middlewares et gestion des erreurs ;
- adapté à la création d'API.

**Inconvénients :**
- nécessite également de choisir plusieurs bibliothèques complémentaires ;
- apporte moins de structure globale qu'un framework comme NestJS.

**Pertinence pour AREA :** Echo est une alternative crédible à Gin. Le choix entre les deux devrait être fait à partir d'un POC identique plutôt que sur la seule base de leur réputation.

#### Fiber

Fiber est un framework Go dont l'API s'inspire d'Express.

**Avantages :**
- syntaxe familière pour les personnes ayant déjà utilisé Express ;
- approche légère ;
- conçu pour les applications web et les API.

**Inconvénients :**
- repose sur `fasthttp` plutôt que sur la bibliothèque standard `net/http` de Go ;
- cette différence peut limiter la compatibilité avec certaines bibliothèques conçues pour `net/http` ;
- il faut vérifier les besoins de l'écosystème avant de le choisir.

**Pertinence pour AREA :** Fiber est une possibilité, mais Gin ou Echo sont des candidats plus naturels à comparer en premier pour une API Go classique.

### 3.3 Python — Django, FastAPI et Flask

Python est un langage polyvalent, apprécié pour sa lisibilité et son écosystème.

#### Django avec Django REST Framework

Django est un framework web complet. Django REST Framework (DRF) ajoute des outils pour créer des API REST.

**Avantages :**
- ORM intégré pour communiquer avec la base de données ;
- système d'authentification et d'administration ;
- migrations de base de données ;
- nombreuses fonctionnalités intégrées ;
- Django REST Framework facilite la création d'API.

**Inconvénients :**
- framework assez complet, parfois lourd pour une API qui n'a pas besoin de toutes ses fonctionnalités ;
- il faut apprendre les conventions propres à Django ;
- l'ensemble peut demander davantage de configuration pour un backend très spécialisé.

**Pertinence pour AREA :** Django est intéressant si l'équipe veut bénéficier d'un ensemble de fonctionnalités intégrées, notamment pour les utilisateurs et l'administration.

#### FastAPI

FastAPI est un framework Python conçu pour développer des API.

**Avantages :**
- syntaxe moderne ;
- validation des données avec les annotations de types et Pydantic ;
- génération automatique d'une documentation OpenAPI ;
- prise en charge des fonctions asynchrones ;
- adapté aux API REST.

**Inconvénients :**
- plusieurs composants doivent être choisis séparément (ORM, migrations, authentification, tâches en arrière-plan) ;
- il faut définir une architecture de projet adaptée à la taille de l'application.

**Pertinence pour AREA :** FastAPI est un bon candidat pour une API claire et documentée. Il constitue une alternative intéressante à NestJS pour le POC.

#### Flask

Flask est un micro-framework Python.

**Avantages :**
- minimaliste ;
- facile à démarrer ;
- grande liberté ;
- nombreuses extensions disponibles.

**Inconvénients :**
- beaucoup de fonctionnalités doivent être ajoutées séparément ;
- l'équipe doit définir ses propres conventions ;
- un projet qui grandit peut devenir difficile à organiser sans architecture stricte.

**Pertinence pour AREA :** Flask convient à de petites API ou à des prototypes. Pour AREA, FastAPI ou Django REST Framework offrent davantage de fonctionnalités adaptées dès le départ.

### 3.4 Ruby — Ruby on Rails et Sinatra

#### Ruby on Rails

Rails est un framework web complet qui met l'accent sur la productivité et les conventions.

**Avantages :**
- structure de projet déjà définie ;
- ORM et migrations intégrés ;
- outils pour les routes, contrôleurs, validations et tâches en arrière-plan ;
- permet de développer rapidement des fonctionnalités classiques.

**Inconvénients :**
- conventions fortes qui demandent de comprendre la façon de travailler de Rails ;
- langage et écosystème différents de TypeScript ;
- moins intéressant si l'équipe ne connaît pas Ruby et doit aussi apprendre toute la pile technique.

**Pertinence pour AREA :** Rails peut être très productif pour une application web complète. Pour le backend API séparé d'AREA, il reste possible, mais il ne présente pas un avantage évident par rapport à NestJS si l'équipe travaille déjà en TypeScript.

#### Sinatra

Sinatra est un micro-framework Ruby.

**Avantages :**
- minimaliste ;
- simple pour créer quelques routes HTTP ;
- adapté aux petits services et prototypes.

**Inconvénients :**
- apporte peu de structure ;
- nécessite des bibliothèques complémentaires ;
- demande de définir soi-même une architecture pour un projet important.

**Pertinence pour AREA :** Sinatra est moins adapté que Rails à un backend qui doit gérer plusieurs domaines fonctionnels.

### 3.5 Java — Spring Boot et Quarkus

#### Spring Boot

Spring Boot est un framework Java très utilisé pour développer des applications serveur.

**Avantages :**
- écosystème mature ;
- gestion de l'injection de dépendances ;
- outils pour la sécurité, les transactions et l'accès aux bases de données ;
- adapté aux applications structurées et de grande taille ;
- nombreuses intégrations disponibles.

**Inconvénients :**
- apprentissage plus important ;
- davantage de concepts et de configuration ;
- peut être plus lourd que nécessaire pour un projet étudiant de cette taille.

**Pertinence pour AREA :** Spring Boot est une solution solide pour un backend structuré, notamment si l'équipe maîtrise Java. Sinon, le coût d'apprentissage peut être important.

#### Quarkus

Quarkus est un framework Java orienté vers les applications cloud et conteneurisées.

**Avantages :**
- conçu pour les environnements conteneurisés ;
- démarrage et consommation mémoire optimisés selon le mode de compilation et d'exécution ;
- intégration avec l'écosystème Java.

**Inconvénients :**
- écosystème et habitudes parfois moins familiers que Spring Boot ;
- apprentissage de Java et de ses outils toujours nécessaire.

**Pertinence pour AREA :** Quarkus est une alternative intéressante à Spring Boot, mais il n'apporte pas de raison évidente de changer de langage si l'équipe ne connaît pas déjà Java.

### 3.6 PHP — Laravel et Symfony

#### Laravel

Laravel est un framework PHP complet.

**Avantages :**
- ORM Eloquent ;
- migrations ;
- validation des requêtes ;
- outils d'authentification ;
- files de tâches et tâches planifiées ;
- conventions facilitant le développement.

**Inconvénients :**
- nécessite de maîtriser PHP et les conventions Laravel ;
- écosystème différent de celui de TypeScript ;
- certaines fonctionnalités intégrées peuvent être superflues pour une API limitée.

**Pertinence pour AREA :** Laravel permet de construire rapidement une API complète. Il est à considérer si l'équipe connaît PHP.

#### Symfony

Symfony est un framework PHP modulaire, souvent utilisé pour des applications structurées.

**Avantages :**
- composants réutilisables ;
- architecture modulaire ;
- outils de validation, sécurité et accès aux données ;
- adapté aux applications qui doivent évoluer.

**Inconvénients :**
- demande de comprendre plusieurs composants et concepts ;
- peut nécessiter davantage de mise en place initiale ;
- apprentissage de PHP et de l'écosystème Symfony.

**Pertinence pour AREA :** Symfony est une option robuste, mais il ne semble pas prioritaire si l'équipe n'a pas déjà de compétences PHP.

### 3.7 C# — ASP.NET Core

ASP.NET Core est le framework web de Microsoft pour développer des applications et API en C#.

**Avantages :**
- bonnes performances ;
- typage fort ;
- injection de dépendances et middlewares ;
- outils de sécurité et de documentation ;
- adapté aux API et applications structurées.

**Inconvénients :**
- nécessite d'apprendre C# et son écosystème si l'équipe ne le connaît pas ;
- représente une pile technique supplémentaire par rapport à un frontend TypeScript.

**Pertinence pour AREA :** ASP.NET Core est un candidat sérieux pour une API professionnelle. Il est surtout intéressant si l'équipe possède déjà des connaissances en C#.

### 3.8 Elixir — Phoenix

Phoenix est un framework web écrit en Elixir.

**Avantages :**
- adapté aux applications concurrentes ;
- bonne prise en charge des communications en temps réel ;
- architecture intéressante pour des systèmes qui gèrent beaucoup de connexions.

**Inconvénients :**
- langage fonctionnel moins courant dans les équipes débutantes ;
- apprentissage important si l'équipe ne connaît pas Elixir ;
- écosystème moins familier que Node.js, Python ou Java.

**Pertinence pour AREA :** Phoenix pourrait être intéressant pour des besoins temps réel importants, mais ces besoins ne justifient pas forcément son coût d'apprentissage pour le projet.

### 3.9 Rust — Axum et Actix Web

Rust est un langage compilé qui met l'accent sur les performances et la sécurité mémoire.

#### Axum

**Avantages :**
- construit autour de l'écosystème Tokio et Tower ;
- adapté aux API asynchrones ;
- typage fort et sécurité mémoire.

**Inconvénients :**
- courbe d'apprentissage élevée ;
- développement plus exigeant si l'équipe ne connaît pas Rust ;
- demande de comprendre les concepts propres au langage.

#### Actix Web

**Avantages :**
- framework web performant ;
- adapté aux services HTTP ;
- écosystème établi dans le monde Rust.

**Inconvénients :**
- même coût d'apprentissage du langage Rust ;
- davantage de complexité que nécessaire pour une API étudiante classique.

**Pertinence pour AREA :** Axum et Actix Web sont des solutions techniquement solides, mais les performances supplémentaires ne sont pas une priorité démontrée pour AREA. La complexité d'apprentissage risque de coûter plus cher que le bénéfice obtenu.

## 4. Sécurité du backend

La sécurité est un aspect important du backend d'AREA, car celui-ci manipule des informations personnelles, des comptes utilisateurs et des connexions à des services externes.

Le backend doit empêcher un utilisateur d'accéder aux données d'un autre utilisateur, protéger les informations sensibles et limiter les possibilités d'exploitation de l'API.

Il faut distinguer plusieurs aspects de la sécurité.

### 4.1 Authentification et gestion des autorisations

L'authentification permet de vérifier l'identité d'un utilisateur. Elle peut notamment s'appuyer sur des sessions ou des tokens (JWT).

L'autorisation permet ensuite de déterminer les actions que cet utilisateur peut effectuer.

Pour AREA, il faudra notamment :
- empêcher l'accès aux fonctionnalités privées sans authentification ;
- vérifier qu'un utilisateur ne peut consulter et modifier que ses propres workflows ;
- contrôler les droits associés aux différentes actions ;
- protéger les routes sensibles de l'API ;
- gérer correctement l'expiration et la révocation des sessions ou des tokens.

Une authentification correcte ne suffit pas : chaque opération doit également vérifier les droits de l'utilisateur sur la ressource concernée.

### 4.2 Protection des données sensibles

AREA devra gérer des informations permettant de se connecter à des services externes.

Il faudra donc :
- ne jamais stocker les mots de passe en clair ;
- stocker les secrets et clés d'API dans des variables d'environnement ou un gestionnaire de secrets ;
- protéger les tokens OAuth utilisés pour accéder aux services externes ;
- éviter d'exposer les tokens, mots de passe ou autres informations sensibles dans les réponses de l'API ;
- utiliser HTTPS pour protéger les communications ;
- limiter les informations sensibles présentes dans les logs.

Les tokens OAuth devront notamment être protégés contre les accès non autorisés, car ils peuvent permettre d'effectuer des actions sur les comptes externes des utilisateurs.

### 4.3 Validation des entrées et protection de l'API

Toutes les données envoyées par les clients doivent être considérées comme potentiellement non fiables.

Le backend doit :
- vérifier le format et la taille des données reçues ;
- rejeter les propriétés inattendues lorsque cela est nécessaire ;
- utiliser des requêtes SQL paramétrées ou un ORM pour limiter les risques d'injection SQL ;
- limiter la taille des requêtes ;
- contrôler les fichiers ou contenus envoyés par les utilisateurs si cette fonctionnalité est ajoutée.

La validation des données permet de réduire les erreurs et certaines attaques, mais elle ne remplace pas les contrôles d'autorisation.

### 4.4 Protection contre les attaques courantes

Le backend devra également prendre en compte plusieurs risques :

| Risque | Protection envisagée |
|---|---|
| Accès non autorisé aux données | Vérification des droits sur chaque ressource |
| Injection SQL | Requêtes paramétrées ou ORM |
| Brute force sur la connexion | Limitation du nombre de tentatives |
| Abus de l'API | Rate limiting (limitation du nombre de requêtes) |
| Interception des communications | HTTPS |
| Exposition de secrets | Variables d'environnement et gestionnaire de secrets |
| Requêtes provenant de sites non autorisés | Configuration CORS et protection CSRF lorsque nécessaire |

### 4.5 Comparaison des frameworks sur la sécurité

Les frameworks ne sécurisent pas automatiquement une application. Ils fournissent des outils et des mécanismes qui facilitent la mise en place de protections.

- **NestJS :** propose des mécanismes de guards, de middleware et de validation. Il dispose également d'intégrations pour l'authentification, les autorisations et la limitation du nombre de requêtes.
- **Gin :** propose des middlewares et des mécanismes de validation des données. L'authentification, les autorisations et la limitation des requêtes nécessitent généralement des bibliothèques ou du développement complémentaire.
- **FastAPI :** propose des mécanismes de dépendances pour gérer les contrôles d'accès, ainsi que des outils intégrés pour les schémas de sécurité et OAuth2. La gestion complète des utilisateurs et des autorisations doit néanmoins être développée ou intégrée.

Pour les autres frameworks étudiés, des bibliothèques et mécanismes de sécurité existent également. Leur niveau de protection dépendra de leur configuration et des composants retenus.

La sécurité finale dépend donc autant de l'implémentation et de la configuration du backend que du framework choisi.

### 5. Synthèse comparative

Le tableau ci-dessous donne une appréciation qualitative, pas un résultat de benchmark exécuté.

| Technologie | Prise en main | Structure fournie | Écosystème | Documentation API | Adéquation avec AREA |
|---|---|---|---|---|---|
| NestJS (TypeScript) | Moyenne | Forte | Très large | Bonne intégration OpenAPI | Très bonne |
| Express (Node.js) | Facile | Faible | Très large | Via bibliothèques | Bonne, avec conventions à définir |
| Fastify (Node.js) | Moyenne | Moyenne | Large | Via plugins | Bonne |
| Gin (Go) | Moyenne | Faible à moyenne | Large | Via bibliothèques | Bonne |
| Echo (Go) | Moyenne | Faible à moyenne | Large | Via bibliothèques | Bonne |
| Fiber (Go) | Moyenne | Faible à moyenne | À vérifier selon les dépendances | Via bibliothèques | Correcte |
| FastAPI (Python) | Facile à moyenne | Moyenne | Large | Automatique avec OpenAPI | Très bonne |
| Django REST Framework (Python) | Moyenne | Forte | Très large | Via outils complémentaires | Très bonne |
| Flask (Python) | Facile | Faible | Large | Via extensions | Correcte |
| Ruby on Rails | Moyenne | Forte | Large | Via outils complémentaires | Bonne |
| Sinatra (Ruby) | Facile | Faible | Plus ciblé | Via bibliothèques | Limitée pour un backend important |
| Spring Boot (Java) | Difficile | Forte | Très large | Via intégrations | Très bonne |
| Quarkus (Java) | Difficile | Forte | Large | Via intégrations | Bonne |
| Laravel (PHP) | Moyenne | Forte | Large | Via outils complémentaires | Bonne |
| Symfony (PHP) | Moyenne à difficile | Forte | Large | Via bundles | Bonne |
| ASP.NET Core (C#) | Moyenne à difficile | Forte | Très large | Bonne intégration | Très bonne |
| Phoenix (Elixir) | Difficile | Forte | Plus spécialisé | Bonne | Spécialisée |
| Axum (Rust) | Difficile | Moyenne | En croissance | Via bibliothèques | Spécialisée |
| Actix Web (Rust) | Difficile | Moyenne | Établi dans Rust | Via bibliothèques | Spécialisée |

## 6. Choix recommandé

### NestJS avec TypeScript

Le choix recommandé pour AREA est **NestJS avec TypeScript**.

Les raisons principales sont :

1. **Cohérence avec le frontend :** si le frontend est développé en React avec TypeScript, utiliser TypeScript côté backend permet de travailler avec le même langage.
2. **Organisation du projet :** NestJS permet de séparer les fonctionnalités en modules. On peut notamment prévoir des modules `Users`, `Auth`, `Services`, `Workflows` et `Executions`.
3. **Travail en équipe :** les conventions de NestJS facilitent la répartition du code entre les membres et limitent les différences d'organisation.
4. **API documentée :** l'intégration Swagger permet de produire une documentation OpenAPI de l'API.
5. **Écosystème :** il existe des bibliothèques pour l'authentification, la validation, les tâches en arrière-plan et l'accès aux bases de données.
6. **Évolution :** la structure convient à un backend qui va progressivement gérer davantage de services et de traitements.

### Pourquoi ne pas choisir les autres ?

- **Express :** très simple, mais il fournit moins de structure. L'équipe devrait définir davantage de conventions elle-même.
- **Fastify :** très bon candidat technique, mais NestJS apporte une architecture plus complète.
- **Go avec Gin :** intéressant pour les performances, mais il faudrait assembler davantage de composants et apprendre un nouveau langage.
- **FastAPI :** alternative très intéressante, notamment pour OpenAPI et la validation, mais cela introduirait Python dans la pile technique.
- **Rails, Spring Boot, Laravel, ASP.NET Core :** frameworks complets et sérieux, mais leur intérêt dépend davantage des compétences déjà présentes dans l'équipe.
- **Rust et Elixir :** intéressants pour certains besoins spécialisés, mais leur complexité n'est pas justifiée par les besoins actuels identifiés.

Il ne s'agit pas d'affirmer que NestJS est le framework le plus performant dans toutes les situations. Il s'agit du choix qui semble offrir le meilleur compromis entre organisation, maintenabilité, documentation, écosystème et cohérence avec le frontend envisagé.

## 7. POC proposé

Pour vérifier le choix, le POC NestJS doit rester petit et indépendant du frontend.

### Objectif

Vérifier qu'il est possible de :
- démarrer un serveur backend ;
- exposer une route HTTP ;
- recevoir et valider des données ;
- retourner une réponse JSON ;
- générer une documentation OpenAPI/Swagger.

### Exemple de test

Créer une route :

`POST /workflows`

Elle reçoit par exemple :

```json
{
  "name": "Mon premier workflow",
  "description": "Un workflow de test"
}
```

Le backend vérifie que le champ `name` est présent, puis renvoie une réponse JSON.

Un second endpoint peut être ajouté :

`GET /workflows`

Il renvoie une liste de workflows fictifs.

Ces données peuvent rester en mémoire pour ce POC : la connexion à la vraie base de données sera testée dans le POC persistence.

### Arborescence possible

```text
poc/
└── backend/
    └── nestjs-poc/
        ├── src/
        ├── package.json
        └── README.md
```

Le README du POC doit expliquer :
- comment installer les dépendances ;
- comment démarrer le serveur ;
- quelles routes ont été testées ;
- comment tester les routes avec curl ou Swagger ;
- ce qui fonctionne ;
- les limites rencontrées.

### Comparer plusieurs frameworks en pratique

Il n'est pas nécessaire de construire trois backends complets.

Si l'équipe veut comparer NestJS, Gin et FastAPI par la pratique, elle peut reproduire le même mini-test dans chacun :
- une route `GET /health` ;
- une route `POST /workflows` ;
- validation du champ `name` ;
- réponse JSON ;
- documentation de l'API si possible.

Il faut garder le même comportement attendu pour que la comparaison ait du sens. Le but est de comparer la prise en main, la clarté du code, la validation, la documentation et la facilité de lancement, pas de construire trois versions du projet.

## 8. Conclusion

NestJS avec TypeScript est recommandé pour le backend d'AREA. Il permet de construire une API organisée, documentée et évolutive, tout en utilisant le même langage que le frontend React/TypeScript envisagé.

Le POC doit confirmer que l'équipe sait créer une API, valider une requête et documenter ses endpoints. Il ne doit pas contenir de frontend et ne doit pas devenir une première version complète du backend.

## 9. Références officielles à consulter

- NestJS : https://docs.nestjs.com/
- NestJS OpenAPI / Swagger : https://docs.nestjs.com/openapi/introduction
- Express : https://expressjs.com/
- Fastify : https://fastify.dev/docs/latest/
- Go : https://go.dev/
- Gin : https://gin-gonic.com/docs/
- Echo : https://echo.labstack.com/
- Fiber : https://docs.gofiber.io/
- FastAPI : https://fastapi.tiangolo.com/
- Django REST Framework : https://www.django-rest-framework.org/
- Flask : https://flask.palletsprojects.com/
- Ruby on Rails : https://rubyonrails.org/
- Sinatra : https://sinatrarb.com/
- Spring Boot : https://spring.io/projects/spring-boot
- Quarkus : https://quarkus.io/
- Laravel : https://laravel.com/docs
- Symfony : https://symfony.com/doc
- ASP.NET Core : https://learn.microsoft.com/aspnet/core/
- Phoenix : https://phoenixframework.org/
- Axum : https://docs.rs/axum/latest/axum/
- Actix Web : https://actix.rs/
