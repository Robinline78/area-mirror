import { describe, expect, it } from 'vitest';
import type { WorkflowNodeDto } from '../api/client';
import { RUN_STATUS, workflowServices } from './summary';

function node(key: string, kind: WorkflowNodeDto['kind'], type: string, branch: WorkflowNodeDto['branch'], position: number) {
  return { key, kind, type, branch, position, params: {} };
}

describe('workflowServices', () => {
  it('list trigger step first', () => {
    const nodes = [
      node('else', 'REACTION', 'echo.repeat_message', 'ELSE', 0),
      node('then', 'REACTION', 'discord.send_webhook_message', 'THEN', 0),
      node('check', 'CONDITION', 'condition', 'MAIN', 1),
      node('text', 'REACTION', 'echo.repeat_message', 'MAIN', 0),
      node('trigger', 'TRIGGER', 'timer.every_interval', 'MAIN', 0),
    ];
    expect(workflowServices(nodes)).toEqual(['Timer', 'Echo', 'Condition', 'Discord']);
  });

  it('Unknown services', () => {
    expect(workflowServices([node('trigger', 'TRIGGER', 'github.issue_opened', 'MAIN', 0)])).toEqual(['Github']);
  });
});

describe('RUN_STATUS', () => {
  it('label fr status', () => {
    expect(RUN_STATUS.SUCCEEDED.label).toBe('Réussi');
    expect(RUN_STATUS.SUSPENDED.tone).toBe('waiting');
  });
});