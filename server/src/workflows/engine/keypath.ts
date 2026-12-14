export type RunContext = Readonly<Record<string, unknown>>;

const TEMPLATE = /\{\{\s*([^{}]*?)\s*\}\}/g;
const WHOLE_TEMPLATE = /^\{\{\s*([^{}]*?)\s*\}\}$/;

export function resolvePath(context: RunContext, path: string): unknown {
  const segments = path.split('.');
  if (segments.some((segment) => segment === '')) return undefined;

  let current: unknown = context;
  for (const segment of segments) {
    if (typeof current !== 'object' || current === null) return undefined;
    if (!Object.hasOwn(current, segment)) return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

export function extractPaths(value: unknown): string[] {
  if (typeof value === 'string') {
    return [...value.matchAll(TEMPLATE)].map((match) => match[1]);
  }
  if (Array.isArray(value)) return value.flatMap(extractPaths);
  if (typeof value === 'object' && value !== null) {
    return Object.values(value).flatMap(extractPaths);
  }
  return [];
}

function toText(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') return JSON.stringify(value);
  if (
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  ) {
    return String(value);
  }
  return '';
}

function substituteString(template: string, context: RunContext): unknown {
  const whole = WHOLE_TEMPLATE.exec(template);
  if (whole) return resolvePath(context, whole[1]);

  return template.replace(TEMPLATE, (_match, path: string) =>
    toText(resolvePath(context, path)),
  );
}

export function substitute(value: unknown, context: RunContext): unknown {
  if (typeof value === 'string') return substituteString(value, context);
  if (Array.isArray(value)) {
    return value.map((item) => substitute(item, context));
  }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        substitute(item, context),
      ]),
    );
  }
  return value;
}
