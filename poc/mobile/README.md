# PoC mobile

Code exploratoire qui appuie [l'étude mobile](../../docs/etude-mobile.md) (section 8).
Chaque POC vérifie une affirmation de l'étude, affiche des contrôles `[OK]` / `[ÉCHEC]` et
écrit son rapport dans `results/`.

## Lancer

Prérequis : Node 22. Docker avec Docker Compose seulement pour `./run.sh 4`.

```sh
./run.sh          # POC-1 à POC-3 (~10 s une fois les dépendances installées)
./run.sh 2        # un seul POC
./run.sh 4        # POC-4 : APK de release construite dans Docker (~5 min la première fois)
./run.sh server   # faux serveur AREA sur le port 8080, pour essayer l'app sur un téléphone
./run.sh phone    # serveur de développement Expo : QR code à scanner avec Expo Go
./run.sh down     # supprime l'image et les caches Docker de la PoC
```

`run.sh` termine avec un code non nul si un contrôle échoue.

## Contenu

| Fichier | Rôle |
|---|---|
| `app/` | L'app Expo (TypeScript) : trois écrans (Workflows, Services, Réglages), FR / EN |
| `app/src/api.ts` | Client HTTP minimal et règle sur l'adresse du serveur (HTTPS obligatoire en release) |
| `app/src/storage.ts` | Token dans SecureStore, adresse du serveur et langue dans AsyncStorage |
| `app/__tests__/` | Tests des POC 1 à 3, qui parlent au faux serveur HTTP |
| `mock-server/` | Faux serveur AREA en Node, sans dépendance : `about.json`, login, liste et bascule des workflows |
| `scripts/poc-tests.mjs` | Lance les tests et écrit les rapports des POC 1 à 3 |
| `docker/`, `docker-compose.yml` | Image de build de l'APK (JDK 17, SDK et NDK Android) et faux serveur pour téléphone |
| `results/*.txt` | Rapports de la dernière exécution (l'APK n'est pas versionnée) |

## Les POC

| Id | Ce qu'il vérifie |
|---|---|
| POC-1 | Adresse du serveur configurable, catalogue lu depuis `about.json`, liste des workflows et interrupteur |
| POC-2 | Noms, rôles et zones tactiles sur les 4 écrans ; mêmes clés en fr et en en, bascule de langue |
| POC-3 | Token dans SecureStore et nulle part ailleurs, effacé à la déconnexion et sur 401, HTTP refusé en release |
| POC-4 | `docker compose` produit une APK signée, avec le code embarqué, sans HTTP en clair, avec la seule permission `INTERNET` |

Pour montrer qu'un test sait échouer : retirer l'`accessibilityLabel` de l'interrupteur dans
`WorkflowsScreen.tsx` (POC-2), ou retirer `blockedPermissions` de `app.json` (POC-4), puis relancer.

## Essayer sur un téléphone

1. `./run.sh server` dans un terminal, `./run.sh phone` dans un autre, et scanner le QR code avec
   Expo Go. Ou installer directement `results/area-poc.apk` produite par `./run.sh 4`.
2. Dans Réglages, saisir `http://<IP du PC>:8080` et se connecter avec `demo@area.test` /
   `area-poc-only`.

Sous WSL2, le téléphone ne voit pas les ports de WSL : activer `networkingMode=mirrored` dans
`%UserProfile%\.wslconfig` et autoriser les ports 8080 et 8081 dans le pare-feu Windows.
L'APK de release refuse le HTTP : elle demande un serveur en HTTPS.

## Limites

Le faux serveur n'est pas le futur back-end : ses routes sont des hypothèses. La connexion OAuth /
OIDC n'est pas testée. Sous Node, SecureStore et AsyncStorage sont des doublures. L'audit
d'accessibilité automatique ne remplace pas TalkBack.
