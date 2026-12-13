# ADR-0003 — Sessions opaques pour le web et le mobile

- **Statut :** accepté
- **Date :** 2026-12-12
- **Décideurs :** équipe AREA

## Contexte

Le web et le mobile ont des modèles de stockage et d'envoi des identifiants
différents. Le navigateur peut envoyer automatiquement un cookie à chaque
requête, tandis que l'application mobile doit stocker elle-même un identifiant
et le joindre aux appels API. Le choix doit aussi permettre l'expiration et la
révocation des sessions, et traiter le risque CSRF introduit par les cookies.

Le backend actuel génère un identifiant de session aléatoire opaque, conserve
son empreinte SHA-256 en base et limite la session à sept jours. La réponse de
login le renvoie actuellement dans le JSON sous la forme `sessionToken`, à
utiliser comme Bearer. Le transport web par cookie n'est pas encore implémenté.

## Options comparées

| Option | Web | Mobile | Expiration et révocation | CSRF |
|---|---|---|---|---|
| Cookie de session opaque | Le navigateur envoie un cookie `HttpOnly`, `Secure`, `SameSite` ; JavaScript ne peut pas lire sa valeur. | Possible, mais moins naturel qu'un Bearer pour une application mobile native. | La session étant conservée en base, le serveur peut l'expirer et la révoquer immédiatement. | Risque présent, car le navigateur joint le cookie automatiquement. `SameSite=Lax` (ou `Strict` si le parcours le permet), vérification de l'origine et protection CSRF des requêtes modifiant l'état sont nécessaires. |
| JWT Bearer | Le client doit le stocker ; `localStorage` l'expose au JavaScript en cas de XSS. Le placer dans un cookie HttpOnly réintroduit le risque CSRF sans rendre le JWT révocable par lui-même. | Pratique à envoyer dans `Authorization`, mais doit être conservé dans le stockage sécurisé de la plateforme. | L'expiration est vérifiée dans le JWT ; une révocation avant expiration exige une liste de révocation côté serveur ou des durées courtes avec renouvellement. | Un Bearer ajouté explicitement par l'application n'est pas envoyé automatiquement par le navigateur, donc pas de CSRF classique. Avec un cookie, le risque revient. |
| Jeton opaque Bearer | Utilisable, mais la réponse JSON ne protège pas son stockage contre une XSS si le site le conserve dans `localStorage`. | Bien adapté à `Authorization: Bearer` avec stockage chiffré, par exemple Keychain/Keystore via une bibliothèque sécurisée. | Contrôle en base à chaque requête ; expiration absolue et révocation immédiate. | Pas de CSRF classique lorsqu'il est ajouté explicitement à l'en-tête Bearer. |

## Décision

Utiliser une **session serveur avec jeton opaque aléatoire**, et adapter son
transport au client :

- **Web :** envoyer l'identifiant de session dans un cookie `HttpOnly`,
  `Secure` en production et `SameSite=Lax` par défaut. Ne pas le rendre
  accessible au JavaScript. Les requêtes d'écriture doivent vérifier l'origine
  autorisée et appliquer une protection CSRF adaptée ; les appels cross-origin
  doivent utiliser une liste CORS explicite avec credentials.
- **Mobile :** renvoyer le jeton opaque comme Bearer et le conserver dans le
  stockage sécurisé du système (Keychain/Keystore), jamais dans les préférences
  non chiffrées.
- **Durée :** expiration absolue après sept jours au maximum. Le MVP ne renouvelle
  pas automatiquement une session.
- **Révocation :** invalider la session côté serveur (champ `revokedAt` ou
  suppression de l'enregistrement). Le serveur vérifie l'empreinte et l'état de
  la session à chaque requête protégée.
- **CSRF :** il concerne le transport cookie du web, pas le Bearer mobile ajouté
  explicitement à l'en-tête. `SameSite` est une défense complémentaire, pas le
  seul contrôle des requêtes web qui modifient l'état.

Nous ne retenons pas les JWT pour les sessions utilisateur du MVP : leur
validation locale ne compense pas le mécanisme supplémentaire nécessaire pour
les révoquer immédiatement. Le stockage serveur requis par l'opaque existe déjà
dans le modèle actuel et répond à l'exigence de révocation.

## Conséquences et état d'implémentation

- Le schéma `auth_sessions` et la création du jeton opaque côté backend sont
  déjà en place ; le backend renvoie aujourd'hui le Bearer dans le JSON pour
  tous les clients. La validation des sessions sur les routes protégées n'est
  pas encore implémentée.
- La validation de session à chaque requête protégée, l'émission et la lecture
  du cookie web, les contrôles CSRF/origine et un moyen de révocation côté
  serveur doivent être ajoutés avant de considérer les parcours complets
  conformes à cette décision.
- Le client mobile doit utiliser son stockage sécurisé natif. La PoC mobile
  React stocke déjà le jeton dans SecureStore.
- Les clients ne doivent jamais journaliser le jeton. Seule son empreinte est
  persistée en base.

## Réexamen

Réexaminer cette décision si le besoin d'accès inter-services, d'authentification
fédérée ou de validation entièrement stateless apparaît, ou si le coût du
contrôle de session en base devient mesurable.
