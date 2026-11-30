# PoC mobile

Code exploratoire qui appuie [l'étude mobile](../../docs/etude-mobile.md) (section 8) : une petite
app React Native (Expo) qui se connecte à un serveur AREA, affiche les services et les workflows,
et permet de les activer ou de les désactiver.

## Lancer

Prérequis : Node 22. Docker seulement pour le POC-4.

```sh
./run.sh          # POC-1 à POC-3 (tests Jest, quelques secondes)
./run.sh 2        # un seul POC
./run.sh 4        # POC-4 : construit l'APK dans Docker (~5 min la première fois)
./run.sh server   # faux serveur AREA sur le port 8080, pour essayer l'app sur un téléphone
./run.sh phone    # lance Expo : scanner le QR code avec l'app Expo Go
```

Les résultats sont écrits dans `results/`.

## Contenu

| Fichier | Rôle |
|---|---|
| `app/App.tsx` | Affiche l'écran de connexion ou l'écran d'accueil, selon qu'on a un token |
| `app/src/LoginScreen.tsx` | Adresse du serveur, e-mail, mot de passe, choix de la langue |
| `app/src/HomeScreen.tsx` | Services (lus dans `about.json`) et workflows avec leur interrupteur |
| `app/src/api.ts` | Appels au serveur, et règle « https:// obligatoire en release » |
| `app/src/storage.ts` | Token dans SecureStore (chiffré), adresse du serveur dans AsyncStorage |
| `app/src/locales/` | Textes en français et en anglais |
| `app/__tests__/` | Les tests des POC 1 à 3 |
| `app/test/helpers.tsx` | Faux serveur pour les tests (remplace `fetch`) et actions communes |
| `mock-server/server.js` | Faux serveur AREA en Node, pour essayer l'app sur un téléphone |
| `docker/` | Image avec le SDK Android et script qui construit l'APK (POC-4) |

## Les POC

| Id | Ce qu'il vérifie |
|---|---|
| POC-1 | On choisit l'adresse du serveur ; les services viennent du serveur ; les workflows s'affichent et s'activent |
| POC-2 | Champs, boutons et interrupteurs ont un nom pour TalkBack ; boutons de 48 dp ; bascule français / anglais |
| POC-3 | Token dans SecureStore et pas ailleurs, supprimé à la déconnexion et si le serveur le refuse ; `http://` refusé en release |
| POC-4 | Docker produit une APK installable, qui ne demande que la permission `INTERNET` |

Pour voir un test échouer : retirer l'`accessibilityLabel` de l'interrupteur dans
`HomeScreen.tsx`, puis relancer `./run.sh 2`.

## Essayer sur un téléphone

1. `./run.sh server` dans un terminal, `./run.sh phone` dans un autre, puis scanner le QR code
   avec Expo Go.
2. Saisir `http://<IP du PC>:8080` et le compte `demo@area.test` / `area-poc-only`.

Sous WSL2, il faut activer `networkingMode=mirrored` dans `%UserProfile%\.wslconfig` et autoriser
les ports 8080 et 8081 dans le pare-feu Windows.

## Limites

Le faux serveur n'est pas le futur back-end. La connexion OAuth n'est pas testée. Sous Node,
SecureStore et AsyncStorage sont simulés : les tests vérifient où l'app range le token, pas que
le Keystore le chiffre.
