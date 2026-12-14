import { describe, expect, it } from 'vitest';
import type { AboutParameterDto } from '../api/client';
import { toParams } from './nodes';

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