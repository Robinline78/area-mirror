import { extractPaths, resolvePath, type RunContext } from './keypath.js';

export function shapeOf(value: unknown): string {
  if (value === undefined) return 'absent';
  if (value === null) return 'null';
  if (typeof value === 'string') return `string(${value.length})`;
  if (Array.isArray(value)) return `list(${value.length})`;
  return typeof value;
}

export interface RecordedInput {
  params: unknown;
  values: Record<string, string>;
}

export function recordedInput(
  params: unknown,
  context: RunContext,
): RecordedInput {
  const values: Record<string, string> = {};
  for (const path of extractPaths(params)) {
    values[path] = shapeOf(resolvePath(context, path));
  }
  return { params, values };
}

export function recordedOutput(
  output: unknown,
  kept: readonly string[],
): unknown {
  if (typeof output !== 'object' || output === null || Array.isArray(output)) {
    return shapeOf(output);
  }
  return Object.fromEntries(
    Object.entries(output).map(([key, value]) => [
      key,
      kept.includes(key) ? value : shapeOf(value),
    ]),
  );
}
