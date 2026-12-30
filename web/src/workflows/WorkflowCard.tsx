import type { WorkflowResponseDto } from '../api/client';
import { LastRun } from './LastRun';
import { RunList } from './RunList';
import { workflowServices } from './summary';

type Props = {
  workflow: WorkflowResponseDto;
  open: boolean;
  busy: boolean;
  onToggle: () => void;
  onOpen: () => void;
};

// one workflow name, services, last run, on / off switch and history
export function WorkflowCard({ workflow, open, busy, onToggle, onOpen }: Props) {
  const historyId = `history-${workflow.id}`;

  return (
    <li className={open ? 'wf-card glass is-open' : 'wf-card glass'}>
      <h2>{workflow.name}</h2>
      <p className="wf-path">
        {workflowServices(workflow.nodes).map((service, index) => (
          <span key={service}>
            {index > 0 && (
              <span className="wf-arrow" aria-hidden="true">
                →
              </span>
            )}
            {service}
          </span>
        ))}
      </p>
      <LastRun workflowId={workflow.id} />
      <div className="wf-actions">
        <button
          type="button"
          role="switch"
          className="switch"
          aria-checked={!!workflow.enabled}
          aria-label={`Actif : ${workflow.name}`}
          disabled={busy}
          onClick={onToggle}
        >
          <span className="switch-track" aria-hidden="true" />
          Actif
        </button>
        <button
          type="button"
          className="btn-arrow glass btn-small"
          aria-expanded={open}
          aria-controls={historyId}
          aria-label={`Historique de ${workflow.name}`}
          onClick={onOpen}
        >
          Historique
        </button>
      </div>
      {open && (
        <div id={historyId}>
          <RunList workflowId={workflow.id} />
        </div>
      )}
    </li>
  );
}