import { loadToken } from './session';

export type Workflow = {
  id: string;
  name: string;
  enabled: boolean;
};

export type RunSummary = {
  id: string;
  status: string;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
  durationMs: number | null;
};

export type RunStep = {
  nodeKey: string;
  nodeType: string;
  status: string;
  input: unknown;
  output: unknown;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
  durationMs: number | null;
};

export type RunDetail = RunSummary & {
  workflowId: string;
  steps: RunStep[];
  stepsPurged: boolean;
};

export async function listWorkflows(address: string): Promise<Workflow[]> {
  const body = await request(address, '/workflows');
  if (!Array.isArray(body)) throw new Error('Impossible de charger les workflows.');
  return body as Workflow[];
}

export async function setWorkflowEnabled(
  address: string,
  workflowId: string,
  enabled: boolean,
): Promise<Workflow> {
  return (await request(address, `/workflows/${encodeURIComponent(workflowId)}/enabled`, {
    method: 'PATCH',
    body: JSON.stringify({ enabled }),
  })) as Workflow;
}

export async function listWorkflowRuns(address: string, workflowId: string): Promise<RunSummary[]> {
  const body = await request(address, `/workflows/${encodeURIComponent(workflowId)}/runs`);
  if (!Array.isArray(body)) throw new Error('Impossible de charger les exécutions.');
  return body as RunSummary[];
}

export async function getWorkflowRun(
  address: string,
  workflowId: string,
  runId: string,
): Promise<RunDetail> {
  return (await request(
    address,
    `/workflows/${encodeURIComponent(workflowId)}/runs/${encodeURIComponent(runId)}`,
  )) as RunDetail;
}

async function request(address: string, path: string, options: RequestInit = {}): Promise<unknown> {
  const token = await loadToken();
  if (!token) throw new Error('Votre session a expiré. Reconnectez-vous.');
  const response = await fetch(`${address}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = isRecord(body) && typeof body.message === 'string'
      ? body.message
      : `Erreur du serveur (${response.status}).`;
    throw new Error(message);
  }
  return body;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
