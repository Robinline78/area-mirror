# ADR-0003 : transport des sessions web et mobile

- Statut : Accepté
- Date : 2026-12-11

## Contexte

AREA possède un client web et un client Android qui appellent le même serveur.
Le cahier des charges exige une authentification locale et une authentification
OIDC. Il distingue l'identité AREA des autorisations OAuth accordées aux
services tiers : les jetons délégués des services ne sont pas des jetons de
session AREA.

Le navigateur joint automatiquement les cookies aux requêtes, ce qui expose les
opérations authentifiées au CSRF. Une application Android peut au contraire
ajouter explicitement un jeton à ses requêtes et le conserver dans le stockage
chiffré du système. Le choix doit aussi permettre l'expiration et la révocation
des sessions.

Un cookie décrit le transport d'un identifiant ; un JWT décrit le format d'un
jeton. Un JWT peut donc lui-même être placé dans un cookie. La comparaison porte
ici sur une session opaque conservée côté serveur et sur un JWT validé à partir
de sa signature.

## Options envisagées

### Session opaque côté serveur

- **Web** : identifiant aléatoire opaque dans un cookie `HttpOnly`, `Secure`,
  `SameSite=Lax`, `Path=/` et sans attribut `Domain`.
- **Android** : identifiant de session opaque transmis dans
  `Authorization: Bearer`, conservé dans le stockage chiffré protégé par
  Android Keystore.
- Le serveur retrouve la session en base à chaque requête protégée. Il peut
  l'expirer ou la révoquer immédiatement.
- Le navigateur joint le cookie automatiquement : il faut une protection CSRF.
  Le client mobile ajoute son jeton explicitement et n'utilise pas de cookie ;
  le CSRF par cookie ne s'applique pas à ces appels.

### JWT côté serveur et clients

- **Web** : un JWT dans un cookie `HttpOnly` évite sa lecture par JavaScript,
  mais le navigateur le joint automatiquement et le risque CSRF reste présent.
  Le placer dans `localStorage` évite l'envoi automatique mais expose le jeton
  à une exfiltration en cas de XSS ; cette variante est écartée.
- **Android** : un JWT Bearer dans le stockage chiffré est adapté aux appels
  explicites et ne crée pas de risque CSRF par cookie.
- Un JWT signé peut être validé sans lire une session en base, mais sa révocation
  avant l'expiration (`exp`) nécessite une liste de révocation ou des jetons
  courts avec un mécanisme de renouvellement révocable. L'expiration d'un JWT
  est normalement absolue : elle ne fournit pas à elle seule une limite
  d'inactivité renouvelable. Ces mécanismes de révocation et de renouvellement
  réintroduisent de l'état côté serveur.

## Décision

Les deux clients utiliseront des **sessions opaques gérées par le serveur**,
avec un transport adapté à leur plateforme :

- Le web reçoit l'identifiant dans un cookie `__Host-area_session` avec les
  attributs `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/` et sans `Domain`.
- Android reçoit le même type d'identifiant opaque dans une réponse de
  connexion, l'envoie avec `Authorization: Bearer` et le garde uniquement dans
  le stockage chiffré protégé par Android Keystore. Il ne le stocke pas dans des
  préférences ou fichiers en clair.
- L'identifiant contient au moins 256 bits aléatoires. La base conserve son
  empreinte SHA-256, jamais sa valeur utilisable.
- Une session expire après **30 minutes d'inactivité** ou **7 jours au total**,
  selon la première limite atteinte. L'activité ne repousse pas la limite
  absolue. Ces échéances sont contrôlées par le serveur ; le cookie web a une
  durée maximale de 7 jours.
- Le serveur invalide la session immédiatement à la déconnexion. Un changement
  de mot de passe ou la désactivation d'un compte révoque toutes ses sessions.
- Les opérations web qui modifient des données exigent un jeton CSRF lié à la
  session dans l'en-tête `X-CSRF-Token`. Le serveur vérifie aussi l'origine
  attendue. `SameSite=Lax` est une défense supplémentaire, pas l'unique
  protection ; les requêtes `GET` ne modifient pas l'état.
- Les requêtes Android utilisent le Bearer explicite et ne s'authentifient pas
  par cookie. Elles ne nécessitent donc pas de jeton CSRF.
- Les parcours OIDC mobile utilisent le navigateur système et Authorization
  Code avec PKCE ; `state` et `nonce` restent contrôlés et à usage unique. OIDC
  établit l'identité AREA ; les jetons OAuth des services restent des
  identifiants délégués distincts.

## Conséquences

- Les sessions sont immédiatement révocables et partagent le même cycle de vie
  pour le web et Android.
- Chaque requête authentifiée protégée implique une vérification d'état en base.
  La disponibilité de PostgreSQL devient nécessaire pour valider une session.
- Le serveur doit ajouter un modèle de session, les opérations de création,
  expiration et révocation, ainsi que le contrôle CSRF pour le web.
- L'API doit distinguer le transport web par cookie du transport Android par
  Bearer. Le jeton mobile brut ne doit jamais être inclus dans une réponse
  consommée par le navigateur.
- **Écart actuel** : `POST /auth/login` émet aujourd'hui un JWT dans son corps et
  ne crée pas de session serveur. Cette implémentation devra être remplacée
  avant que les clients adoptent la décision ci-dessus ; le présent ADR ne
  prétend pas que ce travail est déjà réalisé.
- La révocation n'annule pas les jetons OAuth déjà accordés à des services
  tiers ; leur cycle de vie reste géré séparément.

## Références

- Cahier AREA, « Authentication and delegated access », p. 3 ; « Clients &
  Server », p. 6.
- Cahier des fonctionnalités additionnelles, SEC-AUTH, p. 6 : redirections
  autorisées, callbacks non rejouables, PKCE, protections mobiles et limitation
  des essais. Cette décision documente le transport de session ; elle ne
  constitue pas la preuve que tous ces critères sont implémentés.
- [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [OWASP CSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [RFC 8252 — OAuth 2.0 for Native Apps](https://www.rfc-editor.org/rfc/rfc8252)
- [OWASP Mobile Application Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Mobile_Application_Security_Cheat_Sheet.html)
