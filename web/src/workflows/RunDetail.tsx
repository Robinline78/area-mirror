import { useEffect, useState } from 'react';
import { workflowsControllerGetRun, type RunDetailDto } from '../api/client';
import { formatDuration, requestError } from './format';

// result of each node of one run
export function RunDetail({ workflowId, runId }: { workflowId: string; runId: string }) {
  const [run, setRun] = useState<RunDetailDto>();
  const [error, setError] = useState('');

  useEffect(() => {
    workflowsControllerGetRun({ path: { id: workflowId, runId } }).then(({ data, response }) => {
      if (data) 
        setRun(data);
      else
        setError(requestError(response?.status));
    });
  }, [workflowId, runId]);

  if (error) 
    return <p role="alert">{error}</p>;
  if (!run) 
    return <p>Loading…</p>;
  if (run.stepsPurged) 
    return <p>The details of this run were removed by the retention policy.</p>;

  return (
    <table>
      <caption>Steps of the run</caption>
      <thead>
        <tr>
          <th scope="col">Node</th>
          <th scope="col">Type</th>
          <th scope="col">Status</th>
          <th scope="col">Duration</th>
          <th scope="col">Error</th>
        </tr>
      </thead>
      <tbody>
        {run.steps.map((step) => (
          <tr key={step.nodeKey}>
            <td>{step.nodeKey}</td>
            <td>{step.nodeType}</td>
            <td>{step.status}</td>
            <td>{formatDuration(step.durationMs)}</td>
            <td>{step.error ?? ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}