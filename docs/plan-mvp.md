# Bilan du MVP : plan mis à jour et analyse des changements

Milestone 2 (MVP), 14/12/2026.

Ce document compare le plan du milestone 1 à ce qui a été livré, explique chaque changement
(ce qui l'a causé et ce qu'il coûte) et donne le plan jusqu'au rendu final. Le plan détaillé, tâche
par tâche, reste le GitHub Project : il est à jour à la date de ce document.

---

## Ce qui est livré

| Demandé pour le MVP | État | Où le voir |
|---|---|---|
| Produit déployable de façon reproductible | Fait | `docker compose up --build` depuis un clone propre : base, serveur, web et APK |
| Un workflow de bout en bout : déclencheur, deux réactions, une condition | Fait | Créé dans le builder web (Timer, condition, puis une réaction par branche), activé ou désactivé depuis le web ou le mobile, exécuté par le serveur. La réaction Discord envoie un vrai message dans un salon. Chaque exécution est visible, nœud par nœud, sur la page « Mes workflows » du web |
| Documentation technique de l'architecture | Fait | [`architecture.md`](architecture.md), [`workflows.md`](workflows.md), 8 ADR dans [`ADR/`](ADR/) |
| Plan mis à jour et analyse des changements | Fait | Ce document |
| Progrès visible sur au moins un tiers des points bonus | Fait en partie | SYS-OBS (3 points sur 9) : 3 critères sur 6, voir plus bas |
| Tests, CI sur chaque contribution, OpenAPI | Fait | CI lint, tests et build sur chaque PR ; `/openapi.json` couvre toutes les routes, vérifié par un test de contrat |

---

## Ce qui a changé, pourquoi, et ce que ça coûte

### 1. Le MVP est rendu une semaine plus tôt que prévu

**Le plan.** Notre méthode ([`methode-outils.md`](methode-outils.md)) plaçait le MVP au 21/12,
quatre semaines après le début du projet.

**Ce qui l'a causé.** Les soutenances du MVP ont lieu sur deux jours. Pour que tous les groupes
soient à égalité, l'évaluation prend en compte le commit du lundi 14/12 à 23h42. Nous avons gardé
ce qui fait marcher un workflow de bout en bout et repoussé le reste au milestone Final.

**Le coût.** Cinq tâches du MVP passent au Final (voir « Plan mis à jour »). La plus visible :
aucun service OAuth n'est encore branché, la réaction réelle du MVP est un webhook Discord.

### 2. Le premier service OAuth est repoussé au Final

**Le plan.** Un flux OAuth2 générique (#39) et un premier service réel (#57) au MVP.

**Ce qui l'a causé.** Le moteur (validation, key paths, condition, exécuteur, hooks, historique)
et l'authentification étaient nécessaires avant tout service. Ils n'ont été terminés qu'en fin de
milestone, et le moteur a été branché en dernier sur l'interface commune des services (#102).

**Ce qui le remplace au MVP.** Une réaction Discord par webhook
(`discord.send_webhook_message`). Un webhook n'a besoin ni d'OAuth ni d'un compte
développeur : l'utilisateur colle l'URL du webhook de son salon dans le builder. Le workflow de
démonstration envoie donc un vrai message, sans attendre le flux OAuth. L'URL donne le droit
d'écrire dans le salon : le catalogue la marque comme sensible, et l'historique l'enregistre masquée
(`[redacted]`).

**Le coût.** Le Final doit livrer le flux OAuth2 et les trois services OAuth prévus, soit plus de
travail serveur sur le dernier mois, pendant les vacances.

**La décision.** Alexis garde #39 et #57, qui passent en tête du milestone Final.

### 3. Côté web, le builder passe avant les autres pages

**Le plan.** La page services (#67) et la liste des workflows avec leurs exécutions (#68) au MVP.

**Ce qui l'a causé.** Sans builder (#66), aucun utilisateur ne peut créer de workflow : c'est la
seule page web indispensable au workflow de bout en bout.

**Ce qui a suivi.** Le builder a été mergé, puis la page « Mes workflows » (#68) : liste,
activation et détail de chaque exécution.

**Le coût.** La page services (#67) passe au Final. Sans elle, on ne peut pas s'abonner à un
service OAuth depuis le web, ce qui ne manque pas tant qu'aucun service OAuth n'existe.

### 4. Les traductions passent au Final

**Le plan.** Traductions français et anglais au MVP, sur le web (#64) et le mobile (#77).

**Ce qui l'a causé.** Aucune exigence du MVP ne porte sur la langue, et les deux clients n'avaient
pas encore leurs écrans principaux.

**La décision.** Même bibliothèque (i18next) et mêmes clés des deux côtés (par exemple
`auth.login.title`), mais une copie des fichiers `fr.json` et `en.json` par client : chaque client
est construit dans sa propre image Docker et ne voit pas le dossier de l'autre. Le mobile écrit les
fichiers en premier, le web les reprend.

### 5. Le mobile accepte HTTP vers le réseau local

**Le plan.** L'étude mobile du milestone 1 imposait HTTPS dans l'APK de release.

**Ce qui l'a causé.** Android refuse toute requête `http://` dans un build de release, et notre
stack Docker sert l'API en HTTP sur un PC du réseau local, sans domaine ni certificat. L'APK livrée
ne pouvait joindre aucun serveur lancé par notre propre stack.

**Le coût.** Sur le réseau local, le token de session circule en clair. Nous le limitons aux
adresses locales, et HTTPS reste obligatoire partout ailleurs. Décision et alternatives :
[ADR-0004](ADR/ADR-0004-http-reseau-local.md).

### 6. Les deux clients utilisent un client API généré depuis l'OpenAPI

**Le plan.** Chaque client écrivait ses appels au serveur à la main.

**Ce qui l'a causé.** En passant le mobile au client généré, nous avons trouvé deux écarts que les
appels écrits à la main cachaient :

- l'écran de santé du mobile attendait `database: "unavailable"`, alors que le serveur renvoie le
  format d'erreur commun : l'app ne détectait jamais une base en panne ;
- la génération a montré que les routes `/workflows` n'étaient pas exposées, car le module n'était
  pas enregistré dans le serveur (corrigé par la PR #51 du dépôt de travail).

**Le coût.** Une partie mobile écrite à la main dans la PR #52 a été retirée et refaite avec le
client généré. Désormais, une route qui change côté serveur casse la compilation des clients au
lieu d'échouer à l'exécution.

### 7. L'historique des exécutions devient non modifiable

**Le plan.** Un historique des exécutions (ADR-0007).

**Ce qui a changé.** Une exécution terminée n'est jamais réécrite, et elle est gardée même si le
workflow est supprimé. C'est garanti par la base de données
([ADR-0008](ADR/ADR-0008-runs-immuables.md)).

**Pourquoi maintenant.** C'est un critère de SYS-OBS. Le faire au MVP évite de migrer plus tard
une table déjà remplie.

---

## Features bonus

| Feature | Points | Responsable | Au MVP |
|---|---|---|---|
| SYS-OBS : observabilité | 3 | Gabriel | 3 critères sur 6 : trace complète de chaque exécution, exécutions terminées non modifiables, une seule source pour l'historique et les métriques. Le web montre déjà le détail de chaque exécution. Restent les métriques Prometheus, le dashboard Grafana et les vues de synthèse sur le web (combien le produit a tourné, quelle AREA échoue le plus) |
| ENG-ADMIN : espace d'administration | 2 | Robin | Pas commencée |
| SEC-AUTH : authentification renforcée | 2 | Alexis | Pas commencée. Les sessions opaques révocables (ADR-0003) en sont la base |
| AI-REVIEW : validation humaine | 2 | Kylian | Pas commencée. L'état `SUSPENDED` d'une exécution est déjà prévu dans la base |

SYS-OBS représente un tiers des 9 points choisis. Les trois autres features n'ont pas avancé, parce
que le socle commun (comptes, workflows, exécutions) est passé en premier. Elles reposent toutes
sur ce socle, qui est maintenant en place.

**La sélection est maintenue.** Aucune feature ne s'est révélée impossible, et chacune a un
responsable et une issue dans le milestone Final.

---

## Plan mis à jour jusqu'au Final (17/01)

| Tâche | Responsable | Origine |
|---|---|---|
| Flux OAuth2 générique (#39), puis services OAuth 1 à 3 (#57 et suivants) | Alexis | Repoussé du MVP |
| Page services et abonnement OAuth sur le web (#67) | Kylian | Repoussé du MVP |
| Traductions web (#64) et mobile (#77) | Kylian, Robin | Repoussé du MVP |
| SYS-OBS : Prometheus, Grafana, vues de synthèse sur le web (#99) | Gabriel | Feature bonus |
| ENG-ADMIN (#100) | Robin | Feature bonus |
| SEC-AUTH (#101) | Alexis | Feature bonus |
| AI-REVIEW (#87) | Kylian | Feature bonus |
| Mobile : connexion OAuth, historique, accessibilité, tests (#80 à #83) | Robin | Prévu au Final |
| Post-mortem, soutenance (#96, #97) | Toute l'équipe | Prévu au Final |

Ordre de priorité : d'abord le flux OAuth2 et un premier vrai service, parce que la démo finale et
plusieurs features en dépendent ; ensuite les features bonus ; enfin les traductions et
l'accessibilité.
