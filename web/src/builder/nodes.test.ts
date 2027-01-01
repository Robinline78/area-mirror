import { describe, expect, it } from 'vitest';
import type { AboutParameterDto } from '../api/client';
import { buildNodes, toParams } from './nodes';

const parameters: Record<string, AboutParameterDto[]> = {
  'timer.every_interval': [
    { name: 'minutes', type: 'number', required: true },
    { name: 'timezone', type: 'string', required: false },
  ],
  'echo.repeat_message': [{ name: 'message', type: 'string', required: true }],
};
const parametersOf = (type: string) => parameters[type] ?? [];

describe('toParams', () => {
  it('convert numbers and remove empty fields', () => {
    expect(toParams({ minutes: '5', timezone: '' }, parametersOf('timer.every_interval'))).toEqual({ minutes: 5 });
  });

  it('keep an {{ path }} as text', () => {
    expect(toParams({ minutes: '{{ trigger.time }}' }, parametersOf('timer.every_interval'))).toEqual({
      minutes: '{{ trigger.time }}',
    });
  });
});

describe('buildNodes', () => {
  const nodes = buildNodes(
    {
      trigger: { type: 'timer.every_interval', values: { minutes: '1' } },
      condition: { left: '{{ trigger.time }}', operator: 'contains', right: ':' },
      mainSteps: [],
      thenSteps: [
        { type: 'echo.repeat_message', values: { message: 'Il est {{ trigger.time }}' } },
        { type: 'echo.repeat_message', values: { message: '{{ then_1.message }}' } },
      ],
      elseSteps: [],
    },
    parametersOf,
  );

  it('put the trigger and condition in MAIN', () => {
    expect(nodes.slice(0, 2).map(({ key, kind, branch, position }) => [key, kind, branch, position])).toEqual([
      ['trigger', 'TRIGGER', 'MAIN', 0],
      ['condition', 'CONDITION', 'MAIN', 1],
    ]);
  });

  it('number the THEN reactions starting from 0', () => {
    expect(nodes.slice(2).map(({ key, branch, position }) => [key, branch, position])).toEqual([
      ['then_1', 'THEN', 0],
      ['then_2', 'THEN', 1],
    ]);
  });

  it("doesn't send a value to the right for is_empty", () => {
    const [, condition] = buildNodes(
      {
        trigger: { type: 'timer.every_interval', values: { minutes: '1' } },
        condition: { left: '{{ trigger.time }}', operator: 'is_empty', right: 'oublié' },
        mainSteps: [],
        thenSteps: [],
        elseSteps: [{ type: 'echo.repeat_message', values: { message: 'vide' } }],
      },
      parametersOf,
    );
    expect(condition.params).toEqual({ left: '{{ trigger.time }}', operator: 'is_empty' });
  });
});

  const echo = { type: 'echo.repeat_message', values: { message: 'Bonjour' } };
  const trigger = { type: 'timer.every_interval', values: { minutes: '1' } };

  it('no condition: only MAIN, then and else are not sent', () => {
    const simple = buildNodes(
      { trigger, mainSteps: [echo, echo], condition: null, thenSteps: [echo], elseSteps: [echo] },
      parametersOf,
    );
    expect(simple.map(({ key, kind, branch, position }) => [key, kind, branch, position])).toEqual([
      ['trigger', 'TRIGGER', 'MAIN', 0],
      ['main_1', 'REACTION', 'MAIN', 1],
      ['main_2', 'REACTION', 'MAIN', 2],
    ]);
  });

  it('the condition is the last node of MAIN', () => {
    const condition = { left: '{{ trigger.time }}', operator: 'eq', right: '09:00' };
    const full = buildNodes(
      { trigger, mainSteps: [echo], condition, thenSteps: [echo], elseSteps: [echo] },
      parametersOf,
    );
    expect(full.map(({ key, branch, position }) => [key, branch, position])).toEqual([
      ['trigger', 'MAIN', 0],
      ['main_1', 'MAIN', 1],
      ['condition', 'MAIN', 2],
      ['then_1', 'THEN', 0],
      ['else_1', 'ELSE', 0],
    ]);
  });