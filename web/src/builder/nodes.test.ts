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
        thenSteps: [],
        elseSteps: [{ type: 'echo.repeat_message', values: { message: 'vide' } }],
      },
      parametersOf,
    );
    expect(condition.params).toEqual({ left: '{{ trigger.time }}', operator: 'is_empty' });
  });
});