# Étude comparative — Backend

| | |
|---|---|
| Livrable | Milestone 1 (Plan), document de sélection technologique « backend » |
| Statut | Choix retenu, appuyé par les POCs du 2026-11-30 (`poc/backend/`) |
| Date | 2026-11-30 |
| Auteur(s) | Équipe AREA |

> Ce document compare trois technologies backend évaluées par des POCs concrets
> dans [`poc/backend/`](../poc/backend/) et propose un choix justifié pour le projet AREA.

---

## 1. Objectif de l'étude

Le backend est la pierre angulaire du serveur d'application AREA. Il reçoit les requêtes des clients (web et mobile), applique les règles métier, communique avec la base de données PostgreSQL, gère les webhooks, l'authentification (locale + OIDC), les jetons OAuth 2.0 et l'exécution des workflows.

Le sujet impose :
- une API REST documentée en OpenAPI (Swagger) ;
- une architecture claire et maintenable par une équipe de 4 étudiants ;
- un déploiement reproductible via Docker Compose.

Pour cette étude, nous avons restreint notre comparatif à **trois technologies**, chacune ayant fait l'objet d'un POC de validation structurelle, de validation des entrées et de génération OpenAPI dans [`poc/backend/`](../poc/backend/) :
1. **NestJS** (TypeScript / Node.js)
2. **Gin** (Go)
3. **FastAPI** (Python)

---

## 2. Critères de comparaison

Les technologies sont comparées selon les critères suivants (notés de 1 à 5). **Attention :** la conteneurisation via Docker Compose relève de l'infrastructure globale du projet ; elle n'a pas été testée dans ces POCs de code et ne permet pas de départager les frameworks.

| Code | Critère | Poids | Pourquoi ce poids |
|---|---|---|---|
| C1 | Organisation et modularité du code | 3 | Le projet comporte plusieurs domaines (auth, services, workflows, exécutions) |
| C2 | Validation des données et robustesse | 3 | Filtrage strict des entrées, rejet des propriétés inconnues |
| C3 | Sécurité, authentification et gestion des secrets | 3 | Capacités de l'écosystème pour le contrôle d'accès, OAuth 2.0 et la protection des secrets |
| C4 | Documentation OpenAPI / Swagger | 2 | Exigé par le contrat client/serveur |
| C5 | Cohérence avec le frontend | 2 | Le web est en TypeScript (React) ; l'homogénéité linguistique facilite le travail d'équipe |
| C6 | Prise en main et maîtrise par l'équipe | 2 | MVP à livrer rapidement par une équipe de 4 étudiants |

Total des poids : 15. Score maximal : 75.

---

## 3. Options étudiées et justification des notes

### 3.1 NestJS (TypeScript / Node.js) — Score : 73 / 75
Framework TypeScript structuré autour de modules, contrôleurs et services avec injection de dépendances native.
- **C1 (Modularité - 5/5) :** Architecture en modules native (`@Module()`), séparation claire des responsabilités (contrôleurs, services, DTOs), illustrée dans `nestjs-poc` (`AppModule`, `WorkflowsModule`).
- **C2 (Validation - 5/5) :** Validation via `class-validator` et `class-transformer`. Dans `nestjs-poc`, l'activation globale de `ValidationPipe` avec `whitelist: true`, `forbidNonWhitelisted: true` et `transform: true` permet de valider les champs obligatoires, les longueurs maximales et de rejeter les propriétés inconnues avec une erreur `400 Bad Request` (ce rejet strict dépend de cette configuration explicite et n'est pas actif sans `ValidationPipe`).
- **C3 (Sécurité - 5/5) :** L'écosystème fournit des briques structurantes, sans être sécurisé par défaut : les *Guards* contrôlent l'accès aux routes, les intercepteurs traitent les requêtes/réponses et l'injection de dépendances facilite l'organisation des services de sécurité. La validation des JWT, l'authentification OIDC/OAuth 2.0 et le chiffrement des secrets nécessitent des bibliothèques complémentaires (ex. `@nestjs/passport`, `@nestjs/jwt`, module `crypto`) et une implémentation dédiée par l'équipe. *(Note évaluée sur les capacités de l'écosystème ; la sécurité n'a pas été implémentée dans le POC).*
- **C4 (OpenAPI - 5/5) :** Intégration officielle `@nestjs/swagger` générant la spécification OpenAPI et l'interface Swagger (`/api/docs` et `/api/docs-json` dans `nestjs-poc`) à partir des décorateurs de contrôleurs et de DTOs.
- **C5 (Cohérence - 5/5) :** Même langage et même outillage que le client web (TypeScript), ce qui permet de partager directement des interfaces ou schémas sans étape de traduction linguistique.
- **C6 (Maîtrise - 4/5) :** Courbe d'apprentissage initiale liée aux concepts NestJS (décorateurs, inversion de contrôle), mais compensée par la maîtrise de TypeScript au sein de l'équipe.

### 3.2 Gin (Go) — Score : 44 / 75
Framework web minimaliste et performant pour Go.
- **C1 (Modularité - 3/5) :** Routeur minimaliste (`gin.Default()`) ; l'organisation du code en packages et l'injection de dépendances sont entièrement à la charge de l'équipe (le POC tient dans un unique fichier `main.go`).
- **C2 (Validation - 4/5) :** Validation via les tags de struct (`binding:"required,min=1,max=100"`, `binding:"omitempty,max=500"`) et `ShouldBindJSON` (renvoyant `400 Bad Request` dans `gin-poc` en cas de champ manquant ou trop long). En revanche, les propriétés JSON inconnues sont ignorées par défaut (`201 Created` dans le POC) ; les rejeter strictement exige du code additionnel (ex. `json.NewDecoder` avec `DisallowUnknownFields()`).
- **C3 (Sécurité - 3/5) :** Gin fournit uniquement un pipeline de routage et de middlewares HTTP de base. L'authentification, la validation des JWT, la gestion des sessions OAuth 2.0 et le chiffrement des tokens reposent entièrement sur l'intégration de bibliothèques tierces et un développement spécifique par l'équipe. *(Note évaluée sur les capacités de l'écosystème ; non implémenté dans le POC).*
- **C4 (OpenAPI - 3/5) :** Aucune génération native ; nécessite des outils externes (`swaggo/swag`, `swaggo/gin-swagger`) et des annotations en commentaires pour générer les fichiers OpenAPI (`docs/swagger.json`, `docs/swagger.yaml`) et servir `/swagger/index.html`.
- **C5 (Cohérence - 1/5) :** Langage et écosystème distincts du frontend (Go vs TypeScript). Le partage de contrats reste possible via la génération de types TypeScript depuis OpenAPI, mais sans homogénéité de langage ni partage direct de code.
- **C6 (Maîtrise - 3/5) :** Nécessite l'apprentissage d'un nouveau langage (Go), de ses idiomes et de son outillage par l'équipe de 4 étudiants dans les délais du MVP.

### 3.3 FastAPI (Python) — Score : 55 / 75
Framework moderne asynchrone basé sur les annotations de types Python et Pydantic.
- **C1 (Modularité - 3/5) :** Propose `APIRouter` pour découper les routes, mais n'impose pas de structure applicative ni d'injection de dépendances modulaire aussi formalisées que NestJS.
- **C2 (Validation - 4/5) :** Validation automatique via Pydantic (`BaseModel` et `Field` avec `min_length` / `max_length`), renvoyant `422 Unprocessable Entity` par défaut en cas d'erreur dans `fastapi-poc`. Par défaut (`extra='ignore'`), Pydantic ignore les champs inconnus (`201 Created` dans le POC) ; leur rejet strict nécessite une configuration explicite (`model_config = ConfigDict(extra='forbid')`).
- **C3 (Sécurité - 4/5) :** FastAPI fournit des utilitaires intégrés (`fastapi.security`, notamment pour les schémas OAuth2 et HTTP Bearer), mais ne gère pas nativement les utilisateurs, les permissions ni le chiffrement des secrets. L'équipe doit intégrer des bibliothèques complémentaires (validation JWT, hachage, chiffrement) et implémenter la logique métier d'authentification et de contrôle d'accès. *(Note évaluée sur les capacités de l'écosystème ; non implémenté dans le POC).*
- **C4 (OpenAPI - 5/5) :** Génération native et automatique du schéma OpenAPI (`/openapi.json`), de Swagger UI (`/docs`) et de ReDoc (`/redoc`) à partir des signatures de routes et des modèles Pydantic.
- **C5 (Cohérence - 1/5) :** Langage et écosystème distincts du frontend (Python vs TypeScript). Comme pour Go, un partage de contrats reste réalisable via génération de types TypeScript à partir d'OpenAPI, mais sans homogénéité linguistique.
- **C6 (Maîtrise - 4/5) :** Python est familier et rapide à prendre en main, mais la gestion rigoureuse de l'asynchronisme et du typage strict à grande échelle demande de la discipline.

---

## 4. Synthèse comparative

| Critère | Poids | NestJS (TS) | Gin (Go) | FastAPI (Python) |
|---|---|---|---|---|
| C1 Modularité | 3 | 5 → 15 | 3 → 9 | 3 → 9 |
| C2 Validation | 3 | 5 → 15 | 4 → 12 | 4 → 12 |
| C3 Sécurité / Auth | 3 | 5 → 15 | 3 → 9 | 4 → 12 |
| C4 OpenAPI | 2 | 5 → 10 | 3 → 6 | 5 → 10 |
| C5 Cohérence Front | 2 | 5 → 10 | 1 → 2 | 1 → 2 |
| C6 Maîtrise / Équipe | 2 | 4 → 8 | 3 → 6 | 4 → 8 |
| **Total (/75)** | **15** | **73** | **44** | **55** |

*(Note : le déploiement conteneurisé via Docker Compose est une exigence d'infrastructure globale qui s'applique de manière identique aux trois technologies ; il n'a pas été testé dans les POCs et n'est pas noté ici).*

---

## 5. Décision : NestJS avec TypeScript

Le choix retenu pour le projet AREA est **NestJS avec TypeScript** (73/75). Bien que Gin offre une empreinte mémoire et des performances brutes élevées, et que FastAPI se distingue par sa rapidité de prototypage et son intégration native de Pydantic/OpenAPI, NestJS représente le meilleur compromis technique et organisationnel pour notre équipe et les contraintes d'AREA.

### Justification :
1. **Cohérence avec le frontend :** Le client web est développé en React avec TypeScript. Bien qu'OpenAPI permette aussi de générer des types TypeScript depuis un backend Go ou Python, utiliser NestJS unifie le langage et l'outillage sur l'ensemble de la stack web, réduisant la friction pour l'équipe.
2. **Architecture modulaire :** La structure en modules (`Users`, `Auth`, `Services`, `Workflows`, `Executions`) correspond directement au découpage fonctionnel d'AREA et impose une organisation claire dès le démarrage du projet.
3. **Écosystème adapté à la sécurité :** NestJS met à disposition des *Guards* pour contrôler l'accès aux routes, des intercepteurs pour traiter les requêtes et réponses, ainsi qu'une injection de dépendances facilitant l'intégration de bibliothèques d'authentification (JWT, OAuth 2.0/OIDC) et de chiffrement des secrets développés par l'équipe.
4. **Validation stricte des entrées :** L'association DTO + `class-validator` + `ValidationPipe` configuré (`whitelist: true`, `forbidNonWhitelisted: true`) permet de rejeter proprement les requêtes malformées ou contenant des champs non autorisés, comme vérifié dans [`nestjs-poc`](../poc/backend/nestjs-poc/).
5. **Documentation OpenAPI intégrée :** Le module officiel `@nestjs/swagger` génère automatiquement la spécification OpenAPI et l'interface Swagger UI à partir du code (vérifié dans `nestjs-poc`), répondant directement à l'exigence de contrat d'API pour les clients web et mobile.

---

## 6. Preuves pratiques (POCs)

Le dossier [`poc/backend/`](../poc/backend/) contient les trois implémentations minimales testées (routes `GET /health`, `POST /workflows` et documentation Swagger/OpenAPI) :
- [`nestjs-poc/`](../poc/backend/nestjs-poc/)
- [`gin-poc/`](../poc/backend/gin-poc/)
- [`fastapi-poc/`](../poc/backend/fastapi-poc/)

Le protocole de test, les commandes `curl` et les codes HTTP attendus sont documentés dans [`poc/backend/backend-poc-tests.md`](../poc/backend/backend-poc-tests.md).
