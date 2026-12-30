import { useEffect, useState } from 'react';
import { adminControllerGetRun, workflowsControllerGetRun, type RunDetailDto } from '../api/client';
import { formatDuration, requestError } from './format';

type Props = { workflowId: string; runId: string; ownerId?: string };

// result of each node of one run (ownerId: see RunList)
export function RunDetail({ workflowId, runId, ownerId }: Props) {
  const [run, setRun] = useState<RunDetailDto>();
  const [error, setError] = useState('');

  useEffect(() => {
    const request = ownerId
      ? adminControllerGetRun({ path: { id: ownerId, workflowId, runId } })
      : workflowsControllerGetRun({ path: { id: workflowId, runId } });
    request.then(({ data, response }) => {
      if (data) 
        setRun(data);
      else
        setError(requestError(response?.status));
    });
  }, [workflowId, runId, ownerId]);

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