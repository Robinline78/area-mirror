// Historique des exécutions d'un workflow : appels à GET /workflows/:id/runs et
// GET /workflows/:id/runs/:runId, avec le client généré (npm run api).
// Pas d'import de React Native ici : ce code se teste sans téléphone.
import { type RunSummaryDto, workflowsControllerGetRun, workflowsControllerListRuns } from './generated';
import { bearer, withTimeout } from './request';
import type { WorkflowError } from './workflows';

export type RunStatus = RunSummaryDto['status'];

export type Run = {
  id: string;
  status: RunStatus;
  error: string | null;
  startedAt: string;
  durationMs: number | null; // null : pas encore terminée
};

export type RunStep = {
  key: string; // nom du nœud dans le workflow : « trigger », « node_2 »…
  type: string; // identifiant dans le catalogue : « timer.every_day »…
  status: RunStatus;
  error: string | null;
  durationMs: number | null;
};

// stepsPurged : le serveur supprime le détail des nœuds après quelques jours (ADR-0007).
export type RunDetail = Run & { steps: RunStep[]; stepsPurged: boolean };

export type RunResult<T> = { ok: true; data: T } | { ok: false; error: WorkflowError };

// Les plus récentes seulement : assez pour voir ce que le workflow vient de faire.
const RUNS_LIMIT = 20;

export async function listRuns(
  address: string,
  token: string,
  workflowId: string,
): Promise<RunResult<Run[]>> {
  const { data, response } = await withTimeout((signal) =>
    workflowsControllerListRuns({
      baseUrl: address,
      headers: bearer(token),
      path: { id: workflowId },
      query: { limit: RUNS_LIMIT },
      signal,
    }),
  );
  if (response?.status === 200 && Array.isArray(data)) return { ok: true, data: data.map(toRun) };
  return { ok: false, error: errorOf(response) };
}

export async function getRun(
  address: string,
  token: string,
  workflowId: string,
  runId: string,
): Promise<RunResult<RunDetail>> {
  const { data, response } = await withTimeout((signal) =>
    workflowsControllerGetRun({
      baseUrl: address,
      headers: bearer(token),
      path: { id: workflowId, runId },
      signal,
    }),
  );
  if (response?.status === 200 && Array.isArray(data?.steps)) {
    const steps = data.steps.map((step) => ({
      key: step.nodeKey,
      type: step.nodeType,
      status: step.status,
      error: step.error ?? null,
      durationMs: step.durationMs ?? null,
    }));
    return { ok: true, data: { ...toRun(data), steps, stepsPurged: data.stepsPurged === true } };
  }
  return { ok: false, error: errorOf(response) };
}

// On ne garde que ce que les écrans affichent.
function toRun({ id, status, error, startedAt, durationMs }: RunSummaryDto): Run {
  return { id, status, error: error ?? null, startedAt, durationMs: durationMs ?? null };
}

function errorOf(response: Response | undefined): WorkflowError {
  if (!response) return 'unreachable';
  if (response.status === 401) return 'expired';
  if (response.status === 404) return 'not-found';
  return 'server-error';
}
