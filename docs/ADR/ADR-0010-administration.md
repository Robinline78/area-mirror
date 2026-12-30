# ADR-0010 : Espace d'administration

- Statut : Accepté
- Date : 2026-12-30

## Contexte

ENG-ADMIN demande que le support administre le produit « sans ouvrir la base de données ni voler les identifiants des utilisateurs » : désactiver un compte ou un service, consulter les AREA d'un utilisateur, et garder une trace de chaque action. [ADR-0002](ADR-0002-db-schema.md) prévoyait déjà `services.disabledAt` et la règle « un hook ne se déclenche que si le service et l'utilisateur sont actifs ».

## Options envisagées

- **Premier administrateur** : une variable d'environnement avec des emails (le rôle change au redémarrage, sans trace), une route d'API (il faudrait déjà un administrateur), ou une commande sur le serveur. Retenu : la commande.
- **Compte désactivé** : révoquer ses sessions seulement (une session créée ensuite par un autre chemin, comme la connexion Google, passerait), ou vérifier le compte à chaque requête. Retenu : les deux.
- **Service désactivé** : laisser le workflow se déclencher et échouer sur la réaction concernée (une exécution en échec à chaque événement), ou ne pas le déclencher. Retenu : ne pas le déclencher.
- **Événements survenus pendant une désactivation** : les rattraper à la réactivation, ou repartir de maintenant. Retenu : repartir de maintenant, pour ne pas envoyer d'un coup plusieurs jours de messages.
- **Journal** : des lignes de log du serveur (perdues, modifiables), ou une table. Retenu : une table protégée par la base, comme les runs ([ADR-0008](ADR-0008-runs-immuables.md)).

## Décision

- **Rôle.** `users.role` vaut `USER` ou `ADMIN`. `AdminGuard` protège toutes les routes `/admin` ; le rôle est relu en base à chaque requête, donc un rôle retiré l'est aussitôt. Il se donne avec `npm run admin -- grant <email>`, pour un compte confirmé seulement.
- **Utilisateur désactivé.** `users.disabledAt` est renseigné et ses sessions sont révoquées dans la même transaction. La connexion répond `403`, mais seulement si le mot de passe est juste, et toute session du compte est refusée. Ses workflows ne se déclenchent plus. Un administrateur ne peut pas désactiver son propre compte.
- **Service désactivé.** Un workflow est arrêté dès qu'un de ses nœuds utilise le service, même dans une branche de la condition. Son réglage « activé » n'est pas modifié : il repart seul à la réactivation.
- **Identifiants tiers.** Les réponses choisissent leurs champs un par un, sans jamais lire la table des tokens. Les paramètres déclarés `sensitive` dans le catalogue (l'URL d'un webhook Discord) sont remplacés par `[redacted]`. Si un type de nœud n'est plus au catalogue, tous ses paramètres sont masqués.
- **Journal.** `admin_log_entries` garde l'action, l'auteur, la cible et la date. L'entrée est écrite dans la même transaction que l'action : l'une n'existe pas sans l'autre. Un trigger PostgreSQL refuse toute modification et toute suppression. Une action sans effet n'est pas enregistrée.
- **Historique.** L'administration lit les exécutions avec `RunHistory` ([ADR-0007](ADR-0007-historique-executions.md)), le même code que pour leur propriétaire. Rien n'est copié.

## Conséquences

- Le support n'a plus besoin de la base, sauf pour le premier rôle, qui demande un accès au serveur. L'auteur de cette commande n'est pas connu : l'entrée du journal a un auteur vide.
- Les événements survenus pendant une désactivation sont perdus. C'est voulu.
- Une exécution déjà commencée quand un compte est désactivé va jusqu'au bout. Si c'est un service, ses réactions restantes échouent.
- Consulter un compte n'est pas enregistré : le journal couvre les actions qui modifient l'état.
- Un paramètre sensible oublié dans le catalogue serait visible : tout nouveau service doit déclarer les siens.
- `users` ne peut pas perdre un compte cité comme auteur dans le journal (`ON DELETE RESTRICT`).
- Implémentation : [`server/src/admin/`](../../server/src/admin/), pages web [`web/src/admin/`](../../web/src/admin/), migration [`20261230190000_admin_space`](../../server/prisma/migrations/20261230190000_admin_space/migration.sql).
