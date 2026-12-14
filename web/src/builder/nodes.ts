import type { AboutParameterDto, WorkflowNodeDto } from '../api/client';

// operators accepted by the server for the condition
export const OPERATORS = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains', 'not_contains', 'is_empty', 'is_not_empty'];

// node from forms type and values typed in
export type Step = { type: string; values: Record<string, string> };

export type BuilderForm = {
  trigger: Step;
  condition: { left: string; operator: string; right: string };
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
  const { left, operator, right } = form.condition;
  const condition: Record<string, unknown> = { left, operator };
  if (operator !== 'is_empty' && operator !== 'is_not_empty') 
    condition.right = right;

  const reactions = (steps: Step[], branch: 'THEN' | 'ELSE') =>
    steps.map((step, position) => ({
      key: `${branch.toLowerCase()}_${position + 1}`,
      kind: 'REACTION' as const,
      type: step.type,
      branch,
      position,
      params: toParams(step.values, parametersOf(step.type)),
    }));

  return [
    {
      key: 'trigger',
      kind: 'TRIGGER',
      type: form.trigger.type,
      branch: 'MAIN',
      position: 0,
      params: toParams(form.trigger.values, parametersOf(form.trigger.type)),
    },
    { key: 'condition', kind: 'CONDITION', type: 'condition', branch: 'MAIN', position: 1, params: condition },
    ...reactions(form.thenSteps, 'THEN'),
    ...reactions(form.elseSteps, 'ELSE'),
  ];
}