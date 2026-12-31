import { useState } from 'react';
import type { AdminServiceDto, AdminWorkflowDto } from '../api/client';
import { RunList } from '../workflows/RunList';
import { formatParam, workflowState } from './format';

type Props = {
  workflow: AdminWorkflowDto;
  ownerId: string;
  ownerDisabled: boolean;
  services: AdminServiceDto[];
};

// one workflow of a user, read only
export function AdminWorkflow({ workflow, ownerId, ownerDisabled, services }: Props) {
  const [open, setOpen] = useState(false);
  const state = workflowState(workflow, ownerDisabled, services);
  const historyId = `history-${workflow.id}`;

  return (
    <li className={open ? 'wf-card glass is-open' : 'wf-card glass'}>
      <h3>{workflow.name}</h3>
      <p className="wf-last">
        <span className={state.running ? 'dot dot-ok' : 'dot dot-none'} aria-hidden="true" />
        {state.label}
      </p>
      <ul className="admin-nodes">
        {workflow.nodes.map((node) => (
          <li key={node.key}>
            {node.type}
            {node.branch !== 'MAIN' && (node.branch === 'THEN' ? ' (alors)' : ' (sinon)')}
            <dl>
              {Object.entries(node.params).map(([name, value]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{formatParam(value)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <div className="wf-actions">
        <button
          type="button"
          className="btn-arrow glass btn-small"
          aria-expanded={open}
          aria-controls={historyId}
          aria-label={`Historique de ${workflow.name}`}
          onClick={() => setOpen(!open)}
        >
          Historique
        </button>
      </div>
      {open && (
        <div id={historyId}>
          <RunList workflowId={workflow.id} ownerId={ownerId} />
        </div>
      )}
    </li>
  );
}
