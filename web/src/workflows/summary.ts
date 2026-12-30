import type { RunSummaryDto, WorkflowNodeDto } from '../api/client';

const SERVICE_NAMES: Record<string, string> = {
  timer: 'Timer',
  echo: 'Echo',
  discord: 'Discord',
  condition: 'Condition',
};

const BRANCH_ORDER: Record<WorkflowNodeDto['branch'], number> = { MAIN: 0, THEN: 1, ELSE: 2 };

// services used by a workflow
export function workflowServices(nodes: WorkflowNodeDto[]): string[] {
  const sorted = [...nodes].sort(
    (a, b) =>
      Number(b.kind === 'TRIGGER') - Number(a.kind === 'TRIGGER') ||
      BRANCH_ORDER[a.branch] - BRANCH_ORDER[b.branch] ||
      a.position - b.position,
  );
  const names = sorted.map((node) => {
    const service = node.type.split('.')[0];
    return SERVICE_NAMES[service] ?? service.charAt(0).toUpperCase() + service.slice(1);
  });
  return [...new Set(names)];
}

export type RunTone = 'ok' | 'error' | 'running' | 'waiting';

// text and color of a run status
export const RUN_STATUS: Record<RunSummaryDto['status'], { label: string; tone: RunTone }> = {
  SUCCEEDED: { label: 'Réussi', tone: 'ok' },
  FAILED: { label: 'Échoué', tone: 'error' },
  RUNNING: { label: 'En cours', tone: 'running' },
  SUSPENDED: { label: 'En attente', tone: 'waiting' },
  REJECTED: { label: 'Refusé', tone: 'error' },
};

// short date of a run
export function formatWhen(iso: string): string {
  const date = new Date(iso);
  const day = date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
  const time = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return `${day} à ${time}`;
}