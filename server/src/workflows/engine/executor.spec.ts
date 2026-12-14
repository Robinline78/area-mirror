import { vi } from 'vitest';
import {
  executeWorkflow,
  type RunReaction,
  type StepEnd,
  type StepRecorder,
  type StepStart,
} from './executor.js';
import type { WorkflowNodeInput } from './saveValidation.js';

function node(
  key: string,
  kind: WorkflowNodeInput['kind'],
  branch: WorkflowNodeInput['branch'],
  position: number,
  params: unknown = {},
  type = kind === 'TRIGGER'
    ? 'gmail.new_mail'
    : kind === 'CONDITION'
      ? 'condition'
      : 'discord.send',
): WorkflowNodeInput {
  return { key, kind, type, branch, position, params };
}

// trigger → node_2 → condition (amount > 500) ─ THEN → node_4 → node_5
//                                             └ ELSE → node_6
const workflow: WorkflowNodeInput[] = [
  node('node_6', 'REACTION', 'ELSE', 0, { message: 'Petit montant' }),
  node('node_5', 'REACTION', 'THEN', 1, { message: 'Ticket {{ node_4.url }}' }),
  node('trigger', 'TRIGGER', 'MAIN', 0),
  node('node_3', 'CONDITION', 'MAIN', 2, {
    left: '{{ trigger.amount }}',
    operator: 'gt',
    right: 500,
  }),
  node(
    'node_4',
    'REACTION',
    'THEN',
    0,
    { title: '{{ trigger.subject }}', ref: '{{ node_2.messageId }}' },
    'github.create_issue',
  ),
  node('node_2', 'REACTION', 'MAIN', 1, {
    message: 'Mail : {{ trigger.subject }}',
  }),
];

function fakeRecorder() {
  const events: string[] = [];
  const starts: StepStart[] = [];
  const ends: Record<string, StepEnd> = {};
  const recorder: StepRecorder = {
    start: async (step) => {
      events.push(`start ${step.nodeKey}`);
      starts.push(step);
    },
    finish: async (nodeKey, end) => {
      events.push(`${end.status} ${nodeKey}`);
      ends[nodeKey] = end;
    },
  };
  return { recorder, events, starts, ends };
}

function fakeReactions(fail?: string) {
  const calls: { type: string; params: unknown }[] = [];
  const runReaction: RunReaction = async (type, params) => {
    calls.push({ type, params });
    if (type === fail) throw new Error(`${type} is down`);
    if (type === 'github.create_issue')
      return { url: 'https://example.com/issue/1' };
    return { messageId: `msg_${calls.length}` };
  };
  return { runReaction, calls };
}

async function run(
  payload: Record<string, unknown>,
  nodes = workflow,
  options: {
    fail?: string;
    runReaction?: RunReaction;
    timeoutMs?: number;
    recordedOutputsOf?: (type: string) => readonly string[];
  } = {},
) {
  const rec = fakeRecorder();
  const reactions = fakeReactions(options.fail);
  const result = await executeWorkflow(nodes, payload, {
    runReaction: options.runReaction ?? reactions.runReaction,
    recorder: rec.recorder,
    timeoutMs: options.timeoutMs,
    recordedOutputsOf: options.recordedOutputsOf,
  });
  return { result, ...rec, calls: reactions.calls };
}

const bigInvoice = { subject: 'Facture', amount: 742 };
const smallInvoice = { subject: 'Facture', amount: 12 };

describe('branch choice', () => {
  it('runs MAIN then THEN when the condition is true', async () => {
    const { result, events } = await run(bigInvoice);

    expect(result).toEqual({ status: 'SUCCEEDED', branch: 'THEN' });
    expect(events).toEqual([
      'start trigger',
      'SUCCEEDED trigger',
      'start node_2',
      'SUCCEEDED node_2',
      'start node_3',
      'SUCCEEDED node_3',
      'start node_4',
      'SUCCEEDED node_4',
      'start node_5',
      'SUCCEEDED node_5',
    ]);
  });

  it('runs ELSE and never THEN when the condition is false', async () => {
    const { result, calls } = await run(smallInvoice);

    expect(result).toEqual({ status: 'SUCCEEDED', branch: 'ELSE' });
    expect(calls).toEqual([
      { type: 'discord.send', params: { message: 'Mail : Facture' } },
      { type: 'discord.send', params: { message: 'Petit montant' } },
    ]);
  });

  it('goes to ELSE when the compared value is missing', async () => {
    const { result } = await run({ subject: 'Sans montant' });
    expect(result.branch).toBe('ELSE');
  });

  it('succeeds when the chosen branch is empty', async () => {
    const withoutElse = workflow.filter((n) => n.branch !== 'ELSE');
    const { result, calls } = await run(smallInvoice, withoutElse);

    expect(result).toEqual({ status: 'SUCCEEDED', branch: 'ELSE' });
    expect(calls).toHaveLength(1);
  });

  it('runs a workflow without condition', async () => {
    const { result, calls } = await run(bigInvoice, [
      node('trigger', 'TRIGGER', 'MAIN', 0),
      node('node_2', 'REACTION', 'MAIN', 1, {
        message: '{{ trigger.subject }}',
      }),
    ]);

    expect(result).toEqual({ status: 'SUCCEEDED' });
    expect(calls).toEqual([
      { type: 'discord.send', params: { message: 'Facture' } },
    ]);
  });
});

describe('data between nodes', () => {
  it('passes trigger and reaction outputs to later nodes', async () => {
    const { calls } = await run(bigInvoice);

    expect(calls).toEqual([
      { type: 'discord.send', params: { message: 'Mail : Facture' } },
      {
        type: 'github.create_issue',
        params: { title: 'Facture', ref: 'msg_1' },
      },
      {
        type: 'discord.send',
        params: { message: 'Ticket https://example.com/issue/1' },
      },
    ]);
  });

  it('records the parameters before substitution and the shape of injected values', async () => {
    const { starts } = await run(bigInvoice);

    expect(starts.find((s) => s.nodeKey === 'trigger')).toEqual({
      nodeKey: 'trigger',
      nodeType: 'gmail.new_mail',
    });
    expect(starts.find((s) => s.nodeKey === 'node_3')?.input).toEqual({
      params: { left: '{{ trigger.amount }}', operator: 'gt', right: 500 },
      values: { 'trigger.amount': 'number' },
    });
    expect(starts.find((s) => s.nodeKey === 'node_4')?.input).toEqual({
      params: { title: '{{ trigger.subject }}', ref: '{{ node_2.messageId }}' },
      values: {
        'trigger.subject': 'string(7)',
        'node_2.messageId': 'string(5)',
      },
    });
  });

  it('records a missing value as absent, which explains an ELSE', async () => {
    const { starts } = await run({ subject: 'Sans montant' });
    expect(starts.find((s) => s.nodeKey === 'node_3')?.input).toMatchObject({
      values: { 'trigger.amount': 'absent' },
    });
  });

  it('reduces outputs to their shape, except the condition result', async () => {
    const { ends } = await run(bigInvoice);

    expect(ends.trigger).toEqual({
      status: 'SUCCEEDED',
      output: { subject: 'string(7)', amount: 'number' },
    });
    expect(ends.node_3).toEqual({
      status: 'SUCCEEDED',
      output: { result: true, branch: 'THEN' },
    });
    expect(ends.node_4).toEqual({
      status: 'SUCCEEDED',
      output: { url: 'string(27)' },
    });
  });

  it('keeps as-is the outputs the catalog declares as recorded', async () => {
    const { ends } = await run(bigInvoice, workflow, {
      recordedOutputsOf: (type) =>
        type === 'github.create_issue' ? ['url'] : [],
    });

    expect(ends.node_4.output).toEqual({ url: 'https://example.com/issue/1' });
    expect(ends.node_2.output).toEqual({ messageId: 'string(5)' });
  });

  it('never writes a value of the event to the history', async () => {
    const secret = { subject: 'Salaire confidentiel de Alice', amount: 742 };
    const { starts, ends, calls } = await run(secret);

    // Les réactions reçoivent bien la vraie valeur...
    expect(JSON.stringify(calls)).toContain('Salaire confidentiel');
    // ...mais elle n'apparaît nulle part dans ce qui est enregistré.
    expect(JSON.stringify({ starts, ends })).not.toContain('Salaire');
  });
});

describe('failures', () => {
  it('stops at the first failed reaction', async () => {
    const { result, events, calls } = await run(bigInvoice, workflow, {
      fail: 'github.create_issue',
    });

    expect(result).toEqual({
      status: 'FAILED',
      error: 'node_4: github.create_issue is down',
      branch: 'THEN',
    });
    expect(events.at(-1)).toBe('FAILED node_4');
    expect(events).not.toContain('start node_5');
    expect(calls).toHaveLength(2);
  });

  it('stops in MAIN before the condition', async () => {
    const { result, events } = await run(bigInvoice, workflow, {
      fail: 'discord.send',
    });

    expect(result).toEqual({
      status: 'FAILED',
      error: 'node_2: discord.send is down',
    });
    expect(events).not.toContain('start node_3');
  });

  it('fails on an invalid condition operator', async () => {
    const nodes = workflow.map((n) =>
      n.key === 'node_3'
        ? { ...n, params: { left: 1, operator: 'like', right: 2 } }
        : n,
    );
    const { result } = await run(bigInvoice, nodes);

    expect(result).toEqual({
      status: 'FAILED',
      error: 'node_3: Invalid condition operator: like',
    });
  });

  it('stores only the error message, never the error object', async () => {
    const runReaction: RunReaction = async () => {
      const error = new Error('Request failed with status 401');
      Object.assign(error, {
        config: { headers: { Authorization: 'Bearer secret' } },
      });
      throw error;
    };
    const { ends } = await run(bigInvoice, workflow, { runReaction });

    expect(ends.node_2).toEqual({
      status: 'FAILED',
      error: 'Request failed with status 401',
    });
    expect(JSON.stringify(ends)).not.toContain('secret');
  });

  it('handles a thrown value that is not an Error', async () => {
    const runReaction: RunReaction = async () => {
      throw 'boom';
    };
    const { ends } = await run(bigInvoice, workflow, { runReaction });
    expect(ends.node_2).toEqual({ status: 'FAILED', error: 'Unknown error' });
  });

  it('times out a slow reaction and aborts its signal', async () => {
    let signal: AbortSignal | undefined;
    const runReaction: RunReaction = (_type, _params, s) => {
      signal = s;
      return new Promise(() => {});
    };
    const { result } = await run(bigInvoice, workflow, {
      runReaction,
      timeoutMs: 10,
    });

    expect(result).toEqual({
      status: 'FAILED',
      error: 'node_2: Timed out after 10 ms',
    });
    expect(signal?.aborted).toBe(true);
  });

  it('clears the timer when the reaction answers in time', async () => {
    vi.useFakeTimers();
    try {
      await run(bigInvoice);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

it('does not mutate the workflow nodes', async () => {
  const copy = structuredClone(workflow);
  await run(bigInvoice);
  expect(workflow).toEqual(copy);
});
