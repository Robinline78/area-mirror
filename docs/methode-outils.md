# Méthode de gestion de projet et outils

Milestone 1 (Plan). Statut : proposé à l'équipe.

---

## Notre contexte

Le choix d'une méthode dépend surtout de nos contraintes, pas de la méthode à la mode. Les nôtres :

- nous sommes quatre, et chacun porte une partie du produit (web, API, base de données et moteur, mobile) ;
- le projet dure huit semaines, du 23/11/2026 au 17/01/2027, avec trois jalons fixes : Plan le 30/11, MVP le 21/12, Final le 17/01 ;
- les vacances de Noël tombent entre le MVP et le Final, nos disponibilités y seront réduites et inégales ;
- nous avons d'autres cours et projets en parallèle, donc un temps de travail qui varie d'une semaine à l'autre ;
- il n'y a pas de vrai client disponible chaque semaine : le besoin vient du sujet, et le retour vient des évaluateurs à chaque jalon ;
- le client web, le mobile et le serveur avancent en parallèle, reliés par le contrat OpenAPI.

<br>

---

## Les méthodes comparées

**Scrum.** On travaille en sprints de durée fixe, avec des rôles (Product Owner, Scrum Master) et des réunions prévues : planification, point quotidien, revue, rétrospective. Le rythme régulier et la rétrospective sont de vrais atouts. En revanche, les rôles et les réunions sont lourds pour quatre étudiants, il n'y a pas de vrai Product Owner, et un engagement de sprint tient mal quand les disponibilités changent chaque semaine.

**Kanban.** Les tâches passent dans les colonnes d'un tableau, en flux continu, avec une limite sur le nombre de tâches en cours. C'est léger, ça s'adapte bien aux disponibilités variables et ça montre tout de suite ce qui bloque. Mais sans rythme imposé, on risque de laisser glisser les échéances et de ne jamais prendre de recul.

**Scrumban.** Le tableau et le flux de Kanban, avec des itérations courtes et une réunion de revue empruntées à Scrum.

| Scrum | Kanban | Scrumban |
|---|---|---|---|---|
| Léger à mettre en place | non | oui | oui |
| S'adapte à des dispos variables | moyen | oui | oui |
| Montre les blocages | moyen | oui | oui |
| Donne un rythme et des échéances | oui | non | oui |
| Permet de réviser le plan | oui | oui | oui |

<br>

---

## Notre choix : Kanban avec des itérations d'une semaine

Concrètement, cela donne :

- **un tableau** dans GitHub Projects, avec quatre colonnes : À faire, En cours, En revue (PR ouverte), Terminé ;
- **deux tâches en cours au maximum par personne**, pour finir avant de commencer autre chose ;
- **une itération d'une semaine**, qui se termine par une réunion: ce qui est fini, ce qui bloque, les tâches de la semaine suivante. Jour et heure : à compléter ;
- **pas de point quotidien oral** : quand quelqu'un est bloqué, il le dit sur Discord tout de suite ;
- **les jalons comme échéances fixes** : tout ce qui est nécessaire au MVP passe en priorité jusqu'au 21/12 ;
- **un bilan à chaque jalon** : on met le plan à jour et on écrit ce qui a changé, et pourquoi, comme le demande le sujet pour le MVP ;
- **les vacances planifiées à part** : les tâches entre le 21/12 et le 17/01 sont réparties selon les disponibilités annoncées par chacun.

Une tâche est **terminée** quand sa PR a été relue par un autre membre, que la CI est verte, que la doc est à jour si besoin, et qu'elle est mergée dans `dev`.

Pourquoi ce choix :

- Kanban suit nos disponibilités variables sans nous forcer à tenir un engagement de sprint irréaliste ;
- l'itération d'une semaine nous donne le rythme et le moment de recul qui manquent au Kanban seul ;
- le tableau montre en permanence qui fait quoi et ce qui bloque, ce qui compte quand quatre parties avancent en parallèle ;
- nous gardons de Scrum ce qui nous sert (rythme, revue) sans les rôles ni les réunions quotidiennes.

<br>

---

## Les outils

| Besoin | Outil retenu | Pourquoi | Écarté |
|---|---|---|---|
| Planning et tâches | GitHub Projects | Au même endroit que le code. Gère les responsables, les dates, les jalons, les sous-tâches et les dépendances (« bloqué par ») | Jira (lourd, séparé du code), Trello (pas de dépendances entre tâches) |
| Code et relecture | GitHub, avec pull requests | Une relecture obligatoire avant chaque merge. Le dépôt de travail est poussé automatiquement vers le dépôt Epitech | |
| Intégration continue | GitHub Actions | Déjà en place : vérifications à chaque PR et miroir vers Epitech | GitLab CI (notre code est sur GitHub) |
| Communication | Discord | Déjà utilisé par l'équipe, salons par sujet, partage d'écran | Slack (historique limité en version gratuite) |
| Documentation | Markdown dans le dépôt (`doc/`) | Versionnée avec le code et relue en PR comme le reste | Notion, Google Docs (hors du dépôt, pas versionnés avec le code) |
| Schémas | Mermaid et Excalidraw | Gratuits, et Mermaid s'écrit directement dans le Markdown | |
| Contrat entre client et serveur | OpenAPI (Swagger) généré par NestJS | Le web et le mobile avancent sans attendre le serveur | |
| Environnement | Docker Compose | Le même environnement pour tout le monde, exigé par le sujet | |

<br>

---

## Nos conventions

**Branches.** Une branche par tâche, préfixée par son type : `feat/`, `fix/`, `docs/`, `poc/`, `ci/`. Elle part de `dev` et y revient par une PR. `main` contient la version livrée : la CI la pousse vers le dépôt Epitech.

**Commits.** Format Conventional Commits : `feat:`, `fix:`, `docs:`, `ci:`, etc.

**Tâches.** Une tâche est une issue sur le dépôt Epitech, avec un responsable, une date de début, une date de fin, un jalon et ses dépendances. Une PR indique l'issue qu'elle traite, avec son chemin complet (`EpitechPGE3-2026/G-YEP-500-PAR-5-1-area-8#12`), puisque le code et les issues ne sont pas sur le même dépôt.

<br>

---

## Ce qu'on vérifiera au MVP

Au jalon du MVP, nous regarderons si le rythme d'une semaine a tenu et si la limite de deux tâches en cours a été respectée. Si ce n'est pas le cas, nous changerons de fonctionnement et nous l'écrirons dans ce document, avec la raison.
