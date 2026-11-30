# Étude comparative : Frontend

Kylian Gicquel

Milestone 1 (Plan). Statut : choix retenu, appuyé par la PoC.

---

## Pourquoi une étude

Le sujet demande trois études : frontend, backend et persistance. Le client mobile a sa propre étude (`doc/benchmark-mobile.md`), celle-ci ne couvre donc que le client web.

Le web a un rôle à part dans le projet : c'est le seul endroit où l'on construit les workflows (le builder). Le mobile, lui, sert seulement à les suivre.

Ce que le sujet impose au client web :

- un builder pour assembler un trigger, une condition à deux branches et au moins quatre réactions, avec des références de données du type `{{ trigger.subject }}` ;
- des services, actions et réactions lus depuis `about.json`, pas codés en dur ;
- le respect du contrat OpenAPI exposé par le serveur ;
- un login local et OIDC, et l'abonnement aux services via OAuth2 ;
- le niveau AA des WCAG, avec un rapport d'audit ;
- au moins deux langues sur le parcours principal ;
- un fonctionnement sur les navigateurs courants ;
- un lancement avec Docker Compose ;
- pas de framework full-stack.

<br>

---

## Les candidats

Nous avons retenu trois frameworks, tous utilisés en SPA : une application qui tourne entièrement dans le navigateur et ne fait qu'appeler l'API du serveur.

1. **React**, avec Vite.

2. **Vue 3**, avec Vite.

3. **Angular.**

Deux options ont été écartées dès le départ.

Next.js, Nuxt et SvelteKit en mode serveur sont des frameworks full-stack, et le sujet les déconseille. C'est dommage pour Next.js, que je connais bien, mais React avec Vite permet de garder toute cette expérience sans la partie serveur, qui revient à l'application server.

Flutter Web dessine toute l'interface dans un `<canvas>`. Son accessibilité repose sur un arbre sémantique désactivé par défaut sur le web (il faut cliquer sur un bouton caché, ou l'activer dans le code avec `SemanticsBinding.instance.ensureSemantics()`), et les outils d'audit voient mal le contenu d'un canvas. Avec un niveau AA exigé et audité, c'était un risque trop important.

<br>

---

## Les critères

| Critère | Pourquoi | Poids |
|---|---|---|
| Couverture des besoins | Le builder est la partie la plus risquée de tout le front | 25 % |
| Accessibilité | WCAG AA exigé et audité | 15 % |
| Sécurité | Session, callbacks OAuth, contenu tiers affiché dans le builder | 20 % |
| Compétences de l'équipe | MVP dans quatre semaines, peu de temps pour apprendre | 20 % |
| Contrat OpenAPI | Un client généré ne compile plus si le serveur change | 10 % |
| Cohérence avec le mobile | Partager les types de l'API et les traductions avec l'app Android | 5 % |
| Écosystème | Documentation, communauté, maintenance | 5 % |


Le build n'est pas un critère : les trois produisent des fichiers statiques servis par nginx, ce qui ne pose aucune difficulté avec Docker Compose.

<br>

---

## Comparaison

### Couverture des besoins

Le builder est ce qui nous inquiète le plus.

React a React Flow, la référence pour les éditeurs de nœuds : nœuds personnalisés, connexions, validation, navigation au clavier. **Note : 5.**

Vue a Vue Flow, un portage communautaire inspiré de React Flow, qui fait le travail. **Note : 4.**

Angular a des bibliothèques comme ngx-vflow ou Foblex Flow, plus jeunes et beaucoup moins utilisées. On risquerait de tomber sur un manque au milieu du projet. **Note : 3.**

Pour le reste (formulaires générés depuis `about.json`, liste des workflows, historique), les trois s'en sortent aussi bien.

### Accessibilité

Les trois produisent du HTML classique, que les outils d'audit comme axe ou Lighthouse analysent directement.

React Flow documente un support du clavier et d'ARIA. **Note : 4.**

Vue s'audite avec les mêmes outils. **Note : 4.**

Angular fournit en plus le module d'accessibilité de son CDK (gestion du focus, annonces pour les lecteurs d'écran). **Note : 4.**


### Sécurité

Le détail est dans la partie suivante. En résumé : **4** pour React, **4** pour Vue, **5** pour Angular.

Angular prend un point de plus parce qu'il protège davantage par défaut : il nettoie automatiquement le HTML et les URL insérés dans la page, et son client HTTP gère tout seul la protection CSRF. Avec React ou Vue, c'est à nous de le mettre en place.

### Compétences de l'équipe

J'ai déjà réalisé plusieurs applications et sites en React et Next.js, avec du SQL. Je peux être productif dès la première semaine. **Note : 5.**

Vue ressemble à React, mais reste un autre framework avec sa propre façon d'écrire les composants. **Note : 3.**

Angular demande d'apprendre beaucoup de choses en même temps : modules, injection de dépendances, RxJS. **Note : 2.**


### Contrat OpenAPI

Les trois sont en TypeScript, et les générateurs de client ne manquent pas : openapi-typescript avec openapi-fetch, orval ou @hey-api/openapi-ts, et openapi-generator a aussi une cible dédiée à Angular. Si un champ est renommé côté serveur, le client ne compile plus et on le voit tout de suite. **Note : 5 pour les trois.**

### Cohérence avec le mobile

Ça dépend du choix fait dans l'étude mobile. Si le mobile part sur React Native, React est le plus cohérent : même façon de penser les composants, même librairie de traduction (i18next), mêmes types générés. **Note : 5.**

Avec Vue ou Angular, on pourrait toujours partager les types TypeScript, mais rien de plus. **Note : 3 pour les deux.**

### Écosystème

React a la plus grosse communauté et le plus grand choix de bibliothèques. **Note : 5.**

Vue est porté par son équipe principale, Angular par Google avec des versions maintenues sur la durée. **Note : 4 pour les deux.**

### Synthèse

| Critère | Poids | React | Vue | Angular |
|---|---|---|---|---|
| Couverture des besoins | 25 | 5 | 4 | 3 |
| Accessibilité | 15 | 4 | 4 | 4 |
| Sécurité | 20 | 4 | 4 | 5 |
| Compétences | 20 | 5 | 3 | 2 |
| Contrat OpenAPI | 10 | 5 | 5 | 5 |
| Cohérence avec le mobile | 5 | 5 | 3 | 3 |
| Écosystème | 5 | 5 | 4 | 4 |
| **Total** | 100 | **4,65** | **3,85** | **3,60** |

Le total est la somme des notes multipliées par leur poids, divisée par 100.

<br>

---

## Sécurité

Nous avons regardé les menaces qui touchent directement le client web.

### XSS

Le builder et l'historique affichent du contenu qui ne vient pas de nous : le sujet d'un mail, un nom de fichier, des `{{ key paths }}` saisis par l'utilisateur.

React échappe tout par défaut. Le risque n'existe qu'avec `dangerouslySetInnerHTML` ou des liens en `javascript:`.

Vue échappe aussi par défaut, sauf avec `v-html`. À noter : Vue utilise la même syntaxe `{{ }}` que nos key paths. Ce n'est pas dangereux avec des templates compilés à l'avance, mais ça peut prêter à confusion.

Angular échappe par défaut et nettoie automatiquement ce qu'on insère comme HTML ou comme URL.

### Stockage de la session

Ici, le framework ne change rien. Le mieux est un cookie `HttpOnly`, `Secure` et `SameSite` posé par le serveur : JavaScript ne peut pas le lire, donc une XSS ne peut pas le voler. On évite `localStorage`.


### OAuth des services

Quand un utilisateur s'abonne à un service, le fournisseur le renvoie vers notre callback. Ce callback doit arriver sur le serveur, pas sur le front : comme ça, le navigateur ne voit jamais les tokens des services. Le front se contente de lancer le parcours et d'afficher le résultat.

Le front ne redirige jamais vers une adresse lue dans l'URL (un paramètre `?next=...` par exemple) sans la comparer à une liste fixe. Sinon, quelqu'un pourrait se servir de notre site pour renvoyer un utilisateur vers une page piégée.

### Dépendances

Les trois frameworks s'installent via npm et tirent beaucoup de paquets. Plus il y en a, plus le risque que l'un d'eux soit vulnérable ou compromis est grand. Il faudra les scanner régulièrement.


### Nos règles côté web

1. Jamais de HTML brut inséré dans la page, donc pas de `dangerouslySetInnerHTML`. Les valeurs et les key paths sont affichés comme du texte.
2. Les liens qui viennent de données tierces sont filtrés : seulement `http` et `https`.
3. Session dans un cookie `HttpOnly` (à confirmer avec le backend), jeton CSRF sur les requêtes qui modifient des données.
4. Les callbacks OAuth arrivent sur le serveur, et le front ne suit que des redirections présentes dans une liste fixe.
5. CSP stricte avec `frame-ancestors 'none'`.
6. Le client ne fait qu'une pré-validation, pour le confort de l'utilisateur. C'est le serveur qui décide si un workflow est valide.
7. `npm audit` (ou un outil équivalent) tourne dans la CI.

<br>

---

## Expérimentations et résultats

La PoC est dans `poc/frontend/`, tout le code tient dans `main.jsx`. Elle ne commence pas le produit : elle vérifie trois affirmations de cette étude.

### Ce que nous avons testé

**React Flow affiche notre modèle de workflow.** On lui donne une liste de 7 nœuds et 6 liens : un trigger Gmail, une condition, quatre réactions dans la branche « oui » et une dans la branche « non ». Le schéma s'affiche sans qu'on ait rien dessiné nous-mêmes. Il est en lecture seule, sans glisser-déposer : la saisie se fait dans un champ de formulaire.

**Les key paths sont vérifiés.** Le message de `node_3` n'accepte que les clés publiées par les nœuds exécutés avant lui.

| Saisie | Résultat observé |
|---|---|
| `{{ trigger.subject }}` | accepté, l'aperçu s'affiche |
| `{{ trigger.password }}` | refusé : le trigger ne publie pas cette clé |
| `{{ node_4.event_id }}` | refusé : `node_4` s'exécute après `node_3` |

**Rien n'est exécuté.** Le sujet du mail d'exemple contient `<img src=x onerror=alert(1)>`. Dans l'aperçu, il s'affiche comme du texte et aucune alerte ne s'ouvre. React échappe la valeur, et la substitution n'est qu'un remplacement de texte.

### Mesures

Relevées le 30/11/2026 sur la PoC.

| Mesure | Résultat |
|---|---|
| Versions | React 19.3.1, React Flow 12.12.1, Vite 7.3.8 |
| Durée du build de production | 0,8 seconde |
| Taille du JavaScript | 411,9 Ko, soit 131,6 Ko compressé (gzip) |
| Paquets installés | 84 |
| Vulnérabilités (`npm audit`) | 0 |

### Ce que ça confirme

La note de 5 sur la couverture des besoins tient : React Flow affiche directement le modèle imposé par le sujet, avec ses deux branches.

La note de 4 en sécurité tient aussi : l'échappement par défaut de React a bloqué le HTML piégé sans aucun code de notre part, tant qu'on respecte la règle de ne jamais insérer de HTML brut.

Vérifier les key paths côté client prend quelques lignes. C'est un confort pour l'utilisateur : le serveur refera la même vérification à l'enregistrement.

### Limites

- Tout est en dur : pas de serveur, pas de vrai `about.json`, et la liste des clés autorisées est écrite à la main.
- L'accessibilité n'a pas été mesurée sur la PoC. L'audit avec axe sera fait sur le vrai client.
- Vue et Angular n'ont pas été testés en pratique : leurs notes reposent sur la documentation.
- 84 paquets pour une seule page : le vrai client en aura davantage (routage, client API, traductions), il faudra relancer `npm audit` régulièrement.

<br>

---

## Notre choix

Nous partons sur **React avec Vite**, en TypeScript, avec un client API généré depuis l'OpenAPI.

Ce qui a fait la différence :

- le builder est la partie la plus risquée, et React Flow est ce qui existe de plus abouti pour ça, clavier et ARIA compris ;
- je connais déjà bien React, ce qui réduit le risque pour un MVP dans quatre semaines ;
- le HTML produit s'audite directement avec les outils d'accessibilité ;
- si le mobile part sur React Native, on partage les types et les traductions ;
- la PoC montre que React Flow affiche notre modèle de workflow et que les données tierces restent du texte.

Nous reviendrons sur ce choix si React Flow ne permet pas de construire un builder accessible au clavier.

<br>

---

## Ce qui reste ouvert

**Le mode d'authentification.** Cookie de session ou token Bearer : c'est à décider avec l'étude backend.

**Le lien avec le mobile.** Si l'étude mobile retient React Native, on mettra en commun le client API généré et les fichiers de traduction.


<br>

---

## Sources

- Sujet AREA : `area-project.pdf` (v6.4.0)
- React Flow : https://reactflow.dev
- Vue Flow : https://vueflow.dev
- Angular, sécurité : https://angular.dev/best-practices/security
- Flutter, accessibilité : https://docs.flutter.dev (section Accessibility)
- WCAG 2.2 : https://www.w3.org/TR/WCAG22/
- WCAG 2.2, critère 2.5.7 : https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html
- OWASP, XSS Prevention Cheat Sheet : https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html
