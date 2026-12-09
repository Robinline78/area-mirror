# PoC frontend

La même page est écrite trois fois : en **React** (TypeScript), en **Blazor WebAssembly** (C#) et en
**Flutter Web** (Dart). Elle contient :

- un workflow d'exemple : trigger Gmail, condition, quatre réactions dans la branche oui et une dans la branche non ;
- un champ pour écrire le message de `node_3`, avec des key paths
- un aperçu du message

| Techno | Page | Graphe |
|---|---|---|
| React | [`react/main.jsx`](react/main.jsx) | React Flow |
| Blazor | [`blazor/App.razor`](blazor/App.razor) | Z.Blazor.Diagrams |
| Flutter Web | [`flutter/lib/main.dart`](flutter/lib/main.dart) | Rien d'équivalent : dessiné à la main, en colonnes |

## Lancer

Seul Docker est nécessaire.

```sh
./run.sh # les trois PoC
./run.sh blazor # une seule : react, blazor ou flutter
```

Pour chaque, le script construit la page, la sert avec nginx (comme dans le vrai projet),
puis lance les tests dans un Chromium. Il écrit un rapport dans `results/` : `react.txt`,
`blazor.txt` et `flutter.txt`.

## Les tests

Les mêmes tests pour les trois, dans [`tests/poc.spec.js`](tests/poc.spec.js).

| # | Ce qu'il vérifie | Critère de l'étude |
|---|---|---|
| 1 | Le workflow s'affiche avec ses deux branches | Builder |
| 2 | `{{ trigger.subject }}` est accepté ; `{{ trigger.password }}` (clé non publiée) et `{{ node_4.event_id }}` (nœud exécuté après) sont refusés | Builder |
| 3 | Le HTML piégé reste du texte : aucune alerte, aucune image créée | Sécurité |
| 4 | Audit axe, règles WCAG A et AA | Accessibilité |
| 5 | Ce que le navigateur télécharge au premier chargement | Poids de la page |

Pour voir l'accessibilité de Flutter désactivée par défaut : dans `flutter/lib/main.dart`, retirer
la ligne `SemanticsBinding.instance.ensureSemantics();`, puis relancer `./run.sh flutter`. Les cinq tests échouent : le navigateur ne trouve même plus le titre de la page, tout est dans le canvas.

## Limites

- Tout est en dur : pas de serveur, pas de vrai `about.json`, et la liste des clés autorisées est écrite à la main.
- Un audit axe automatique ne remplace pas des tests à la main, au clavier et avec un lecteur d'écran.
