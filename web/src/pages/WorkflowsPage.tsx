import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { workflowsControllerList, workflowsControllerSetEnabled, type WorkflowResponseDto } from '../api/client';
import { requestError } from '../workflows/format';
import { RunList } from '../workflows/RunList';

// workflows of the logged in user: enable or disable each one and see its runs
export function WorkflowsPage() {
  const [workflows, setWorkflows] = useState<WorkflowResponseDto[]>();
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState('');

  useEffect(() => {
    workflowsControllerList().then(({ data, response }) => {
      if (data) 
        setWorkflows(data);
      else 
        setError(requestError(response?.status));
    });
  }, []);

  async function toggle(workflow: WorkflowResponseDto) {
    setError('');
    const { data, response } = await workflowsControllerSetEnabled({
      path: { id: workflow.id },
      body: { enabled: !workflow.enabled },
    });
    if (data) 
        setWorkflows((list) => list?.map((w) => (w.id === data.id ? data : w)));
    else 
        setError(requestError(response?.status));
  }

  if (!workflows) 
    return error ? <p role="alert">{error}</p> : <p>Loading…</p>;

  return (
    <>
      <h1>My workflows</h1>
      {error && <p role="alert">{error}</p>}
      {workflows.length === 0 ? (
        <p>
          No workflow yet. <Link to="/workflows/new">Create one</Link>
        </p>
      ) : (
        <ul>
          {workflows.map((workflow) => (
            <li key={workflow.id}>
              <strong>{workflow.name}</strong> : {workflow.enabled ? 'enabled' : 'disabled'}{' '}
              <button type="button" onClick={() => toggle(workflow)}>
                {workflow.enabled ? 'Disable' : 'Enable'} {workflow.name}
              </button>{' '}
              <button
                type="button"
                aria-expanded={openId === workflow.id}
                onClick={() => setOpenId(openId === workflow.id ? '' : workflow.id)}
              >
                Runs of {workflow.name}
              </button>
              {openId === workflow.id && <RunList workflowId={workflow.id} />}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}