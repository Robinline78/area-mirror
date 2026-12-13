import {
  validateWorkflow,
  type OutputsOf,
  type ValidationRule,
  type WorkflowNodeInput,
} from './saveValidation.js';

const catalogue = new Map<string, readonly string[]>([
  ['gmail.new_mail', ['subject', 'sender', 'amount']],
  ['discord.send', ['messageId']],
  ['github.create_issue', ['url']],
]);
const outputsOf: OutputsOf = (type) => catalogue.get(type);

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

// trigger → node_2 → condition ─ THEN → node_4 → node_5
//                              └ ELSE → node_6
const valid: WorkflowNodeInput[] = [
  node('trigger', 'TRIGGER', 'MAIN', 0),
  node('node_2', 'REACTION', 'MAIN', 1, {
    message: 'Mail : {{ trigger.subject }}',
  }),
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
    { title: '{{ trigger.subject }} ({{ node_2.messageId }})' },
    'github.create_issue',
  ),
  node('node_5', 'REACTION', 'THEN', 1, { message: '{{ node_4.url }}' }),
  node('node_6', 'REACTION', 'ELSE', 0, {
    message: 'De {{ trigger.sender.name }}',
  }),
];

function edit(
  key: string,
  patch: Partial<WorkflowNodeInput>,
): WorkflowNodeInput[] {
  return valid.map((n) => (n.key === key ? { ...n, ...patch } : n));
}

function rules(nodes: readonly WorkflowNodeInput[]): ValidationRule[] {
  return validateWorkflow(nodes, outputsOf).map((error) => error.rule);
}

describe('valid workflows', () => {
  it('accepts a full workflow with a condition', () => {
    expect(validateWorkflow(valid, outputsOf)).toEqual([]);
  });

  it('accepts a workflow without condition', () => {
    expect(
      rules([
        node('trigger', 'TRIGGER', 'MAIN', 0),
        node('node_2', 'REACTION', 'MAIN', 1, {
          message: '{{ trigger.subject }}',
        }),
      ]),
    ).toEqual([]);
  });

  it('accepts an empty THEN or an empty ELSE', () => {
    expect(rules(valid.filter((n) => n.branch !== 'ELSE'))).toEqual([]);
    expect(rules(valid.filter((n) => n.branch !== 'THEN'))).toEqual([]);
  });

  it('does not mutate the input', () => {
    const copy = structuredClone(valid);
    validateWorkflow(valid, outputsOf);
    expect(valid).toEqual(copy);
  });
});

describe('structure', () => {
  it('single_trigger: no trigger', () => {
    expect(rules(edit('trigger', { kind: 'REACTION' }))).toEqual([
      'single_trigger',
    ]);
  });

  it('single_trigger: two triggers', () => {
    expect(rules(edit('node_2', { kind: 'TRIGGER', params: {} }))).toContain(
      'single_trigger',
    );
  });

  it('trigger_first: trigger is not at MAIN position 0', () => {
    const errors = validateWorkflow(
      [
        node('node_2', 'REACTION', 'MAIN', 0),
        node('trigger', 'TRIGGER', 'MAIN', 1),
      ],
      outputsOf,
    );
    expect(errors).toEqual([
      expect.objectContaining({ rule: 'trigger_first', nodeKey: 'trigger' }),
    ]);
  });

  it('single_condition: two conditions', () => {
    expect(
      rules(edit('node_2', { kind: 'CONDITION', type: 'condition' })),
    ).toContain('single_condition');
  });

  it('condition_in_main: nested condition in THEN', () => {
    expect(
      rules([
        node('trigger', 'TRIGGER', 'MAIN', 0),
        node('node_2', 'REACTION', 'MAIN', 1),
        node('node_3', 'CONDITION', 'THEN', 0),
        node('node_4', 'REACTION', 'THEN', 1),
      ]),
    ).toEqual(['condition_in_main']);
  });

  it('condition_last: a node after the condition in MAIN (branches would merge)', () => {
    const errors = validateWorkflow(
      [...valid, node('node_7', 'REACTION', 'MAIN', 3)],
      outputsOf,
    );
    expect(errors).toEqual([
      expect.objectContaining({ rule: 'condition_last', nodeKey: 'node_3' }),
    ]);
  });

  it('branch_without_condition: THEN without a condition', () => {
    expect(
      rules([
        node('trigger', 'TRIGGER', 'MAIN', 0),
        node('node_2', 'REACTION', 'MAIN', 1),
        node('node_3', 'REACTION', 'THEN', 0),
      ]),
    ).toEqual(['branch_without_condition']);
  });

  it('empty_main: only a trigger', () => {
    expect(rules([node('trigger', 'TRIGGER', 'MAIN', 0)])).toEqual([
      'empty_main',
    ]);
  });

  it('empty_condition_branches: THEN and ELSE both empty', () => {
    expect(rules(valid.filter((n) => n.branch === 'MAIN'))).toEqual([
      'empty_condition_branches',
    ]);
  });

  it('positions: gap in a branch', () => {
    expect(rules(edit('node_5', { position: 2 }))).toEqual(['positions']);
  });

  it('positions: two nodes at the same place', () => {
    expect(rules(edit('node_5', { position: 0 }))).toContain('positions');
  });

  it('duplicate_key: two nodes with the same key', () => {
    expect(rules(edit('node_6', { key: 'node_5' }))).toEqual(['duplicate_key']);
  });

  it('unknown_type: type missing from the catalogue', () => {
    expect(rules(edit('node_6', { type: 'slack.unknown' }))).toEqual([
      'unknown_type',
    ]);
  });
});

describe('unsafe catalogue', () => {
  // Catalogue écrit comme un objet JS normal : catalogue['toString'] rend une fonction héritée.
  const plainCatalogue: Record<string, readonly string[]> =
    Object.fromEntries(catalogue);
  const unsafeOutputsOf = (type: string) => plainCatalogue[type];

  it.each(['toString', 'constructor', '__proto__'])(
    'unknown_type: %s',
    (type) => {
      const errors = validateWorkflow(
        edit('node_6', { type }),
        unsafeOutputsOf,
      );
      expect(errors.map((error) => error.rule)).toEqual(['unknown_type']);
    },
  );

  it('still accepts the valid workflow', () => {
    expect(validateWorkflow(valid, unsafeOutputsOf)).toEqual([]);
  });
});

describe('references', () => {
  it.each(['{{ trigger }}', '{{ trigger..subject }}', '{{ 1 + 1 }}'])(
    'invalid_reference: %s',
    (message) => {
      expect(rules(edit('node_2', { params: { message } }))).toEqual([
        'invalid_reference',
      ]);
    },
  );

  it('unknown_reference: node that does not exist', () => {
    expect(
      rules(edit('node_2', { params: { message: '{{ node_9.url }}' } })),
    ).toEqual(['unknown_reference']);
  });

  it.each([
    ['node_2', '{{ node_4.url }}', 'MAIN refers to THEN'],
    ['node_4', '{{ node_5.messageId }}', 'later node in the same branch'],
    ['node_4', '{{ node_4.url }}', 'itself'],
    ['node_6', '{{ node_4.url }}', 'ELSE refers to THEN'],
    ['node_4', '{{ node_6.messageId }}', 'THEN refers to ELSE'],
  ])('reference_not_before: %s → %s (%s)', (key, message) => {
    expect(rules(edit(key, { params: { message } }))).toEqual([
      'reference_not_before',
    ]);
  });

  it.each([
    '{{ trigger.missing }}',
    '{{ trigger.__proto__ }}',
    '{{ trigger.constructor }}',
  ])('unknown_output: %s', (message) => {
    expect(rules(edit('node_2', { params: { message } }))).toEqual([
      'unknown_output',
    ]);
  });

  it('unknown_output: a condition publishes nothing', () => {
    expect(
      rules(edit('node_4', { params: { title: '{{ node_3.result }}' } })),
    ).toEqual(['unknown_output']);
  });

  it('checks paths in nested params', () => {
    expect(
      rules(
        edit('node_2', {
          params: { embed: { fields: ['ok', '{{ node_9.x }}'] } },
        }),
      ),
    ).toEqual(['unknown_reference']);
  });

  it('reports the node holding the bad reference', () => {
    const errors = validateWorkflow(
      edit('node_6', { params: { message: '{{ node_9.x }}' } }),
      outputsOf,
    );
    expect(errors).toEqual([
      expect.objectContaining({ rule: 'unknown_reference', nodeKey: 'node_6' }),
    ]);
  });
});

it('returns every error at once', () => {
  const nodes = [
    node('trigger', 'TRIGGER', 'MAIN', 1),
    node(
      'node_2',
      'REACTION',
      'MAIN',
      0,
      { message: '{{ node_9.x }}' },
      'slack.unknown',
    ),
    node('node_3', 'REACTION', 'THEN', 0),
  ];
  expect(rules(nodes).sort()).toEqual(
    [
      'branch_without_condition',
      'trigger_first',
      'unknown_reference',
      'unknown_type',
    ].sort(),
  );
});
