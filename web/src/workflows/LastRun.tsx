import { useEffect, useState } from 'react';
import { workflowsControllerListRuns, type RunSummaryDto } from '../api/client';
import { RUN_STATUS, formatWhen } from './summary';

// result of the last run of a workflow
export function LastRun({ workflowId }: { workflowId: string }) {
  const [run, setRun] = useState<RunSummaryDto | null>();

  useEffect(() => {
    workflowsControllerListRuns({ path: { id: workflowId }, query: { limit: 1 } }).then(({ data }) => {
      setRun(data ? (data[0] ?? null) : undefined);
    });
  }, [workflowId]);

  if (run === undefined) 
    return null;
  if (run === null) {
    return (
      <p className="wf-last">
        <span className="dot dot-none" aria-hidden="true" />
        Jamais lancé
      </p>
    );
  }

  const status = RUN_STATUS[run.status];
  return (
    <p className="wf-last">
      <span className={`dot dot-${status.tone}`} aria-hidden="true" />
      {status.label} · {formatWhen(run.startedAt)}
    </p>
  );
}