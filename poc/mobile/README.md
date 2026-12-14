# PoC mobile

Code exploratoire qui appuie [l'étude mobile](../../docs/etude-mobile.md) (sections 4 et 7).

La même mini-app est écrite trois fois : en **React Native** (Expo), en **Flutter** et en
**Kotlin** (Jetpack Compose). Un seul écran, « Mes workflows » :

- un workflow avec son interrupteur (activer / désactiver) ;
- un bouton « Se déconnecter », qui efface le token rangé dans le stockage chiffré.

## Lancer

Seul Docker est nécessaire : chaque techno a son image avec ses outils (SDK Android, Node, Flutter
ou Gradle).

```sh
./run.sh            # les trois PoC (long la première fois : les images font plusieurs Go)
./run.sh flutter    # une seule : react, flutter ou kotlin
```

Pour chaque techno, le script lance les tests puis construit l'APK de release. Il écrit dans
`results/` un rapport (`react.txt`, `flutter.txt`, `kotlin.txt`) et l'APK, installable sur un
téléphone Android. Les téléchargements de Gradle sont gardés dans un volume Docker
(`area-poc-gradle-<techno>`) : les lancements suivants sont plus rapides.

## Les tests

Les trois mêmes tests, dans chaque techno. Ils tournent sur le PC, sans téléphone ni émulateur.

| # | Ce qu'il vérifie | Pourquoi |
|---|---|---|
| 1 | L'interrupteur a un nom lu par TalkBack, et il change d'état quand on le touche | Accessibilité (critère C1) |
| 2 | Les zones tactiles font au moins 48 dp | Accessibilité (critère C1) |
| 3 | Le token est rangé dans le stockage chiffré, puis effacé par « Se déconnecter » | Sécurité (critère C2) |

| Techno | Tests | Écran | Stockage chiffré |
|---|---|---|---|
| React Native | [`react/__tests__/app.test.tsx`](react/__tests__/app.test.tsx) | [`react/App.tsx`](react/App.tsx) | [`react/session.ts`](react/session.ts) |
| Flutter | [`flutter/test/app_test.dart`](flutter/test/app_test.dart) | [`flutter/lib/main.dart`](flutter/lib/main.dart) | [`flutter/lib/session.dart`](flutter/lib/session.dart) |
| Kotlin | [`kotlin/app/src/test/.../AppTest.kt`](kotlin/app/src/test/java/com/area/poc/AppTest.kt) | [`kotlin/app/src/main/.../MainActivity.kt`](kotlin/app/src/main/java/com/area/poc/MainActivity.kt) | [`kotlin/app/src/main/.../Session.kt`](kotlin/app/src/main/java/com/area/poc/Session.kt) |

Pour voir un test échouer : retirer le nom de l'interrupteur (`accessibilityLabel` en React
Native, le `title` du `SwitchListTile` en Flutter, le `Text` de la ligne en Kotlin), puis relancer.

## Limites

- Sur un PC, le Keystore Android n'existe pas : dans les trois tests 3, le stockage chiffré est
  remplacé par un stockage en mémoire. Les tests vérifient **où** l'app range le token, pas que
  le téléphone le chiffre.
- Les tests automatiques ne remplacent pas un essai avec TalkBack sur un vrai téléphone.
- Pas de serveur, pas de connexion OAuth : ces points ne dépendent pas de la techno choisie.
