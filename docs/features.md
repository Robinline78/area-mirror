# Features bonus retenues

Kylian Gicquel

Milestone 1 (Plan). Statut : sélection validée par l'équipe, responsables proposés à confirmer.

---

## La sélection

Le sujet demande au moins 8 points de features bonus pour un groupe de quatre (2 × 4). Nous en avons retenu **9**, une par membre, dans **quatre domaines différents**.

| Feature | Domaine | Points | Responsable | Suivi |
|---|---|---|---|---|
| SYS-OBS : observabilité | Système | 3 | Gabriel | #99 |
| ENG-ADMIN : espace d'administration | Ingénierie | 2 | Robin | #100 |
| SEC-AUTH : authentification renforcée | Sécurité | 2 | Alexis | #101 |
| AI-REVIEW : validation humaine | IA | 2 | Kylian | #87 |
| **Total** | | **9** | | |

Les numéros renvoient aux issues du GitHub Project. Chaque issue reprend tous les critères d'acceptation de la feature sous forme de cases à cocher.

<br>

---

## Comment nous avons choisi

Le sujet donne deux conseils : choisir contre nos faiblesses plutôt que pour notre confort, et varier les domaines. Nous avons donc suivi trois règles.

**Un domaine différent par feature.** Système, ingénierie, sécurité et IA : chacun travaille sur un domaine qu'il n'a pas forcément pratiqué, et le produit gagne sur plusieurs plans à la fois.

**Une feature par membre.** Chacun porte une feature et peut la défendre seul. La charge est répartie, comme le demande le sujet.

**Des features qui se renforcent entre elles.** Nos quatre features touchent les mêmes objets : les comptes et les exécutions de workflows.

- ENG-ADMIN doit renvoyer vers l'historique des exécutions de SYS-OBS, sans le dupliquer.
- Un utilisateur désactivé par ENG-ADMIN ne doit plus pouvoir se connecter : c'est le terrain de SEC-AUTH.
- Une exécution rejetée par AI-REVIEW doit apparaître dans l'historique de SYS-OBS, avec un état distinct d'un échec.

Nous avons écarté les features d'IA qui demandent d'appeler un vrai modèle (AI-NODE, AI-EVAL) : elles ajoutent une dépendance à un fournisseur externe et un coût, pour un intérêt limité dans nos workflows. AI-REVIEW apporte la dimension IA sans appeler de modèle.

<br>

---

## SYS-OBS : observabilité (3 points)

**Ce que dit le client.** « J'ai besoin de comprendre une exécution de workflow après coup, et de voir le comportement du produit dans le temps. »

**Le besoin reformulé.** Quand un workflow échoue, il faut pouvoir retrouver ce qui s'est passé, nœud par nœud, sans fouiller les logs. Et il faut voir d'un coup d'œil combien le produit tourne et ce qui échoue le plus.

**Ce que la feature demande.**

- Chaque exécution laisse une trace complète : AREA, utilisateur, durée, nœuds exécutés avec leurs entrées et sorties, résultat.
- Une exécution terminée n'est jamais réécrite.
- Le nombre d'exécutions, le taux d'échec et la durée sont exposés dans un format lu tel quel par Prometheus.
- Un dashboard Grafana démarre avec la stack et se remplit sans réglage manuel.
- Depuis le web, on voit combien le produit a tourné sur une période et quelle AREA échoue le plus.
- L'historique, les métriques et les vues web lisent une seule source.

**Ce qu'on va apprendre.** Mettre en place une vraie chaîne de supervision (métriques, Prometheus, Grafana), et garantir par la base de données qu'un historique ne peut pas être modifié.

**Responsable : Gabriel.** L'historique des exécutions est stocké dans PostgreSQL, qu'il a choisi et étudié. Le dashboard touche aussi à Docker Compose (Robin) et les vues web au client web (Kylian).

<br>

---

## ENG-ADMIN : espace d'administration (2 points)

**Ce que dit le client.** « Le support doit administrer le produit sans ouvrir la base de données ni voler les identifiants des utilisateurs. »

**Le besoin reformulé.** Le support doit pouvoir agir sur un compte ou un service problématique depuis le produit lui-même, sans accès direct à la base, et chacune de ses actions doit laisser une trace.

**Ce que la feature demande.**

- Un rôle administrateur protège l'espace d'administration, un utilisateur normal est refusé.
- Un administrateur peut désactiver un utilisateur, qui ne peut alors plus se connecter.
- Il peut désactiver un service : les AREA qui en dépendent arrêtent de se déclencher.
- Il peut consulter les AREA d'un utilisateur sans jamais voir ses tokens.
- Chaque action d'administration est enregistrée avec son auteur et sa date.
- L'espace renvoie vers l'historique des exécutions de SYS-OBS.

**Ce qu'on va apprendre.** Gérer des rôles et des droits, concevoir un journal d'audit, et faire en sorte qu'une donnée sensible (les tokens) ne sorte jamais, même pour un administrateur.

**Responsable : Robin.**

<br>

---

## SEC-AUTH : authentification renforcée (2 points)

**Ce que dit le client.** « Personne ne doit abuser de notre callback de connexion, et un robot ne doit pas tester des mots de passe toute la nuit sans résistance ni trace. »

**Le besoin reformulé.** La connexion locale, la connexion OIDC et les abonnements OAuth doivent résister aux abus classiques, sur le web comme sur mobile, et une attaque doit laisser des traces exploitables.

**Ce que la feature demande.**

- Les adresses de redirection suivent une liste exacte, une adresse proche mais invalide est refusée.
- Un callback non sollicité ou rejoué est refusé.
- L'interception du code d'autorisation est empêchée (PKCE).
- Les mêmes protections fonctionnent sur la connexion mobile.
- Inscription et connexion sont limitées en nombre d'essais. Au-delà, le serveur répond avec le code HTTP 429 et le délai à attendre.
- Un utilisateur légitime n'est jamais bloqué définitivement.
- Les essais bloqués sont enregistrés avec l'adresse et l'heure, jamais le mot de passe.

**Ce qu'on va apprendre.** Attaquer avant de protéger : la feature n'est validée que si l'on rejoue, une fois les protections en place, la même attaque que celle lancée avant. C'est la démarche de nos projets de sécurité, appliquée à notre propre produit.

**Responsable : Alexis.** Il construit l'authentification du serveur : les protections se conçoivent en même temps qu'elle.

<br>

---

## AI-REVIEW : validation humaine (2 points)

**Ce que dit le client.** « Votre produit peut préparer la réponse, mais l'une de mes équipes la valide, et je veux savoir ce qui se passe quand personne ne le fait. »

**Le besoin reformulé.** Certains workflows ne doivent pas agir seuls : un nœud met l'exécution en pause jusqu'à ce qu'un humain approuve, modifie ou refuse la valeur préparée.

**Ce que la feature demande.**

- Un nœud de revue suspend l'exécution, et rien de ce qui suit ne s'exécute.
- Une exécution suspendue survit à un redémarrage du serveur.
- Le web liste les revues en attente, et une approbation reprend la chaîne.
- Une valeur modifiée avant l'approbation est celle que reçoivent les nœuds suivants.
- Un refus termine l'exécution comme « rejetée », distincte d'un échec.
- Sans réponse, l'exécution atteint l'état prévu après le délai configuré.
- Le mobile liste les revues en attente. On ne peut y répondre que sur le web.

**Ce qu'on va apprendre.** Concevoir un workflow qui s'arrête et reprend plus tard, ce qui oblige à sauvegarder l'état d'une exécution en cours. C'est un vrai sujet d'architecture du moteur.

**Responsable : Kylian.** La revue se fait dans le client web, que je développe. La suspension côté moteur se fera avec Gabriel.

<br>

---

## Ce qui sera visible au MVP

Le sujet attend au MVP un avancement visible sur au moins un tiers des points, soit **3 points sur 9**.

- **SYS-OBS** : chaque exécution du workflow de démonstration laisse déjà une trace complète en base, consultable par l'API.
- **SEC-AUTH** : la boucle d'attaque sur la connexion est écrite et lancée, puis la limitation du nombre d'essais est en place.

Les autres critères arrivent au Final. La sélection peut encore changer une fois, au MVP. Ensuite, elle est figée.

<br>

---

## Les risques identifiés

**AI-REVIEW change la conception du moteur.** Une exécution doit pouvoir s'arrêter et reprendre après un redémarrage. Il faut donc sauvegarder l'état d'une exécution dès la conception du moteur, et non pas l'ajouter à la fin.

**SEC-AUTH doit commencer par l'attaque.** Le critère demande de rejouer « la boucle d'attaque utilisée avant que la limite existe ». Si on ajoute la limite d'abord, on ne pourra plus montrer l'avant et l'après.

**SYS-OBS est la plus grosse feature.** Trois points, et du travail dans quatre endroits : base de données, API, Docker Compose, client web. C'est pour ça qu'elle commence avant le MVP.

**ENG-ADMIN dépend des hooks.** Désactiver un service doit arrêter les AREA qui en dépendent : les hooks devront vérifier l'état du service avant chaque déclenchement.

Si une feature se révèle beaucoup plus difficile que prévu, nous préviendrons l'encadrant tant que la sélection peut encore changer, et nous l'expliquerons dans le post-mortem.
