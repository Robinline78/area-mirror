import type { AboutParameterDto, WorkflowNodeDto } from '../api/client';

// operators accepted by the server for the condition
export const OPERATORS: Record<string, string> = {
  eq: 'est égal à',
  neq: 'est différent de',
  gt: 'est supérieur à',
  gte: 'est supérieur ou égal à',
  lt: 'est inférieur à',
  lte: 'est inférieur ou égal à',
  contains: 'contient',
  not_contains: 'ne contient pas',
  is_empty: 'est vide',
  is_not_empty: "n'est pas vide",
};

// operators check only one value
export function needsRight(operator: string): boolean {
  return operator !== 'is_empty' && operator !== 'is_not_empty';
}

// node from forms type and values typed in
export type Step = { type: string; values: Record<string, string> };

// node from types and value typed in
export type Condition = { left: string; operator: string; right: string };

export type BuilderForm = {
  trigger: Step;
  mainSteps: Step[]; // always run before condtion
  condition: Condition | null; // null = no condition then else ignored
  thenSteps: Step[];
  elseSteps: Step[];
};

// empty placeholders removed, numbers converted ; an {{ path }} remains text, the server replaces it at execution
export function toParams(values: Record<string, string>, parameters: AboutParameterDto[]) {
  const params: Record<string, unknown> = {};
  for (const parameter of parameters) {
    const value = values[parameter.name]?.trim();
    if (!value) continue;
    params[parameter.name] = parameter.type === 'number' && !value.includes('{{') ? Number(value) : value;
  }
  return params;
}

// triger > condition -> reactions of then if true and of else if false, format of POST /workflow
export function buildNodes(form: BuilderForm, parametersOf: (type: string) => AboutParameterDto[]): WorkflowNodeDto[] {
  const reactions = (steps: Step[], branch: WorkflowNodeDto['branch'], first = 0) =>
    steps.map((step, index) => ({
      key: `${branch.toLowerCase()}_${index + 1}`,
      kind: 'REACTION' as const,
      type: step.type,
      branch,
      position: first + index,
      params: toParams(step.values, parametersOf(step.type)),
    }));

  const nodes: WorkflowNodeDto[] = [
    {
      key: 'trigger',
      kind: 'TRIGGER',
      type: form.trigger.type,
      branch: 'MAIN',
      position: 0,
      params: toParams(form.trigger.values, parametersOf(form.trigger.type)),
    },
    ...reactions(form.mainSteps, 'MAIN', 1),
  ];
  if (!form.condition)
    return nodes;
  const { left, operator, right } = form.condition;
  return [
    ...nodes,
    {
      key: 'condition',
      kind: 'CONDITION',
      type: 'condition',
      branch: 'MAIN',
      position: nodes.length,
      params: needsRight(operator) ? { left, operator, right } : { left, operator },
    },
    ...reactions(form.thenSteps, 'THEN'),
    ...reactions(form.elseSteps, 'ELSE'),
  ];
}