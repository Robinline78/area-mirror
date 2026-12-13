# Étude comparative : Frontend

Kylian Gicquel

Milestone 1 (Plan), revue après la soutenance du Plan. Statut : choix retenu, appuyé par trois PoC.

---

## Pourquoi une étude

Le sujet demande trois études : frontend, backend et persistance. Le client mobile a sa propre étude (`etude-mobile.md`), celle-ci ne couvre que le client web.

Le web a un rôle à part dans le projet : c'est le seul endroit où l'on construit les workflows (builder).

Ce que le sujet impose au client web :

- un builder pour assembler un trigger, une condition à deux branches et au moins quatre réactions, avec des références de données du type `{{ trigger.subject }}` ;
- des services, actions et réactions lus depuis `about.json` ;
- le respect du contrat OpenAPI exposé par le serveur ;
- un login local et OIDC, et l'abonnement aux services via OAuth2 ;
- le niveau AA des WCAG, avec un rapport d'audit ;
- au moins deux langues sur le parcours principal ;
- un fonctionnement sur les navigateurs courants ;
- un lancement avec Docker Compose ;
- pas de framework full-stack.

À la soutenance du Plan, on nous a fait remarquer que React, Vue et Angular étaient tous les trois en TypeScript, avec le même modèle : on comparait trois fois la même chose. Nous avons donc repris l'étude avec **trois langages différents**, et chacun a sa PoC.

<br>

---

## Les candidats

On garde trois candidats, un par langage :

- **React** (TypeScript) : la page est construite en HTML par du JavaScript ;
- **Blazor WebAssembly** (C#) : la page est construite en HTML par un runtime .NET en WebAssembly ;
- **Flutter Web** (Dart) : la page est dessinée dans un `<canvas>`, sans HTML. Flutter était aussi candidat dans l'étude mobile.

Ce qu'on a écarté :

- **Vue, Angular, Svelte** : même langage et même modèle que React, ils n'apportent rien de nouveau à la comparaison ;
- **Next.js, Nuxt** : frameworks full-stack, le sujet les déconseille ;
- **Leptos** (Rust) : écosystème web encore jeune et compétence en Rust trop légère.

Les trois candidats donnent des fichiers statiques servis par nginx, donc aucun problème avec Docker Compose. Ils ont aussi tous un générateur de client OpenAPI et de quoi gérer deux langues : ces points ne les départagent pas.

<br>

---

## Les critères

Chaque critère vient d'une exigence du sujet :

- **Builder de workflow (30 %)** : la partie la plus risquée du front, on ne la trouve pas déjà faite;
- **Accessibilité (25 %)** : le niveau AA est exigé, avec un rapport d'audit;
- **Sécurité (20 %)** : le builder affiche du contenu qui ne vient pas de nous (sujet d'un mail, nom de fichier);
- **Prise en main (15 %)** : apprendre un nouveau langage (C# ou Dart) avant le MVP du 21/12 serait trop risqué;
- **Poids de la page (10 %)** : le site doit marcher sur les navigateurs courants, y compris avec une connexion moyenne.

5 = répond au besoin sans effort, 
4 = avec un point d'attention, 
3 = faisable avec du travail en plus, 
2 = gros risque.

<br>

---

## Comparaison

### Builder de workflow

- **React : 5.** React Flow est la référence pour les éditeurs de nœuds, avec le clavier et ARIA documentés.
- **Blazor : 3.** Z.Blazor.Diagrams existe, mais il est beaucoup moins utilisé : risque de tomber sur un manque en plein projet. Ça nous est arrivé dans la PoC : sa dernière version (3.0.5) n'affiche plus les liens avec .NET 10, on a dû revenir à la 3.0.4.1.
- **Flutter Web : 2.** Pas d'équivalent sérieux, il faudrait dessiner nous-mêmes les nœuds et les liens.

### Accessibilité

- **React : 4.** Du HTML classique, qu'on audite directement avec axe ou Lighthouse. Le point d'attention : rendre le builder utilisable au clavier. L'audit de la PoC a aussi trouvé un défaut : le petit lien « React Flow » en bas du graphe n'a pas assez de contraste, ça se corrige en CSS.
- **Blazor : 4.** Pareil, Blazor produit du vrai HTML.
- **Flutter Web : 2.** Tout est dans un `<canvas>`. Les lecteurs d'écran et les outils d'audit ne voient rien tant qu'on n'active pas l'accessibilité, désactivée par défaut sur le web. Dans la PoC, sans cette ligne, les cinq tests échouent. Et même activée, axe n'a pas pu vérifier 13 éléments (contre 2 pour Blazor) : il faudrait les auditer à la main.

### Sécurité

- **React : 4.** Tout est échappé par défaut, mais il est possible d'insérer du HTML brut avec `dangerouslySetInnerHTML`.
- **Blazor : 4.** Pareil, échappé par défaut sauf avec `MarkupString`.
- **Flutter Web : 5.** Le texte est dessiné dans le canvas : pas de HTML, pas d'injection.

### Prise en main

- **React : 5.** J'ai déjà fait plusieurs applications en React et Next.js.
- **Blazor : 2.** Nouveau langage et nouveau framework.
- **Flutter Web : 2.** Pareil.

### Poids de la page

Mesuré sur le build de chaque PoC (taille compressée).

- **React : 5.** 131 Ko.
- **Blazor : 3.** 2,9 Mo, à cause du runtime .NET. C'est 22 fois plus que React, mais le navigateur le garde en cache après la première visite.
- **Flutter Web : 3.** 3,6 Mo, à cause du moteur de dessin. Même remarque.

### Synthèse

| Critère | Poids | React | Blazor | Flutter Web |
|---|---|---|---|---|
| Builder de workflow | 30 | 5 | 3 | 2 |
| Accessibilité | 25 | 4 | 4 | 2 |
| Sécurité | 20 | 4 | 4 | 5 |
| Prise en main | 15 | 5 | 2 | 2 |
| Poids de la page | 10 | 5 | 3 | 3 |
| **Total** | 100 | **4,55** | **3,30** | **2,70** |

Le total est la somme des notes multipliées par leur poids, divisée par 100.

<br>

---

## Sécurité côté web

Ce qui compte le plus pour nous, c'est que du contenu tiers (un mail, un nom de fichier) ne puisse jamais s'exécuter dans la page. Le reste ne dépend pas du framework :

1. Jamais de HTML brut inséré dans la page. Les valeurs et les key paths sont affichés comme du texte.
2. Les liens qui viennent de données tierces sont filtrés : seulement `http` et `https`.
3. Session dans un cookie `HttpOnly` plutôt que dans `localStorage` : une XSS ne pourra pas la voler.
4. Les callbacks OAuth arrivent sur le serveur, pour que le navigateur ne voie jamais les tokens des services. Le front ne suit que des redirections présentes dans une liste fixe.
5. CSP stricte
6. Le client ne fait qu'une pré-validation des workflows. C'est le serveur qui décide.
7. `npm audit` tournera dans la CI.

<br>

---

## PoC

Les PoC sont dans `poc/frontend/` (`react/`, `blazor/`, `flutter/`). La même page est écrite trois fois : un workflow d'exemple (un trigger Gmail, une condition, quatre réactions dans la branche oui et une dans la branche non) et un champ pour écrire un message avec des key paths.

```sh
cd poc/frontend
./run.sh
./run.sh blazor
```

Chaque PoC écrit ses résultats dans `results/` (`react.txt`, `blazor.txt`, `flutter.txt`).

| Test | React | Blazor | Flutter Web |
|---|---|---|---|
| Le workflow s'affiche avec ses deux branches | Oui, avec React Flow | Oui, avec Z.Blazor.Diagrams 3.0.4.1 | Oui, dessiné à la main |
| `{{ trigger.subject }}` accepté, `{{ trigger.password }}` et `{{ node_4.event_id }}` refusés | Oui | Oui | Oui |
| Le sujet `<img src=x onerror=alert(1)>` reste du texte | Oui | Oui | Oui |
| Audit axe : violations WCAG AA | 1 (contraste du lien React Flow) | 0 | 0, mais seulement avec l'accessibilité activée à la main |
| Éléments qu'axe n'a pas pu vérifier | 8 | 2 | 13 |
| Poids au premier chargement (gzip) | 131 Ko | 2,9 Mo | 3,6 Mo |
| Lignes de code de la page | 51 | 67 | 115 |

Limites : tout est en dur (pas de serveur, pas de vrai `about.json`), et un audit automatique ne remplace pas des tests à la main, au clavier et avec un lecteur d'écran.

<br>

---

## Notre choix

Nous partons sur **React avec Vite**, en TypeScript, avec un client API généré depuis l'OpenAPI.

- Le builder est la partie la plus risquée, et React Flow est ce qui existe de plus abouti pour ça. Blazor n'a qu'une bibliothèque peu utilisée, Flutter Web rien du tout.
- React produit du HTML qu'on audite directement, Flutter Web non.
- Je connais déjà bien React.

En bonus, le mobile est parti sur React Native : on pourra partager les types de l'API et les traductions.

On reviendra sur ce choix si React Flow ne permet pas de faire un builder accessible au clavier.

**Authentification :** la décision est documentée dans
[`ADR-0003`](ADR/ADR-0003-authentication-sessions.md). Le MVP utilise une
session opaque ; le web doit la transporter dans un cookie `HttpOnly` et le
mobile dans un Bearer conservé avec SecureStore. Le backend renvoie actuellement
le jeton opaque dans le JSON pour tous les clients ; le cookie web reste à
implémenter.

<br>

---

## Sources

- Sujet AREA : `area-project.pdf` (v6.4.0)
- React Flow : https://reactflow.dev
- Z.Blazor.Diagrams : https://blazor-diagrams.zhaytam.com
- Flutter Web, accessibilité : https://docs.flutter.dev/platform-integration/web
- WCAG 2.2 : https://www.w3.org/TR/WCAG22/
- OWASP, XSS Prevention Cheat Sheet : https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html
