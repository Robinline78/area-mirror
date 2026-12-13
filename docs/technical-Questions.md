# Questions techniques individuelles --- Projet AREA

  -----------------------------------------------------------------------
  Information                         Valeur
  ----------------------------------- -----------------------------------
  Livrable                            Préparation des défenses
                                      individuelles --- Final

  Projet                              AREA

  Équipe                              4 membres

  Objectif                            Identifier une question technique
                                      importante par membre et préparer
                                      une réponse argumentée
  -----------------------------------------------------------------------

## 1. Questions techniques de l'équipe

Chaque membre doit identifier une question technique importante liée au
projet AREA. Cette question sert de fil conducteur à sa défense
individuelle lors du Final.

Les questions doivent porter sur un véritable choix, une difficulté ou
un mécanisme technique du projet. Le membre doit être capable
d'expliquer le problème, les solutions possibles, le choix effectué et
ses conséquences dans AREA.

### Alexis Bezzaouya Lemonnier

**Question technique :**\
Comment garantir une validation stricte des données entrantes dans une
API REST afin d'empêcher l'envoi de données invalides ou de propriétés
non autorisées ?

**Réponse préparée :**\
Voir la section 2 de ce document.

### Kylian Gicquel

**Question technique :**\
À définir.

**Réponse préparée :**\
À compléter.

### Gabriel Witkiewicz

**Question technique :**\
À définir.

**Réponse préparée :**\
À compléter.

### Robin Wipff

**Question technique :**\
Comment l'application mobile peut-elle parler de façon sûre au serveur
quand celui-ci tourne sur un PC du réseau local, en HTTP, sans nom de
domaine ni certificat ?

**Réponse préparée :**\
Voir la section 3 de ce document.

------------------------------------------------------------------------

## 2. Défense technique --- Alexis Bezzaouya Lemonnier

### Question

**Comment garantir une validation stricte des données entrantes dans une
API REST afin d'empêcher l'envoi de données invalides ou de propriétés
non autorisées ?**

### 2.1. Pourquoi la validation des entrées est-elle nécessaire ?

Une API REST reçoit des données provenant de clients externes :
navigateur web, application mobile ou autre service. Le backend ne doit
jamais considérer ces données comme fiables.

Un client peut envoyer :
- un champ obligatoire absent
- une chaîne trop longue
- un nombre à la place d'une chaîne
- une valeur qui ne respecte pas le format attendu
- une propriété supplémentaire qui ne fait pas partie du contrat de l'API
- une valeur destinée à modifier un champ auquel l'utilisateur ne devrait pas avoir accès.

Sans validation côté serveur, ces données peuvent provoquer des erreurs,
rendre les données incohérentes ou permettre des comportements non
prévus par l'application.

La validation côté frontend améliore l'expérience utilisateur, mais elle
ne remplace jamais celle du backend : un client peut contourner les
contrôles de l'interface et envoyer directement une requête HTTP.

**Principe à retenir : le backend doit vérifier lui-même chaque donnée
reçue avant de l'utiliser.**

### 2.2. Qu'est-ce qu'un DTO ?

DTO signifie *Data Transfer Object*, c'est-à-dire « objet de transfert
de données ».

Un DTO définit la structure des données qu'une route API accepte ou
renvoie. Il sert de contrat entre le client et le serveur.

Exemple pour la création d'un workflow AREA :

``` json
{
  "name": "Mon workflow",
  "description": "Un workflow de démonstration"
}
```

Le DTO peut définir les règles suivantes : - `name` est obligatoire ; -
`name` doit contenir entre 1 et 100 caractères ; - `description` est
facultatif ; - `description` ne doit pas dépasser 500 caractères ; -
aucune autre propriété n'est autorisée.

Le DTO permet donc de ne pas accepter directement n'importe quel objet
JSON envoyé par le client.

### 2.3. Comment les trois frameworks réalisent-ils cette validation ?

Les trois POCs backend d'AREA ont permis d'étudier les mécanismes de
validation et leur comportement face aux entrées incorrectes.

#### A. NestJS --- TypeScript

NestJS utilise généralement des classes DTO associées à
`class-validator`, `class-transformer` et au `ValidationPipe`.

Exemple de DTO :

``` typescript
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateWorkflowDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}
```

Le `ValidationPipe` peut être configuré globalement :

``` typescript
app.useGlobalPipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
);
```

Rôle des options :

-   `whitelist: true` : conserve uniquement les propriétés qui disposent
    de décorateurs de validation dans le DTO.
-   `forbidNonWhitelisted: true` : rejette la requête si elle contient
    une propriété non déclarée, au lieu de simplement l'ignorer.
-   `transform: true` : permet de transformer les données reçues vers
    les types attendus lorsque cela est possible.

Avec cette configuration, une propriété supplémentaire comme
`admin: true` provoque une réponse `400 Bad Request`.

**Point important :** le rejet des propriétés inconnues n'est pas
automatique dans NestJS. Il dépend de la configuration explicite du
`ValidationPipe` et des décorateurs présents sur le DTO.

#### B. Gin --- Go

Gin propose la liaison des données HTTP vers des structures Go avec
`ShouldBindJSON`. La validation s'appuie notamment sur les tags déclarés
dans les structures.

Exemple :

``` go
type CreateWorkflowDTO struct {
    Name        string `json:"name" binding:"required,min=1,max=100"`
    Description string `json:"description" binding:"omitempty,max=500"`
}
```

Les tags indiquent les contraintes à vérifier : - `required` : le champ
doit être présent et non vide selon le validateur ; - `min=1` : longueur
minimale ; - `max=100` : longueur maximale ; - `omitempty` : les règles
suivantes ne s'appliquent pas si le champ est absent ou vide.

Exemple de liaison :

``` go
var workflow CreateWorkflowDTO

if err := c.ShouldBindJSON(&workflow); err != nil {
    c.JSON(http.StatusBadRequest, gin.H{
        "error": err.Error(),
    })
    return
}
```

**Limite importante :** les propriétés JSON inconnues sont ignorées par
défaut lors de cette liaison. Pour les rejeter, il faut ajouter une
configuration ou un traitement spécifique, par exemple utiliser
`json.Decoder` avec `DisallowUnknownFields()` puis déclencher la
validation de la structure.

Le comportement dépend donc du code ajouté autour de Gin :
`ShouldBindJSON` ne rejette pas, à lui seul, les propriétés inconnues.

#### C. FastAPI --- Python

FastAPI s'appuie sur Pydantic pour définir les modèles et valider
automatiquement les données reçues.

Exemple :

``` python
from pydantic import BaseModel, ConfigDict, Field

class CreateWorkflowDTO(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=500)
```

Les contraintes sont définies directement dans le modèle : - `str` :
valeur de type chaîne ; - `min_length=1` : longueur minimale ; -
`max_length=100` : longueur maximale ; - `str | None` : chaîne ou valeur
nulle ; - `extra="forbid"` : rejette les propriétés supplémentaires.

**Point important :** par défaut, Pydantic ignore les propriétés
supplémentaires (`extra='ignore'`). Pour les rejeter, il faut donc
configurer explicitement `ConfigDict(extra="forbid")`.

FastAPI renvoie généralement `422 Unprocessable Entity` lorsqu'une
validation du corps de requête échoue.

### 2.4. Comparaison des comportements

  ----------------------------------------------------------------------------------------------------
  Point comparé     NestJS                         Gin                    FastAPI
  ----------------- ------------------------------ ---------------------- ----------------------------
  Définition du     Classes DTO                    Structs Go             Modèles Pydantic
  contra

  Validation des    `class-validator`              Tags `binding`         Pydantic
  champs

  Champs            Décorateurs comme              `binding:"required"`   Champs requis du modèle
  obligatoires      `@IsNotEmpty()`

  Longueur maximale `@MaxLength()`                 `max=...`              `Field(max_length=...)`

  Propriétés        Rejet avec                     Ignorées par défaut ;  Ignorées par défaut ; rejet
  inconnues         `forbidNonWhitelisted: true`   rejet avec code        avec `extra="forbid"`
                                                   additionnel

  Réponse           `400 Bad Request`              `400 Bad Request` avec `422 Unprocessable Entity`
  habituelle en cas                                `ShouldBindJSON`
  d'erreur de
  validation
  ----------------------------------------------------------------------------------------------------

Les codes HTTP ne sont pas identiques, mais ils signalent tous qu'une
requête ne respecte pas les attentes de l'API. Il est possible de
personnaliser ces réponses pour harmoniser le comportement de l'API.

### 2.5. Exemple concret appliqué à AREA

Imaginons qu'un utilisateur connecté crée un workflow et envoie cette
requête :

``` http
POST /workflows
Content-Type: application/json
```

``` json
{
  "name": "Workflow de test",
  "description": "Déclenche une action",
  "admin": true
}
```

La propriété `admin` ne fait pas partie du DTO de création d'un
workflow.

Si le backend accepte aveuglément cet objet, il risque de traiter une
donnée qui n'aurait jamais dû être fournie par le client. Selon la
manière dont les données sont ensuite utilisées, cela pourrait créer une
faille ou une incohérence.

Avec une validation stricte : - NestJS rejette la requête si
`forbidNonWhitelisted` est activé ; - Gin doit être configuré pour
refuser les propriétés JSON inconnues ; - FastAPI doit utiliser
`ConfigDict(extra="forbid")`.

Le backend refuse alors la requête avant de poursuivre le traitement
métier.

Il faut également contrôler les droits de l'utilisateur côté serveur. La
validation du DTO ne remplace pas l'autorisation : même si une propriété
est correctement typée, cela ne signifie pas que l'utilisateur a le
droit de modifier la ressource concernée.

### 2.6. Pourquoi cette validation est-elle importante pour AREA ?

AREA permet de créer et d'exécuter des workflows composés de
déclencheurs, d'actions et de paramètres.

Les données reçues par le backend peuvent donc concerner : - la création
et la modification d'un workflow ; - les nœuds et leurs paramètres ; -
les connexions entre les étapes ; - l'activation ou la désactivation
d'un workflow ; - les informations nécessaires à l'exécution.

Une donnée incorrecte peut entraîner un workflow invalide, une erreur
pendant son exécution ou une modification non prévue.

La validation doit donc être appliquée à chaque frontière d'entrée de
l'API, avec des règles adaptées à chaque opération. Elle doit être
complétée par des contrôles métier et des vérifications d'autorisation.

### 2.7. Conclusion et défense du choix technique

Les trois frameworks permettent de valider les données reçues par une
API REST, mais ils ne proposent pas exactement la même approche.

-   **NestJS** fournit une approche structurée autour des DTOs, des
    décorateurs et d'un `ValidationPipe` configurable.
-   **Gin** offre une solution légère avec les structures Go et les tags
    de validation, mais certaines règles strictes nécessitent du code
    complémentaire.
-   **FastAPI** propose une validation intégrée reposant sur les modèles
    Pydantic, avec une configuration explicite pour rejeter les champs
    supplémentaires.

Pour AREA, NestJS a été retenu notamment parce que son approche DTO et
son système de validation s'intègrent à une architecture TypeScript
cohérente avec le frontend React.

Le POC NestJS a vérifié la validation des champs et le rejet des
propriétés inconnues avec la configuration retenue. Ce test démontre le
fonctionnement de la validation dans le POC ; il ne constitue pas, à lui
seul, une démonstration de la sécurité globale de l'application.

------------------------------------------------------------------------

## 3. Défense technique --- Robin Wipff

### Question

**Comment l'application mobile peut-elle parler de façon sûre au serveur
quand celui-ci tourne sur un PC du réseau local, en HTTP, sans nom de
domaine ni certificat ?**

### 3.1. Le problème

- Le sujet demande que l'utilisateur puisse choisir l'adresse du serveur
  dans l'app mobile.
- Notre serveur tourne avec Docker Compose sur un PC. Il répond en HTTP,
  par exemple `http://192.168.1.10:3000`. Sans nom de domaine, pas de
  certificat, donc pas de HTTPS.
- Android bloque le HTTP dans l'APK finale (build « release »). Il ne
  l'accepte que pendant le développement.

Résultat : l'APK construite par notre stack ne pouvait pas joindre notre
propre serveur.

### 3.2. Pourquoi c'est important

En HTTP, rien n'est chiffré : le mot de passe passe en clair à la
connexion, puis le token de session à chaque requête. Une personne sur le
même Wi-Fi peut les lire et se faire passer pour l'utilisateur.

Il faut donc trouver un équilibre : que la démo marche sans Internet,
sans jamais envoyer ces données en clair sur Internet.

### 3.3. Les solutions possibles

| Solution | Avantage | Problème |
|---|---|---|
| Garder HTTPS obligatoire | Le plus sûr | Il faut un domaine et un vrai certificat : serveur en ligne ou tunnel. La démo dépend d'Internet. |
| Accepter HTTP partout | Le plus simple | Le token peut passer en clair sur Internet. |
| Accepter HTTP seulement vers le réseau local | La démo marche, Internet reste en HTTPS | Sur le réseau local, les données restent en clair. |
| Certificat fait maison, que l'app reconnaît | HTTPS même en local | L'adresse du PC change selon le réseau, et chaque installation aurait son propre certificat. À étudier. |

### 3.4. Le choix fait

HTTP est accepté seulement vers une adresse du réseau local : `localhost`,
`10.x.x.x`, `172.16.x.x` à `172.31.x.x` et `192.168.x.x`. Toute autre
adresse doit être en `https://`. La décision est écrite dans
[ADR-0004](ADR/ADR-0004-http-reseau-local.md).

En pratique :

- `mobile/app.json` autorise le HTTP dans Android ;
- Android ne sait pas faire le tri par adresse IP, c'est donc notre code
  qui le fait quand l'utilisateur tape l'adresse :
  `mobile/src/api/address.ts`, testé dans `address.test.ts`.

Ce qu'on accepte : sur le réseau local, le mot de passe et le token
passent en clair. Pour la démo, on utilise un réseau qu'on contrôle (le
partage de connexion d'un téléphone), pas le Wi-Fi de l'école.

Ce choix change celui de l'étude mobile, qui imposait HTTPS dans l'APK
finale. C'est en préparant le MVP qu'on a vu que cette règle empêchait
l'APK de joindre notre serveur.

### 3.5. Ce que je vais encore creuser

1. **Le certificat fait maison** : essayer de créer un certificat pour la
   stack, le faire reconnaître par l'app, et noter ce que ça coûte.
2. **Les redirections** : le filtre ne vérifie que l'adresse tapée. Si le
   serveur renvoie vers une autre adresse en HTTP, l'app la suit sans
   vérifier. Il faut bloquer les redirections et ajouter un test.
3. **Le lien avec SEC-AUTH** (Alexis) : cette limite doit apparaître dans
   les preuves de la feature.

### 3.6. Ce que je pourrai montrer en direct

- l'APK se connecte au serveur lancé avec Docker Compose ;
- une adresse publique en `http://` est refusée par l'app ;
- les tests du filtre passent (`npm test` dans `mobile/`).
