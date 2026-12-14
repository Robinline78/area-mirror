import {
  extractPaths,
  resolvePath,
  substitute,
  type RunContext,
} from './keypath.js';

const context: RunContext = {
  trigger: {
    subject: 'Facture 2026',
    amount: 500,
    urgent: true,
    sender: { name: 'Alice', email: 'alice@example.com' },
    labels: ['inbox', 'work'],
    empty: null,
  },
  node_2: { url: 'https://example.com/issue/1' },
};

describe('resolvePath', () => {
  it.each([
    ['trigger.subject', 'Facture 2026'],
    ['trigger.amount', 500],
    ['trigger.sender.name', 'Alice'],
    ['trigger.labels.1', 'work'],
    ['node_2.url', 'https://example.com/issue/1'],
    ['trigger.empty', null],
  ])('%s → %j', (path, expected) => {
    expect(resolvePath(context, path)).toEqual(expected);
  });

  it.each([
    'unknown',
    'trigger.missing',
    'trigger.subject.length',
    'trigger.empty.x',
    'trigger..subject',
    '',
  ])('%j → undefined', (path) => {
    expect(resolvePath(context, path)).toBeUndefined();
  });

  it.each([
    '__proto__',
    'trigger.__proto__',
    'trigger.constructor',
    'trigger.toString',
  ])('ignores inherited property %s', (path) => {
    expect(resolvePath(context, path)).toBeUndefined();
  });
});

describe('substitute: whole value', () => {
  it('keeps the original type', () => {
    expect(substitute('{{ trigger.amount }}', context)).toBe(500);
    expect(substitute('{{ trigger.urgent }}', context)).toBe(true);
    expect(substitute('{{ trigger.labels }}', context)).toEqual([
      'inbox',
      'work',
    ]);
  });

  it('accepts no spaces inside the braces', () => {
    expect(substitute('{{trigger.subject}}', context)).toBe('Facture 2026');
  });

  it('returns undefined for a missing value', () => {
    expect(substitute('{{ trigger.missing }}', context)).toBeUndefined();
  });
});

describe('substitute: inside text', () => {
  it('replaces each path with text', () => {
    expect(
      substitute('{{ trigger.sender.name }} : {{ trigger.subject }}', context),
    ).toBe('Alice : Facture 2026');
  });

  it('converts numbers, booleans and objects to text', () => {
    expect(
      substitute(
        'Montant {{ trigger.amount }}, urgent {{ trigger.urgent }}',
        context,
      ),
    ).toBe('Montant 500, urgent true');
    expect(substitute('Labels {{ trigger.labels }}', context)).toBe(
      'Labels ["inbox","work"]',
    );
  });

  it('inserts an empty string for a missing or null value', () => {
    expect(
      substitute('[{{ trigger.missing }}] [{{ trigger.empty }}]', context),
    ).toBe('[] []');
  });

  it('leaves text without paths untouched', () => {
    expect(substitute('Bonjour', context)).toBe('Bonjour');
    expect(substitute('{ trigger.subject }', context)).toBe(
      '{ trigger.subject }',
    );
  });
});

describe('substitute: values are data, never code', () => {
  const hostile: RunContext = {
    trigger: {
      template: '{{ node_2.secret }}',
      js: '${process.exit(1)}',
      dollar: '$& $1 $`',
      html: '<script>alert(1)</script>',
    },
    node_2: { secret: 'leaked' },
  };

  it.each([
    ['template', '{{ node_2.secret }}'],
    ['js', '${process.exit(1)}'],
    ['dollar', '$& $1 $`'],
    ['html', '<script>alert(1)</script>'],
  ])('a %s value stays text', (field, raw) => {
    expect(substitute(`{{ trigger.${field} }}`, hostile)).toBe(raw);
    expect(substitute(`Valeur : {{ trigger.${field} }}`, hostile)).toBe(
      `Valeur : ${raw}`,
    );
  });

  it('does not evaluate expressions inside the braces', () => {
    expect(substitute('{{ 1 + 1 }}', context)).toBeUndefined();
    expect(substitute('{{ process.exit(1) }}', context)).toBeUndefined();
  });
});

describe('substitute: params objects', () => {
  it('walks nested objects and arrays', () => {
    const params = {
      title: 'Mail de {{ trigger.sender.name }}',
      body: { text: '{{ trigger.subject }}', amount: '{{ trigger.amount }}' },
      tags: ['{{ trigger.labels.0 }}', 'auto'],
      retries: 3,
      draft: false,
      parent: null,
    };

    expect(substitute(params, context)).toEqual({
      title: 'Mail de Alice',
      body: { text: 'Facture 2026', amount: 500 },
      tags: ['inbox', 'auto'],
      retries: 3,
      draft: false,
      parent: null,
    });
  });

  it('does not mutate the input', () => {
    const params = {
      title: '{{ trigger.subject }}',
      tags: ['{{ trigger.amount }}'],
    };
    const copy = structuredClone(params);

    substitute(params, context);

    expect(params).toEqual(copy);
  });
});

describe('extractPaths', () => {
  it('finds every path in nested params', () => {
    const params = {
      title: '{{ trigger.subject }} de {{trigger.sender.name}}',
      body: { amount: '{{ trigger.amount }}' },
      tags: ['{{ node_2.url }}', 'auto'],
      retries: 3,
    };

    expect(extractPaths(params)).toEqual([
      'trigger.subject',
      'trigger.sender.name',
      'trigger.amount',
      'node_2.url',
    ]);
  });

  it('returns nothing when there is no path', () => {
    expect(extractPaths({ text: 'Bonjour', count: 1, flag: null })).toEqual([]);
  });
});
