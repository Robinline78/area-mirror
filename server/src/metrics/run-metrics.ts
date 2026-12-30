/** Limites des tranches de durée, en secondes. Une réaction est coupée à 30 s. */
export const DURATION_BUCKETS = [
  0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60, 300,
];

export const PROMETHEUS_CONTENT_TYPE =
  'text/plain; version=0.0.4; charset=utf-8';

const FINISHED = ['SUCCEEDED', 'FAILED', 'REJECTED'];
const ACTIVE = ['RUNNING', 'SUSPENDED'];

/** Les runs d'un statut. `buckets[i]` compte ceux qui durent au plus `DURATION_BUCKETS[i]`. */
export interface RunTotals {
  status: string;
  count: number;
  seconds: number;
  buckets: number[];
}

/** Écrit les totaux au format texte de Prometheus. */
export function formatRunMetrics(totals: readonly RunTotals[]): string {
  const count = (status: string) =>
    totals.find((row) => row.status === status)?.count ?? 0;
  // Un statut sans run vaut 0 : Prometheus ne sait pas calculer sur une série absente.
  const byStatus = (name: string, statuses: string[]) =>
    statuses.map(
      (status) => `${name}{status="${status.toLowerCase()}"} ${count(status)}`,
    );

  const finished = totals.filter(({ status }) => FINISHED.includes(status));
  const sum = (value: (row: RunTotals) => number) =>
    finished.reduce((total, row) => total + value(row), 0);
  const finishedCount = sum((row) => row.count);
  const duration = 'area_workflow_run_duration_seconds';

  return [
    ...header(
      'area_workflow_runs_total',
      'counter',
      'Finished workflow runs by final status.',
    ),
    ...byStatus('area_workflow_runs_total', FINISHED),
    ...header(
      'area_workflow_runs_active',
      'gauge',
      'Workflow runs that are not finished.',
    ),
    ...byStatus('area_workflow_runs_active', ACTIVE),
    ...header(
      'area_workflow_runs_failure_ratio',
      'gauge',
      'Failed runs divided by succeeded and failed runs, since the beginning.',
    ),
    // 0 / 0 donne NaN, la valeur prévue par Prometheus pour « pas de donnée ».
    `area_workflow_runs_failure_ratio ${count('FAILED') / (count('SUCCEEDED') + count('FAILED'))}`,
    ...header(duration, 'histogram', 'Duration of finished workflow runs.'),
    ...DURATION_BUCKETS.map(
      (limit, index) =>
        `${duration}_bucket{le="${limit}"} ${sum((row) => row.buckets[index])}`,
    ),
    `${duration}_bucket{le="+Inf"} ${finishedCount}`,
    `${duration}_sum ${sum((row) => row.seconds)}`,
    `${duration}_count ${finishedCount}`,
    '',
  ].join('\n');
}

function header(name: string, type: string, help: string): string[] {
  return [`# HELP ${name} ${help}`, `# TYPE ${name} ${type}`];
}
