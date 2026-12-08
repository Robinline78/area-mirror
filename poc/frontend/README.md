# PoC frontend

Page React pour vérifier que la stack choisie dans [l'étude frontend](../../doc/benchmark-frontend.md) tient sur le point le plus risqué : le builder.

Tout le code est dans `main.jsx`.

## Lancer

Prérequis : Node.js 20.19 ou plus récent.

```sh
npm install
npm run dev      # ouvre la page : http://localhost:5173
```

## Ce que la PoC prouve

**React Flow affiche un workflow.** Un mail arrive sur Gmail, une condition vérifie si le sujet contient « facture ». Si oui, quatre réactions s'enchaînent. Si non, une seule.

**Les key paths sont vérifiés.** Le message de `node_3` ne peut utiliser que les clés publiées par les nœuds exécutés avant lui. À essayer dans le champ :

| Saisie | Résultat |
|---|---|
| `{{ trigger.subject }}` | accepté |
| `{{ trigger.password }}` | refusé : clé non publiée |
| `{{ node_4.event_id }}` | refusé : `node_4` s'exécute après |

**Rien n'est exécuté.** Le sujet du mail d'exemple contient `<img src=x onerror=alert(1)>`. Dans l'aperçu, il s'affiche comme du texte et aucune alerte ne s'ouvre.

## Limites

Tout est en dur : pas de serveur, pas de vrai `about.json`, et la liste des clés autorisées est écrite à la main.
