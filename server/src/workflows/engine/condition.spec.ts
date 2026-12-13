import {
  BranchNode,
  chooseBranch,
  evaluateCondition,
  isOperator,
  nodesOfBranch,
  OPERATORS,
} from './condition.js';

describe('evaluateCondition', () => {
  describe('eq / neq', () => {
    it.each([
      [500, 500, true],
      ['500', 500, true], // text compared with a number: converted
      [500, '500', true],
      ['abc', 500, false], // text that is not a number
      ['hello', 'hello', true],
      ['hello', 'world', false],
      [true, true, true],
    ])('%j eq %j → %s', (left, right, expected) => {
      expect(evaluateCondition({ left, operator: 'eq', right })).toBe(expected);
      expect(evaluateCondition({ left, operator: 'neq', right })).toBe(
        !expected,
      );
    });
  });

  describe('gt / gte / lt / lte', () => {
    it.each([
      ['gt', 742, 500, true],
      ['gt', 500, 500, false],
      ['gte', 500, 500, true],
      ['lt', 10, 500, true],
      ['lt', 500, 500, false],
      ['lte', 500, 500, true],
      ['gt', '742', 500, true], // numeric text is converted
      ['lt', ' 3.5 ', '4', true],
    ] as const)('%s(%j, %j) → %s', (operator, left, right, expected) => {
      expect(evaluateCondition({ left, operator, right })).toBe(expected);
    });

    it.each(['gt', 'gte', 'lt', 'lte'] as const)(
      '%s is false when a side is not a number',
      (operator) => {
        expect(evaluateCondition({ left: 'abc', operator, right: 500 })).toBe(
          false,
        );
        expect(evaluateCondition({ left: 500, operator, right: '' })).toBe(
          false,
        );
      },
    );
  });

  describe('contains / not_contains', () => {
    it('finds a substring', () => {
      const params = { left: 'Invoice #12', right: 'Invoice' };
      expect(evaluateCondition({ ...params, operator: 'contains' })).toBe(true);
      expect(evaluateCondition({ ...params, operator: 'not_contains' })).toBe(
        false,
      );
    });

    it('returns not_contains when absent', () => {
      const params = { left: 'Hello', right: 'Invoice' };
      expect(evaluateCondition({ ...params, operator: 'contains' })).toBe(
        false,
      );
      expect(evaluateCondition({ ...params, operator: 'not_contains' })).toBe(
        true,
      );
    });

    it('converts numbers to text', () => {
      expect(
        evaluateCondition({
          left: 'Order 742',
          operator: 'contains',
          right: 742,
        }),
      ).toBe(true);
      expect(
        evaluateCondition({ left: 12345, operator: 'contains', right: '234' }),
      ).toBe(true);
    });

    it('is false for both when a side is not text or number', () => {
      const params = { left: { a: 1 }, right: 'a' };
      expect(evaluateCondition({ ...params, operator: 'contains' })).toBe(
        false,
      );
      expect(evaluateCondition({ ...params, operator: 'not_contains' })).toBe(
        false,
      );
    });
  });

  describe('is_empty / is_not_empty', () => {
    it.each([
      [undefined, true],
      [null, true],
      ['', true],
      [[], true],
      ['text', false],
      [0, false],
      [false, false],
    ])('is_empty(%j) → %s', (left, expected) => {
      expect(evaluateCondition({ left, operator: 'is_empty' })).toBe(expected);
      expect(evaluateCondition({ left, operator: 'is_not_empty' })).toBe(
        !expected,
      );
    });
  });

  describe('missing value', () => {
    const others = OPERATORS.filter(
      (op) => op !== 'is_empty' && op !== 'is_not_empty',
    );

    it.each(others)('%s is false when left is missing', (operator) => {
      expect(evaluateCondition({ left: undefined, operator, right: 1 })).toBe(
        false,
      );
      expect(evaluateCondition({ left: null, operator, right: 1 })).toBe(false);
    });

    it.each(others)('%s is false when right is missing', (operator) => {
      expect(evaluateCondition({ left: 1, operator, right: undefined })).toBe(
        false,
      );
    });
  });

  it('throws on an unknown operator', () => {
    expect(() =>
      // @ts-expect-error: simulates an operator that escaped validation
      evaluateCondition({ left: 1, operator: 'eval', right: 1 }),
    ).toThrow('Unknown condition operator: eval');
  });
});

describe('isOperator', () => {
  it('accepts every listed operator', () => {
    for (const op of OPERATORS) expect(isOperator(op)).toBe(true);
  });

  it.each(['>', 'eval', '', 42, null])('rejects %j', (value) => {
    expect(isOperator(value)).toBe(false);
  });
});

describe('branches', () => {
  interface TestNode extends BranchNode {
    key: string;
  }

  // trigger → node_1 → condition → THEN: node_2, node_3 / ELSE: node_4
  // Shuffled on purpose: order must come from `position`.
  const nodes: TestNode[] = [
    { key: 'node_3', branch: 'THEN', position: 1 },
    { key: 'trigger', branch: 'MAIN', position: 0 },
    { key: 'node_4', branch: 'ELSE', position: 0 },
    { key: 'condition', branch: 'MAIN', position: 2 },
    { key: 'node_2', branch: 'THEN', position: 0 },
    { key: 'node_1', branch: 'MAIN', position: 1 },
  ];

  const run = (left: unknown) => {
    const result = evaluateCondition({ left, operator: 'gt', right: 500 });
    return nodesOfBranch(nodes, chooseBranch(result)).map((n) => n.key);
  };

  it('true condition → only THEN nodes, in order', () => {
    expect(run(742)).toEqual(['node_2', 'node_3']);
  });

  it('false condition → only ELSE nodes', () => {
    expect(run(100)).toEqual(['node_4']);
  });

  it('missing value → ELSE branch', () => {
    expect(run(undefined)).toEqual(['node_4']);
  });

  it('empty branch → no node', () => {
    const withoutElse = nodes.filter((n) => n.branch !== 'ELSE');
    expect(nodesOfBranch(withoutElse, 'ELSE')).toEqual([]);
  });

  it('MAIN nodes are ordered by position', () => {
    expect(nodesOfBranch(nodes, 'MAIN').map((n) => n.key)).toEqual([
      'trigger',
      'node_1',
      'condition',
    ]);
  });

  it('does not modify the input list', () => {
    const copy = [...nodes];
    nodesOfBranch(nodes, 'THEN');
    expect(nodes).toEqual(copy);
  });
});
