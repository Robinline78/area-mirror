import type { AboutParameterDto } from '../api/client';

// node from forms type and values typed in
export type Step = { type: string; values: Record<string, string> };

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