# POC persistance

Code exploratoire qui appuie [l'étude de persistance](../../doc/etude-persistance.md)
(section 9). Chaque POC vérifie une affirmation de l'étude, affiche des contrôles
`[OK]` / `[ÉCHEC]` et écrit son rapport dans `results/`.

## Lancer

Prérequis : Docker avec Docker Compose. Aucun port n'est publié sur la machine hôte.

```sh
./run.sh        # démarre PostgreSQL 18 et MongoDB 8, puis lance les 6 POC (~1 min)
./run.sh 2      # un seul POC (1 à 6)
./run.sh down   # arrête la stack et supprime ses données
```

`run.sh` termine avec un code non nul si un contrôle échoue.

## Contenu

| Fichier | Rôle |
|---|---|
| `docker-compose.yml` | PostgreSQL, MongoDB et un conteneur `runner` qui exécute les scripts Python |
| `schema.sql` | Schéma minimal d'AREA, appliqué au premier démarrage de PostgreSQL |
| `common.py` | Connexions, en-tête de rapport (date, machine, versions), contrôles |
| `poc1_schema.py` | Modèle relationnel : workflows de 1, 6 et 50 réactions ; règles structurelles refusées par la base ; atomicité ; suppression en cascade d'un utilisateur |
| `poc2_dedup.py` | Déduplication des événements de hooks sous concurrence (10 processus × 100 événements identiques), témoin naïf, débit |
| `poc3_queue.py` | File de travaux `SKIP LOCKED` : ni perte ni doublon avec 1 à 8 workers ; worker tué en plein traitement |
| `poc4_jsonb.py` | Recherche dans les paramètres JSONB de 200 000 nœuds, avec et sans index GIN |
| `poc5_crypto.py` | Jetons OAuth chiffrés en AES-256-GCM : `pg_dump` analysé, altération, échange de ligne, mauvaise clé |
| `poc6_compare.py` | Mêmes protocoles sur PostgreSQL, SQLite et MongoDB ; orphelins ; transactions MongoDB sans replica set |
| `results/*.txt` | Rapports de la dernière exécution (le dump de POC-5 n'est pas versionné) |

## Ce que chaque POC montre à l'oral

- **POC-1** : modifier une ligne de `schema.sql` (par exemple supprimer l'index
  `one_condition_per_workflow`) puis relancer `./run.sh down && ./run.sh 1` montre
  le contrôle correspondant passer en `[ÉCHEC]`.
- **POC-2** : la partie B (sans contrainte) donne environ 1000 lignes au lieu de
  100. C'est ce que la contrainte `UNIQUE` empêche.
- **POC-3** : le travail du worker tué est repris, et son effet apparaît deux fois
  dans `effect_log`. La file garantit « au moins une fois », d'où le besoin d'une
  clé d'idempotence pour les réactions.
- **POC-5** : la clé est générée par `run.sh` à chaque lancement (`POC_TOKEN_KEY`)
  et n'est écrite ni dans le dépôt ni en base. Le jeton témoin, stocké en clair,
  prouve que la recherche dans le dump fonctionne.
- **POC-6** : MongoDB est le plus rapide par défaut, mais pas à durabilité égale
  (`j:true`). La déduplication ne départage pas les moteurs ; l'intégrité
  référentielle et les transactions, si.

## Limites

Tout tourne sur une seule machine, et les débits ne sont que des ordres de
grandeur. Les jetons et les adresses sont factices. `schema.sql` est un schéma
d'exploration, pas le modèle final.
