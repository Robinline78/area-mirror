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
Où le client web doit-il garder la session de l'utilisateur, et comment la
connexion OIDC doit-elle la lui transmettre ?

**Réponse préparée :**\
Voir la section 5 de ce document.

### Gabriel Witkiewicz

**Question technique :**\
Comment conserver un historique d'exécution utile au diagnostic (SYS-OBS)
sans que la base devienne une copie des données personnelles des services
connectés ?

**Réponse préparée :**\
Voir la section 4 de ce document.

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

------------------------------------------------------------------------

## 4. Défense technique --- Gabriel Witkiewicz

### Question

**Comment conserver un historique d'exécution utile au diagnostic (SYS-OBS)
sans que la base devienne une copie des données personnelles des services
connectés ?**

### 4.1. Le problème

- À chaque exécution, le moteur enregistre ce que chaque nœud a reçu et
  produit (tables `workflow_runs` et `run_steps`). C'est ce qui permet de
  comprendre pourquoi un workflow est parti en `ELSE` ou a échoué, et c'est
  la base de SYS-OBS.
- Mais ces valeurs viennent des services connectés : le sujet et
  l'expéditeur d'un mail, le contenu d'une issue d'un projet pro, un nom de
  fichier.
- Après substitution des key paths, les paramètres eux-mêmes contiennent
  ces données : `"Mail de {{ trigger.sender }}"` devient l'adresse en clair.

Résultat : si on stocke tout, la base devient au fil des exécutions une
copie des mails et des projets de chaque utilisateur.

### 4.2. Pourquoi c'est important

Si la base fuite (sauvegarde volée, dump, accès non autorisé), tout cet
historique fuite avec. Il faut donc un équilibre : garder assez
d'information pour diagnostiquer, sans garder le contenu lui-même.

### 4.3. Les solutions possibles

| Solution | Avantage | Problème |
|---|---|---|
| Tout stocker en clair | Diagnostic complet | La base devient une copie des données personnelles. |
| Ne rien stocker | Aucune donnée exposée | Plus de diagnostic, SYS-OBS n'a plus de sens. |
| Chiffrer avec le mot de passe de l'utilisateur | Seul l'utilisateur peut lire | Impossible : les workflows tournent sans lui, et le serveur ne garde que le hash du mot de passe. |
| Chiffrer avec une clé publique, la clé privée protégée par le mot de passe | Le serveur écrit sans pouvoir relire | Voir 4.4. |
| Chiffrer côté serveur, clé dans l'environnement | Simple, protège un dump de la base | C'est la feature SEC-CRYPTO, non retenue. La clé est sur le même serveur que la base. |
| Ne garder que le nécessaire, pendant une durée limitée | Peu de données exposées, diagnostic conservé | Il faut décider, type de nœud par type de nœud, ce qui est nécessaire. |

### 4.4. Pourquoi le chiffrement n'a pas été retenu

La clé publique est la seule piste de chiffrement qui tienne avec des
exécutions sans l'utilisateur, mais elle coûte cher :

- les utilisateurs connectés par OIDC (Google…) n'ont pas de mot de passe
  local ;
- un mot de passe oublié rend tout l'historique illisible ;
- l'administrateur et le dashboard SYS-OBS ne peuvent plus lire le
  contenu, ce qui va contre l'objectif d'observabilité ;
- surtout, les **tokens OAuth sont stockés en clair**
  ([ADR-0002](ADR/ADR-0002-db-schema.md)). Si la base fuite, l'attaquant
  n'a pas besoin de l'historique : avec le token, il lit tous les mails,
  pas seulement ceux passés par un workflow. Chiffrer l'historique en
  laissant les tokens en clair protège le mauvais endroit. Si on chiffre
  un jour, il faut commencer par les tokens.

### 4.5. Le choix fait

**1. Stocker la forme plutôt que le contenu.**

- Pour l'`input` d'un nœud, on garde le paramètre **avant substitution**
  (`"Mail de {{ trigger.sender }}"`), plus la forme des valeurs injectées.
- Pour les valeurs, on garde leur forme : `subject: string(42)`,
  `amount: number`, `attachment: absent`.

Ça suffit pour diagnostiquer : on voit qu'une condition est partie en
`ELSE` parce que `amount` était absent, sans voir le sujet du mail.

**2. Garder quelques éléments utiles, déclarés par le catalogue.**
Chaque type de nœud déclare déjà les clés qu'il publie. On ajoute à
chaque clé une indication : gardée telle quelle (identifiant, date,
statut) ou réduite à sa forme (sujet, contenu, adresse). Pour un mail, on
garde par exemple son identifiant et son heure, pas son sujet. C'est le
connecteur qui décide, et la règle s'écrit dans le HOWTOCONTRIBUTE.

**3. Supprimer l'historique au bout d'une semaine.**
Une tâche planifiée efface les exécutions de plus de 7 jours.

**4. Une exception pour AI-REVIEW.**
Un run en attente de validation humaine (`SUSPENDED`) doit garder son
contexte complet, sinon il ne peut pas reprendre, et la personne qui
valide doit voir les vraies valeurs. On garde donc tout pendant la
review, et on supprime ce contexte dès que le run est validé ou refusé.
C'est un point coordonné avec Kylian.

**5. Ne jamais stocker un objet d'erreur.**
On ne garde que le message, tronqué. Une erreur HTTP contient souvent la
requête, avec le header `Authorization` et donc le token.

### 4.6. Ce qui est fait, et ce qu'il reste

Fait, dans l'exécuteur
([`executor.ts`](../server/src/workflows/engine/executor.ts)) :

- l'enregistrement des steps au fur et à mesure ;
- le message d'erreur seul, avec un test qui vérifie que le token d'un
  faux header n'arrive pas dans l'historique.

Reste à faire :

1. stocker la forme et le paramètre avant substitution, à la place des
   valeurs (aujourd'hui, l'exécuteur stocke encore les valeurs) ;
2. ajouter l'indication « gardée / réduite » aux sorties du catalogue ;
3. la suppression après 7 jours et la purge du contexte AI-REVIEW ;
4. écrire la décision dans un ADR.

### 4.7. Ce que je pourrai montrer en direct

- un workflow s'exécute ; son historique montre le chemin suivi, les
  statuts et la forme des valeurs, mais pas le sujet du mail ;
- un test exécute un workflow avec une valeur sensible et vérifie qu'elle
  n'apparaît nulle part dans `run_steps` ;
- un dump de la table `run_steps`, pour montrer ce qu'un attaquant y
  trouverait.


## 5. Défense technique --- Kylian Gicquel

### Question

**Où le client web doit-il garder la session de l'utilisateur, et comment
la connexion OIDC doit-elle la lui transmettre ?**

### 5.1. Le problème

- A a connexion, le serveur renvoie un jeton de session opaque (`sessionToken`), valable 7 jours. Recuperer ce jeton signifierait se faire passer pour l'utilisateur : créer, modifier ou supprimer ses workflows.

- Le navigateur offre plusieurs endroits pour le garder : la mémoire de la
  page, `sessionStorage`, `localStorage` ou un cookie `HttpOnly`. Chacun
  protège contre une attaque différente.

- La connexion OIDC : après la connexion chez le fournisseur, le navigateur revient sur notre site, et il faut transmettre la session au web à ce moment-là.

### 5.2. Importance

Deux attaques possible pour la session : 

- **XSS** : un script injecté dans la page lit `sessionStorage` ou
  `localStorage`, vole le jeton et l'utilise depuis ailleurs

- **CSRF** : avec un cookie, le navigateur l'envoie tout seul. Un autre site
  peut alors déclencher une requête au nom de l'utilisateur.

Aucune solution ne protége des deux a la fois il faut faire un choix et ajouter les bonnes protections.

### 5.3. Les solutions possibles

| Où garder le jeton | Avantage | Problème |
|---|---|---|
| Mémoire de la page | Rien n'est écrit dans le navigateur | Perdu à chaque rechargement : il faut se reconnecter à chaque F5 |
| `sessionStorage` (aujourd'hui) | Survit au rechargement, effacé à la fermeture de l'onglet | Lisible par tout script de la page (XSS), pas partagé entre onglets |
| `localStorage` | Reste connecté même après fermeture | Lisible par tout script, reste sur un ordinateur partagé |
| Cookie `HttpOnly`, `SameSite=Lax` (ADR-0003) | Aucun script ne peut le lire | Envoyé tout seul (CSRF), demande des changements serveur, et le mobile garde son Bearer |

### 5.4. Le choix

**Pour le MVP : `sessionStorage` + Bearer.**

- Seule transport que le serveur accepte aujourd'hui.

- `sessionStorage` plutôt que `localStorage` : la session ne reste pas sur un ordinateur partagé après la fermeture de l'onglet.

- La déconnexion appelle `POST /auth/logout`. Le serveur révoque la session tout de suite

- Contre le XSS : React affiche les textes sans les interpréter. le jeton n'est jamais écrit dans les logs.

### 5.5. Ce que le projet a déjà montré

- La révocation marche : `GET /auth/me` répond 200 avec le jeton, puis 401 « Session is invalid or expired » après la déconnexion.

- POST /auth/login` répond en JSON. Le web s'est adapté, et l'écart est noté ici.

- Une session expirée ou révoquée affiche « Session expired: log in again. »
  dans le builder et dans « Mes workflows ».

### 5.6. Les limites

**Passer au cookie** : le serveur (Alexis) doit poser le cookie, accepter le cookie pour le web et le Bearer pour le mobile, et vérifier l'origine. À tester : un autre site ne peut pas créer un workflof

**L'OIDC** : utiliser PKCE et `state`, et ne jamais mettre le jeton dans l'URL, car il finirait dans l'historique et dans les logs.

**Le 401** : le web affiche le message mais garde l'ancien jeton. Il devrait déconnecter l'utilisateur et l'envoyer vers la page de connexion.

**Le lien avec SEC-AUTH** (Alexis) : les protections des callbacks et la limite d'essais touchent la même partie.

### 5.7. Démo possible

- Dans les outils du navigateur, `sessionStorage` contient le jeton, et `sessionStorage.getItem('area.session')` le lit. C'est le risque XSS, en vrai.

- La révocation : copier le jeton, se déconnecter, puis le réutiliser avec `curl` sur `/auth/me` donne 401.