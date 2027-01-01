import { describe, expect, it } from 'vitest';
import { saveErrorMessages } from './saveErrors';

const body = { statusCode: 400, code: 'BAD_REQUEST', message: 'Workflow is invalid', timestamp: '', path: '/workflows' };

describe('saveErrorMessages', () => {
  it('one line per validation and node', () => {
    const errors = [
      { rule: 'missing_param', nodeKey: 'then_1', message: 'Missing parameter "message"' },
      { rule: 'single_trigger', message: 'A workflow needs exactly one trigger, found 0' },
    ];
    expect(saveErrorMessages(400, { ...body, errors })).toEqual([
      'then_1 : Missing parameter "message"',
      'A workflow needs exactly one trigger, found 0',
    ]);
  });

  it('ask login on 401', () => {
    expect(saveErrorMessages(401, undefined)).toEqual(['Session expirée : reconnecte-toi.']);
  });

  it('default message when server does not answer', () => {
    expect(saveErrorMessages(undefined, undefined)).toEqual(["Impossible d'enregistrer le workflow. Réessaie plus tard."]);
  });
});