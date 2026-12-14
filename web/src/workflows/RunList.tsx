import { useEffect, useState } from 'react';
import { workflowsControllerListRuns, type RunSummaryDto } from '../api/client';
import { formatDate, formatDuration, requestError } from './format';

// last runs of a workflow 1 = new
export function RunList({ workflowId }: { workflowId: string }) {
  const [runs, setRuns] = useState<RunSummaryDto[]>();
  const [error, setError] = useState('');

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
          {run.error && ` : ${run.error}`}
        </li>
      ))}
    </ol>
  );
}