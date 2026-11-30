# Tests des trois POC backend --- AREA

Ce document regroupe les commandes `curl` permettant de tester les POC
NestJS, Go + Gin et Python + FastAPI.

Les trois serveurs utilisent le port `8080`. **Arrête le serveur en
cours avant d'en démarrer un autre** (avec `Ctrl+C`).

------------------------------------------------------------------------

## 1. NestJS

### Démarrer le serveur

Depuis la racine du dépôt :

``` bash
cd nestjs-poc
npm run start:dev
```

### Test 1 --- Vérifier que le serveur fonctionne

``` bash
curl -i http://localhost:8080/health
```

Résultat attendu : `200 OK`.

### Test 2 --- Envoyer un workflow valide

``` bash
curl -i -X POST http://localhost:8080/workflows \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Mon premier workflow",
    "description": "Un workflow de test"
  }'
```

Résultat attendu : `201 Created`.

### Test 3 --- Nom manquant

``` bash
curl -i -X POST http://localhost:8080/workflows \
  -H "Content-Type: application/json" \
  -d '{
    "description": "Workflow sans nom"
  }'
```

Résultat attendu : `400 Bad Request`.

### Test 4 --- Nom trop long

``` bash
curl -i -X POST http://localhost:8080/workflows \
  -H "Content-Type: application/json" \
  -d '{
    "name": "ABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJKLMNOPQRSTUVWXYZ"
  }'
```

Résultat attendu : `400 Bad Request`.

### Test 5 --- Propriété inconnue

``` bash
curl -i -X POST http://localhost:8080/workflows \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Mon workflow",
    "admin": true
  }'
```

Résultat attendu : `400 Bad Request` avec la configuration NestJS
actuelle (`whitelist: true` et `forbidNonWhitelisted: true`).

### Test 6 --- Swagger / OpenAPI

Ouvrir :

-   Swagger : http://localhost:8080/api/docs
-   OpenAPI JSON : http://localhost:8080/api/docs-json

------------------------------------------------------------------------

## 2. Go + Gin

### Démarrer le serveur

``` bash
cd gin-poc
go run main.go
```

### Test 1 --- Vérifier que le serveur fonctionne

``` bash
curl -i http://localhost:8080/health
```

Résultat attendu : `200 OK`.

### Test 2 --- Envoyer un workflow valide

``` bash
curl -i -X POST http://localhost:8080/workflows \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Mon premier workflow",
    "description": "Un workflow de test"
  }'
```

Résultat attendu : `201 Created`.

### Test 3 --- Nom manquant

``` bash
curl -i -X POST http://localhost:8080/workflows \
  -H "Content-Type: application/json" \
  -d '{
    "description": "Workflow sans nom"
  }'
```

Résultat attendu : `400 Bad Request`.

### Test 4 --- Nom trop long

``` bash
curl -i -X POST http://localhost:8080/workflows \
  -H "Content-Type: application/json" \
  -d '{
    "name": "ABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJKLMNOPQRSTUVWXYZ"
  }'
```

Résultat attendu : `400 Bad Request`.

### Test 5 --- Propriété inconnue

``` bash
curl -i -X POST http://localhost:8080/workflows \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Mon workflow",
    "admin": true
  }'
```

Avec le code Gin actuel, le résultat attendu est `201 Created` : le
décodage JSON ignore les propriétés inconnues par défaut.

### Test 6 --- Swagger / OpenAPI

Ouvrir :

-   Swagger : http://localhost:8080/swagger/index.html
-   Le fichier OpenAPI généré se trouve dans `docs/swagger.json` et
    `docs/swagger.yaml`.

------------------------------------------------------------------------

## 3. Python + FastAPI

### Démarrer le serveur

``` bash
cd fastapi-poc
source .venv/bin/activate
uvicorn main:app --reload --port 8080
```

### Test 1 --- Vérifier que le serveur fonctionne

``` bash
curl -i http://localhost:8080/health
```

Résultat attendu : `200 OK`.

### Test 2 --- Envoyer un workflow valide

``` bash
curl -i -X POST http://localhost:8080/workflows \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Mon premier workflow",
    "description": "Un workflow de test"
  }'
```

Résultat attendu : `201 Created`.

### Test 3 --- Nom manquant

``` bash
curl -i -X POST http://localhost:8080/workflows \
  -H "Content-Type: application/json" \
  -d '{
    "description": "Workflow sans nom"
  }'
```

Résultat attendu : `422 Unprocessable Entity`.

### Test 4 --- Nom trop long

``` bash
curl -i -X POST http://localhost:8080/workflows \
  -H "Content-Type: application/json" \
  -d '{
    "name": "ABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJKLMNOPQRSTUVWXYZ"
  }'
```

Résultat attendu : `422 Unprocessable Entity`.

### Test 5 --- Propriété inconnue

``` bash
curl -i -X POST http://localhost:8080/workflows \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Mon workflow",
    "admin": true
  }'
```

Avec le modèle Pydantic actuel, le résultat attendu est `201 Created` :
les propriétés inconnues sont ignorées par défaut.

### Test 6 --- Swagger / OpenAPI

Ouvrir :

-   Swagger : http://localhost:8080/docs
-   ReDoc : http://localhost:8080/redoc
-   OpenAPI JSON : http://localhost:8080/openapi.json

------------------------------------------------------------------------

## 4. Tableau récapitulatif

Résultats attendus avec les implémentations décrites dans les POC :

  Test                         NestJS   Gin   FastAPI
  -------------------------- -------- ----- ---------
  `GET /health`                   200   200       200
  `POST /workflows` valide        201   201       201
  Nom manquant                    400   400       422
  Nom trop long                   400   400       422
  Propriété inconnue              400   201       201

Les codes HTTP diffèrent notamment parce que FastAPI utilise `422` par
défaut pour les erreurs de validation, tandis que les deux autres POC
renvoient ici `400`.
