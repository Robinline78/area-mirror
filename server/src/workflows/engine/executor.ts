import {
  chooseBranch,
  evaluateCondition,
  isOperator,
  nodesOfBranch,
  type Branch,
} from './condition.js';
import { substitute } from './keypath.js';
import { recordedInput, recordedOutput } from './minimize.js';
import { DEFAULT_TIMEOUT_MS, errorMessage, withTimeout } from './timeout.js';
import type { WorkflowNodeInput } from './saveValidation.js';

export type RunReaction = (
  type: string,
  params: unknown,
  signal: AbortSignal,
) => Promise<Record<string, unknown>>;

export interface StepStart {
  nodeKey: string;
  nodeType: string;
  input?: unknown;
}

export interface StepEnd {
  status: 'SUCCEEDED' | 'FAILED';
  output?: unknown;
  error?: string;
}

// Écrit l'historique : un step est créé avant le nœud, puis complété après. SYS-OBS
export interface StepRecorder {
  start(step: StepStart): Promise<void>;
  finish(nodeKey: string, end: StepEnd): Promise<void>;
}

export interface ExecutorDeps {
  runReaction: RunReaction;
  recorder: StepRecorder;
  timeoutMs?: number;
  /** Sorties gardées telles quelles dans l'historique ; les autres sont réduites à leur forme. */
  recordedOutputsOf?: (type: string) => readonly string[];
  /** Paramètres secrets à masquer dans l'historique d'exécution. */
  sensitiveParametersOf?: (type: string) => readonly string[];
}

// Une condition ne publie que son résultat : rien de personnel.
const CONDITION_OUTPUTS = ['result', 'branch'];

export interface RunResult {
  status: 'SUCCEEDED' | 'FAILED';
  error?: string;
  branch?: 'THEN' | 'ELSE';
}

export { DEFAULT_TIMEOUT_MS };

export async function executeWorkflow(
  nodes: readonly WorkflowNodeInput[],
  payload: Record<string, unknown>,
  deps: ExecutorDeps,
): Promise<RunResult> {
  const context: Record<string, unknown> = {};
  let branch: 'THEN' | 'ELSE' | undefined;

  const runBranch = async (name: Branch): Promise<string | undefined> => {
    for (const node of nodesOfBranch(nodes, name)) {
      let output: unknown;
      try {
        output = await runNode(node);
      } catch (error) {
        const message = errorMessage(error);
        await deps.recorder.finish(node.key, {
          status: 'FAILED',
          error: message,
        });
        return `${node.key}: ${message}`;
      }

      context[node.key] = output;
      if (node.kind === 'CONDITION') {
        branch = (output as { branch: 'THEN' | 'ELSE' }).branch;
      }
      await deps.recorder.finish(node.key, {
        status: 'SUCCEEDED',
        output: recordedOutput(output, keptOutputs(node)),
      });
    }
    return undefined;
  };

  const runNode = async (node: WorkflowNodeInput): Promise<unknown> => {
    if (node.kind === 'TRIGGER') {
      await deps.recorder.start({ nodeKey: node.key, nodeType: node.type });
      return payload;
    }

    // Le contexte complet reste en mémoire ; l'historique ne reçoit que des formes.
    const input = substitute(node.params, context);
    await deps.recorder.start({
      nodeKey: node.key,
      nodeType: node.type,
      input: recordedInput(
        node.params,
        context,
        node.kind === 'CONDITION'
          ? []
          : (deps.sensitiveParametersOf?.(node.type) ?? []),
      ),
    });

    if (node.kind === 'CONDITION') {
      const result = evaluateCondition(toConditionParams(input));
      return { result, branch: chooseBranch(result) };
    }

    return withTimeout(
      (signal) => deps.runReaction(node.type, input, signal),
      deps.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    );
  };

  const keptOutputs = (node: WorkflowNodeInput): readonly string[] =>
    node.kind === 'CONDITION'
      ? CONDITION_OUTPUTS
      : (deps.recordedOutputsOf?.(node.type) ?? []);

  const mainError = await runBranch('MAIN');
  if (mainError) return { status: 'FAILED', error: mainError };
  if (!branch) return { status: 'SUCCEEDED' };

  const branchError = await runBranch(branch);
  if (branchError) return { status: 'FAILED', error: branchError, branch };
  return { status: 'SUCCEEDED', branch };
}

function toConditionParams(input: unknown) {
  const params = (typeof input === 'object' && input !== null ? input : {}) as {
    left?: unknown;
    operator?: unknown;
    right?: unknown;
  };
  if (!isOperator(params.operator)) {
    throw new Error(`Invalid condition operator: ${String(params.operator)}`);
  }
  return { left: params.left, operator: params.operator, right: params.right };
}
