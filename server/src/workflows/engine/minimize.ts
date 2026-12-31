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
  sensitiveParams: readonly string[] = [],
): RecordedInput {
  const values: Record<string, string> = {};
  for (const path of extractPaths(params)) {
    values[path] = shapeOf(resolvePath(context, path));
  }
  return { params: redactParams(params, sensitiveParams), values };
}

export function redactParams(params: unknown, sensitiveParams: readonly string[]): unknown {
  if (
    typeof params !== 'object' ||
    params === null ||
    Array.isArray(params) ||
    sensitiveParams.length === 0
  ) {
    return params;
  }
  const redacted = { ...params } as Record<string, unknown>;
  for (const name of sensitiveParams) {
    if (name in redacted) redacted[name] = '[redacted]';
  }
  return redacted;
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
