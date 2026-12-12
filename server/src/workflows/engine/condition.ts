export const OPERATORS = [
  'eq',
  'neq',
  'gt',
  'gte',
  'lt',
  'lte',
  'contains',
  'not_contains',
  'is_empty',
  'is_not_empty',
] as const;

export type Operator = (typeof OPERATORS)[number];

export type Branch = 'MAIN' | 'THEN' | 'ELSE';

export interface ConditionParams {
  left: unknown;
  operator: Operator;
  right?: unknown; // unused by is_empty / is_not_empty
}

export function isOperator(value: unknown): value is Operator {
  return (
    typeof value === 'string' &&
    (OPERATORS as readonly string[]).includes(value)
  );
}

function isMissing(value: unknown): value is null | undefined {
  return value === null || value === undefined;
}

function isEmpty(value: unknown): boolean {
  return (
    isMissing(value) ||
    value === '' ||
    (Array.isArray(value) && value.length === 0)
  );
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function equals(left: unknown, right: unknown): boolean {
  if (typeof left === 'number' || typeof right === 'number') {
    const l = toNumber(left);
    const r = toNumber(right);
    return l !== null && r !== null && l === r;
  }
  return left === right;
}

function compare(
  left: unknown,
  right: unknown,
  test: (l: number, r: number) => boolean,
): boolean {
  const l = toNumber(left);
  const r = toNumber(right);
  return l !== null && r !== null && test(l, r);
}

function toText(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return null;
}

function contains(left: unknown, right: unknown, expected: boolean): boolean {
  const l = toText(left);
  const r = toText(right);
  if (l === null || r === null) return false;
  return l.toLowerCase().includes(r.toLowerCase()) === expected;
}

export function evaluateCondition({
  left,
  operator,
  right,
}: ConditionParams): boolean {
  if (operator === 'is_empty') return isEmpty(left);
  if (operator === 'is_not_empty') return !isEmpty(left);

  if (isMissing(left) || isMissing(right)) return false;

  switch (operator) {
    case 'eq':
      return equals(left, right);
    case 'neq':
      return !equals(left, right);
    case 'gt':
      return compare(left, right, (l, r) => l > r);
    case 'gte':
      return compare(left, right, (l, r) => l >= r);
    case 'lt':
      return compare(left, right, (l, r) => l < r);
    case 'lte':
      return compare(left, right, (l, r) => l <= r);
    case 'contains':
      return contains(left, right, true);
    case 'not_contains':
      return contains(left, right, false);
    default: {
      const unknown: never = operator;
      throw new Error(`Unknown condition operator: ${String(unknown)}`);
    }
  }
}

export function chooseBranch(result: boolean): 'THEN' | 'ELSE' {
  return result ? 'THEN' : 'ELSE';
}

export interface BranchNode {
  branch: Branch;
  position: number;
}

export function nodesOfBranch<T extends BranchNode>(
  nodes: readonly T[],
  branch: Branch,
): T[] {
  return nodes
    .filter((node) => node.branch === branch)
    .sort((a, b) => a.position - b.position);
}
