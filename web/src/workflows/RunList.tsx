import { useEffect, useState } from 'react';
import { workflowsControllerListRuns, type RunSummaryDto } from '../api/client';
import { formatDate, formatDuration, requestError } from './format';
import { RunDetail } from './RunDetail';

// last runs of a workflow 1 = new
export function RunList({ workflowId }: { workflowId: string }) {
  const [runs, setRuns] = useState<RunSummaryDto[]>();
  const [error, setError] = useState('');
  const [openRun, setOpenRun] = useState('');

  useEffect(() => {
    workflowsControllerListRuns({ path: { id: workflowId }, query: { limit: 20 } }).then(({ data, response }) => {
      if (data) 
        setRuns(data);
      else 
        setError(requestError(response?.status));
    });
  }, [workflowId]);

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
          {openRun === run.id && <RunDetail workflowId={workflowId} runId={run.id} />}
        </li>
      ))}
    </ol>
  );
}