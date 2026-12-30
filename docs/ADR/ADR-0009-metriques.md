# ADR-0009 : Métriques des exécutions

- Statut : Accepté
- Date : 2026-12-30

## Contexte

SYS-OBS demande le nombre d'exécutions, le taux d'échec et la durée en HTTP, dans un format qu'un outil du marché lit sans adaptation. L'historique, les métriques et les vues web doivent lire une seule source : `workflow_runs` ([ADR-0007](ADR-0007-historique-executions.md)). Le port du serveur est public, et ces chiffres décrivent l'activité de tous les utilisateurs.

## Options envisagées

- **Outil** : Grafana branché directement sur PostgreSQL (un conteneur de moins, mais aucune métrique en HTTP et un accès à la base à protéger), un service hébergé comme Datadog (compte, coût, données envoyées dehors), ou Prometheus et Grafana. Retenu : Prometheus et Grafana.
- **Calcul** : compteurs en mémoire (l'usage courant, mais remis à zéro à chaque redémarrage et seconde source à garder cohérente), ou requête SQL à chaque lecture. Retenu : la requête.
- **Écriture du format** : `prom-client`, ou le texte écrit par notre code. La bibliothèque compte des événements en mémoire et ne sait pas publier un histogramme déjà calculé par SQL. Retenu : notre code, une cinquantaine de lignes vérifiées avec `promtool`.
- **Accès** : public, ou protégé par un jeton. Retenu : le jeton.

## Décision

- **`GET /metrics` lit `workflow_runs` en une seule requête**, donc tous les chiffres d'une lecture décrivent le même instant.
- **Totaux par statut seulement**, sans workflow ni utilisateur : le nombre de séries reste fixe et aucun identifiant ne sort de la base. L'AREA qui échoue le plus se lit sur le web.
- **`METRICS_TOKEN`** est exigé en `Authorization: Bearer`. Sans cette variable, la route répond 404 : un oubli de configuration ne publie rien.
- **Taux d'échec = `FAILED / (SUCCEEDED + FAILED)`.** Un run `REJECTED` est une décision humaine, pas une panne.
- **Prometheus et Grafana démarrent avec la stack**, configurés par les fichiers de `monitoring/`. Grafana n'a pas de volume : tout son contenu est dans git. Leurs ports n'écoutent que sur la machine locale, car Prometheus n'a pas d'authentification.
- **Le jeton arrive à Prometheus par une `config` Compose**, pas par un `secret` : un secret absent empêche `docker compose up`, alors que la supervision ne doit jamais bloquer le produit.

Métriques et exemples : [metriques.md](../metriques.md).

## Conséquences

- Un run terminé n'est jamais supprimé ([ADR-0008](ADR-0008-runs-immuables.md)) : les compteurs ne reculent jamais, même après un redémarrage ou la suppression d'un workflow.
- Prometheus ne garde qu'une copie des totaux dans le temps. Perdre ses données efface les courbes passées, pas les exécutions.
- Si la base est en panne, `/metrics` répond 500 et Prometheus voit le serveur comme indisponible.
- Limite : chaque lecture parcourt toute la table. C'est suffisant à notre échelle ; avec des millions de runs, il faudra des totaux précalculés.
- Limite : la durée d'un run validé par un humain (AI-REVIEW) comprendra son attente.
