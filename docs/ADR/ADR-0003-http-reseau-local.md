# ADR-0003 : HTTP autorisé vers le réseau local dans l'app mobile

- Statut : Accepté
- Date : 2026-12-12
- Révise : [étude mobile](../etude-mobile.md), section 5 (« Écoute du réseau »)

## Contexte

L'étude mobile du milestone 1 imposait HTTPS dans l'APK de release et n'autorisait HTTP qu'en
développement. En préparant le MVP, deux faits ont rendu cette règle intenable :

- le projet Android généré par Expo (SDK 58) n'autorise le HTTP en clair que dans les builds debug.
  En release, Android refuse toute requête `http://` ;
- la stack Docker Compose tourne sur un PC du réseau local et sert l'API en HTTP, sans domaine ni
  certificat. L'APK qu'elle produit doit pourtant s'y connecter : c'est ainsi qu'elle est
  démontrée et évaluée.

Résultat : l'APK de release ne pouvait joindre aucun serveur lancé par notre propre stack.

## Options envisagées

- Garder HTTPS obligatoire : il faut un domaine public et un certificat reconnu par Android
  (serveur en ligne avec Let's Encrypt, ou tunnel). Un certificat auto-signé est refusé par défaut.
  La démo dépendrait d'Internet et d'une infrastructure que nous n'avons pas.
- Autoriser HTTP vers toute adresse : le plus simple, mais le token pourrait alors traverser
  Internet en clair.
- Autoriser HTTP seulement vers le réseau local, HTTPS restant obligatoire ailleurs.

## Décision

HTTP est autorisé seulement vers une adresse du réseau local : `localhost`, `::1`, `127.0.0.0/8`,
`10.0.0.0/8`, `172.16.0.0/12` et `192.168.0.0/16`. Toute autre adresse doit être en `https://`.
La règle est la même en développement et en release.

- Android autorise le HTTP en clair dans toutes les builds : option `usesCleartextTraffic` du plugin
  `expo-build-properties`, dans `mobile/app.json`.
- L'app fait le tri entre adresses locales et autres, dans `mobile/src/api/address.ts`, quand
  l'utilisateur saisit l'adresse du serveur. La configuration réseau d'Android ne sait pas le
  faire : elle autorise le HTTP par nom de domaine, pas par plage d'adresses IP.

## Conséquences

- L'APK produite par la stack se connecte au serveur local : la démo du MVP fonctionne sans
  Internet.
- Limite connue : sur le réseau local, le token et les mots de passe circulent en clair, et
  quelqu'un sur le même réseau peut les intercepter. C'est acceptable pour une démo sur un réseau
  que nous contrôlons (partage de connexion d'un téléphone), pas pour un vrai déploiement. Les
  preuves de SEC-AUTH doivent mentionner cette limite.
- La protection ne repose plus sur Android mais sur notre code : une erreur dans le filtre
  laisserait passer du HTTP vers Internet. Le filtre doit être couvert par des tests.
- Si le produit est déployé avec un domaine et HTTPS, on pourra revenir à la règle de l'étude :
  retirer `usesCleartextTraffic` et refuser `http://` en release.
