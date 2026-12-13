import {
  validateWorkflow,
  type CatalogKind,
  type NodeCatalog,
  type ParameterSpec,
  type ValidationRule,
  type WorkflowNodeInput,
} from './saveValidation.js';

const outputs = new Map<string, readonly string[]>([
  ['gmail.new_mail', ['subject', 'sender', 'amount']],
  ['discord.send', ['messageId']],
  ['github.create_issue', ['url']],
  ['slack.post', ['ts']],
]);
const kinds = new Map<string, CatalogKind>([
  ['gmail.new_mail', 'trigger'],
  ['discord.send', 'reaction'],
  ['github.create_issue', 'reaction'],
  ['slack.post', 'reaction'],
]);
// Seul slack.post a des paramètres stricts : les autres types laissent les tests
// de structure et de références se concentrer sur leur règle.
const parameters = new Map<string, readonly ParameterSpec[]>([
  [
    'slack.post',
    [
      { name: 'channel', type: 'string', required: true },
      { name: 'count', type: 'number' },
      { name: 'options', type: 'object' },
    ],
  ],
]);
const catalog: NodeCatalog = {
  outputsOf: (type) => outputs.get(type),
  kindOf: (type) => kinds.get(type),
  parametersOf: (type) => parameters.get(type),
};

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
  return validateWorkflow(nodes, catalog).map((error) => error.rule);
}

describe('valid workflows', () => {
  it('accepts a full workflow with a condition', () => {
    expect(validateWorkflow(valid, catalog)).toEqual([]);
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
    validateWorkflow(valid, catalog);
    expect(valid).toEqual(copy);
  });
});

describe('structure', () => {
  it('single_trigger: no trigger', () => {
    // gmail.new_mail est un trigger du catalogue : le placer en réaction est aussi refusé.
    expect(rules(edit('trigger', { kind: 'REACTION' }))).toEqual([
      'wrong_kind',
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
      catalog,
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
      catalog,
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
  const plainOutputs: Record<string, readonly string[]> =
    Object.fromEntries(outputs);
  const plainKinds: Record<string, CatalogKind> = Object.fromEntries(kinds);
  const plainParameters: Record<string, readonly ParameterSpec[]> =
    Object.fromEntries(parameters);
  const unsafeCatalog: NodeCatalog = {
    outputsOf: (type) => plainOutputs[type],
    kindOf: (type) => plainKinds[type],
    parametersOf: (type) => plainParameters[type],
  };

  it.each(['toString', 'constructor', '__proto__'])(
    'unknown_type: %s',
    (type) => {
      const errors = validateWorkflow(edit('node_6', { type }), unsafeCatalog);
      expect(errors.map((error) => error.rule)).toEqual(['unknown_type']);
    },
  );

  it('ignores an inherited kind or parameter list', () => {
    const tricky: NodeCatalog = {
      outputsOf: (type) => outputs.get(type),
      kindOf: () => plainKinds['toString'],
      parametersOf: () => plainParameters['toString'],
    };
    // Un "kind" hérité n'est ni trigger ni reaction : les 5 nœuds non-condition sont refusés.
    expect(validateWorkflow(valid, tricky).map((error) => error.rule)).toEqual(
      Array(5).fill('wrong_kind'),
    );
  });

  it('still accepts the valid workflow', () => {
    expect(validateWorkflow(valid, unsafeCatalog)).toEqual([]);
  });
});

describe('wrong_kind', () => {
  it('rejects a reaction type used as the trigger', () => {
    const errors = validateWorkflow(
      [
        node('trigger', 'TRIGGER', 'MAIN', 0, {}, 'discord.send'),
        node('node_2', 'REACTION', 'MAIN', 1),
      ],
      catalog,
    );
    expect(errors).toEqual([
      expect.objectContaining({ rule: 'wrong_kind', nodeKey: 'trigger' }),
    ]);
  });

  it('rejects a trigger type used as a reaction', () => {
    expect(rules(edit('node_6', { type: 'gmail.new_mail' }))).toEqual([
      'wrong_kind',
    ]);
  });
});

describe('parameters', () => {
  const post = (params: unknown) =>
    edit('node_6', { type: 'slack.post', params });

  it('accepts valid parameters', () => {
    expect(
      rules(post({ channel: 'general', count: 2, options: { pin: true } })),
    ).toEqual([]);
  });

  it('missing_param: required parameter absent', () => {
    expect(rules(post({ count: 2 }))).toEqual(['missing_param']);
  });

  it('unknown_param: parameter not declared', () => {
    expect(rules(post({ channel: 'general', admin: true }))).toEqual([
      'unknown_param',
    ]);
  });

  it('unknown_param: a __proto__ key from JSON is not a parameter', () => {
    expect(
      rules(post(JSON.parse('{"channel": "general", "__proto__": {"x": 1}}'))),
    ).toEqual(['unknown_param']);
  });

  it.each([
    [{ channel: 42 }, 'string'],
    [{ channel: 'general', count: '3' }, 'number'],
    [{ channel: 'general', options: ['a'] }, 'object'],
  ])('invalid_param: %j must be %s', (params, _type) => {
    expect(rules(post(params))).toEqual(['invalid_param']);
  });

  it('invalid_param: params that are not an object', () => {
    expect(rules(post('channel=general'))).toEqual(['invalid_param']);
  });

  it('accepts a {{ path }} for any type: checked after substitution, at run time', () => {
    expect(
      rules(
        post({
          channel: '{{ trigger.sender }}',
          count: '{{ trigger.amount }}',
        }),
      ),
    ).toEqual([]);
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
      catalog,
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
