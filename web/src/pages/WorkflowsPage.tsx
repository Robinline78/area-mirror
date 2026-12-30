import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { workflowsControllerList, workflowsControllerSetEnabled, type WorkflowResponseDto } from '../api/client';
import { requestError } from '../workflows/format';
import { WorkflowCard } from '../workflows/WorkflowCard';

// workflows of the logged in user
export function WorkflowsPage() {
  const [workflows, setWorkflows] = useState<WorkflowResponseDto[]>();
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState('');
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    workflowsControllerList().then(({ data, response }) => {
      if (data) setWorkflows(data);
      else setError(requestError(response?.status));
    });
  }, []);

  async function toggle(workflow: WorkflowResponseDto) {
    setError('');
    setBusyId(workflow.id);
    const { data, response } = await workflowsControllerSetEnabled({
      path: { id: workflow.id },
      body: { enabled: !workflow.enabled },
    });
    setBusyId('');
    if (data) setWorkflows((list) => list?.map((w) => (w.id === data.id ? data : w)));
    else setError(requestError(response?.status));
  }

  return (
    <>
      <div className="page-head">
        <h1 className="page-title">Mes workflows</h1>
        {workflows && workflows.length > 0 && (
          <Link className="btn-arrow glass" to="/workflows/new">
            Nouveau workflow
          </Link>
        )}
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {!workflows ? (
        !error && <p>Chargement…</p>
      ) : workflows.length === 0 ? (
        <div className="empty glass">
          <p>Aucun workflow pour l'instant.</p>
          <Link className="btn-arrow glass" to="/workflows/new">
            Créer mon premier workflow
          </Link>
        </div>
      ) : (
        <ul className="wf-grid">
          {workflows.map((workflow) => (
            <WorkflowCard
              key={workflow.id}
              workflow={workflow}
              open={openId === workflow.id}
              busy={busyId === workflow.id}
              onToggle={() => toggle(workflow)}
              onOpen={() => setOpenId(openId === workflow.id ? '' : workflow.id)}
            />
          ))}
        </ul>
      )}
    </>
  );
}