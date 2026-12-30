# Métriques des exécutions

`GET /metrics` publie l'activité des workflows au format texte de Prometheus (version 0.0.4).
Les choix sont expliqués dans l'[ADR-0009](ADR/ADR-0009-metriques.md).

## Accès

Renseigner `METRICS_TOKEN` dans `.env`, puis :

```sh
curl -H "Authorization: Bearer $METRICS_TOKEN" http://localhost:3000/metrics
```

| Réponse | Cause |
|---|---|
| `200` | Métriques |
| `401` | Jeton absent ou faux |
| `404` | `METRICS_TOKEN` n'est pas configuré : la route est désactivée |
| `500` | Base de données indisponible |

## Métriques publiées

| Nom | Type | Labels | Sens |
|---|---|---|---|
| `area_workflow_runs_total` | compteur | `status` : `succeeded`, `failed`, `rejected` | Exécutions terminées |
| `area_workflow_runs_active` | jauge | `status` : `running`, `suspended` | Exécutions non terminées |
| `area_workflow_runs_failure_ratio` | jauge | — | Taux d'échec depuis le début, de 0 à 1 ; `NaN` sans exécution |
| `area_workflow_run_duration_seconds` | histogramme | `le` | Durée des exécutions terminées, en secondes |

Le taux d'échec est `failed / (succeeded + failed)` : une exécution refusée par un humain
(`rejected`) n'est pas un échec.

## Requêtes utiles (PromQL)

```promql
# Exécutions terminées sur la dernière heure
sum(increase(area_workflow_runs_total[1h]))

# Taux d'échec sur la dernière heure
sum(increase(area_workflow_runs_total{status="failed"}[1h]))
  / sum(increase(area_workflow_runs_total{status=~"succeeded|failed"}[1h]))

# Durée sous laquelle se terminent 95 % des exécutions
histogram_quantile(0.95, sum by (le) (rate(area_workflow_run_duration_seconds_bucket[1h])))
```

## Dashboard Grafana

Prometheus et Grafana démarrent avec la stack. Ouvrir http://localhost:3001 et se connecter avec
`admin` et `GRAFANA_PASSWORD` (`admin` si la variable est absente) : le dashboard des exécutions est
la page d'accueil, sans réglage.

| Panneau | Contenu |
|---|---|
| Serveur | Prometheus arrive-t-il à lire `/metrics` |
| Terminées, Taux d'échec, Durée moyenne | Depuis la première exécution |
| Non terminées | En cours ou en attente de validation |
| Exécutions par statut | Compte exact sur les 5 minutes précédentes |
| Taux d'échec, Durée | Sur les 15 minutes précédentes |

Pour le voir se remplir, lancer les [données de démonstration](../README.md#données-de-démonstration)
et attendre deux ou trois minutes.

- **Dashboard vide et serveur « Injoignable »** : vérifier que `METRICS_TOKEN` est dans `.env`, puis
  relancer `docker compose up -d`. Le détail de l'erreur est sur http://localhost:9090/targets.
- **Accès** : les deux ports n'écoutent que sur la machine qui lance la stack. Depuis une autre
  machine, passer par un tunnel : `ssh -L 3001:localhost:3001 <serveur>`.
- **Modifier le dashboard** : éditer [`executions.json`](../monitoring/grafana/dashboards/executions.json).
  L'interface refuse d'enregistrer, pour que git reste la référence.
