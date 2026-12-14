import { recordedInput, recordedOutput, shapeOf } from './minimize.js';

describe('shapeOf', () => {
  it.each([
    [undefined, 'absent'],
    [null, 'null'],
    ['', 'string(0)'],
    ['Salaire confidentiel', 'string(20)'],
    [742, 'number'],
    [false, 'boolean'],
    [['a', 'b', 'c'], 'list(3)'],
    [{ name: 'Alice' }, 'object'],
  ])('%j → %s', (value, shape) => {
    expect(shapeOf(value)).toBe(shape);
  });
});

describe('recordedInput', () => {
  const context = { trigger: { sender: 'alice@example.com', amount: 742 } };

  it('keeps the parameters before substitution and the shape of each injected value', () => {
    const params = {
      to: 'boss@example.com',
      body: 'Mail de {{ trigger.sender }} : {{ trigger.amount }} €',
      cc: ['{{ trigger.missing }}'],
    };

    expect(recordedInput(params, context)).toEqual({
      params,
      values: {
        'trigger.sender': 'string(17)',
        'trigger.amount': 'number',
        'trigger.missing': 'absent',
      },
    });
  });

  it('never contains an injected value', () => {
    const recorded = recordedInput({ body: '{{ trigger.sender }}' }, context);
    expect(JSON.stringify(recorded)).not.toContain('alice');
  });

  it('redacts sensitive parameters while preserving other parameters', () => {
    expect(recordedInput(
      { webhookUrl: 'https://discord.com/api/webhooks/1/secret', content: 'hello' },
      {},
      ['webhookUrl'],
    )).toEqual({
      params: { webhookUrl: '[redacted]', content: 'hello' },
      values: {},
    });
  });
});

describe('recordedOutput', () => {
  const output = { id: 'msg_42', subject: 'Salaire', attachments: ['a.pdf'] };

  it('reduces every key to its shape by default', () => {
    expect(recordedOutput(output, [])).toEqual({
      id: 'string(6)',
      subject: 'string(7)',
      attachments: 'list(1)',
    });
  });

  it('keeps the allowed keys as they are', () => {
    expect(recordedOutput(output, ['id'])).toEqual({
      id: 'msg_42',
      subject: 'string(7)',
      attachments: 'list(1)',
    });
  });

  it('reduces an output that is not an object', () => {
    expect(recordedOutput('raw text', ['id'])).toBe('string(8)');
    expect(recordedOutput(undefined, [])).toBe('absent');
  });
});
