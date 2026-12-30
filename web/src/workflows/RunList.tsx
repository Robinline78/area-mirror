import { useEffect, useState } from 'react';
import { adminControllerListRuns, workflowsControllerListRuns, type RunSummaryDto } from '../api/client';
import { formatDate, formatDuration, requestError } from './format';
import { RunDetail } from './RunDetail';

// last runs of a workflow 1 = new (ownerId: an administrator reads the workflow of this user)
export function RunList({ workflowId, ownerId }: { workflowId: string; ownerId?: string }) {
  const [runs, setRuns] = useState<RunSummaryDto[]>();
  const [error, setError] = useState('');
  const [openRun, setOpenRun] = useState('');

  useEffect(() => {
    const query = { limit: 20 };
    const request = ownerId
      ? adminControllerListRuns({ path: { id: ownerId, workflowId }, query })
      : workflowsControllerListRuns({ path: { id: workflowId }, query });
    request.then(({ data, response }) => {
      if (data) 
        setRuns(data);
      else 
        setError(requestError(response?.status));
    });
  }, [workflowId, ownerId]);

  if (error) 
    return <p role="alert">{error}</p>;
  if (!runs) 
    return <p>Loading…</p>;
  if (runs.length === 0) 
    return <p>No run yet: the workflow runs when its trigger fires.</p>;

  return (
    <ol>
      {runs.map((run) => (
        <li key={run.id}>
          {formatDate(run.startedAt)} : {run.status} ({formatDuration(run.durationMs)})
          {run.error && ` : ${run.error}`}{' '}
          <button
            type="button"
            aria-expanded={openRun === run.id}
            aria-label={`Steps of the run of ${formatDate(run.startedAt)}`}
            onClick={() => setOpenRun(openRun === run.id ? '' : run.id)}
          >
            Steps
          </button>
          {openRun === run.id && <RunDetail workflowId={workflowId} runId={run.id} ownerId={ownerId} />}
        </li>
      ))}
    </ol>
  );
}