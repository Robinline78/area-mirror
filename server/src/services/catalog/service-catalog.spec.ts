import { describe, expect, it, vi } from 'vitest';
import { echoService } from '../examples/echo.service.js';
import { ServiceCatalog, ServiceCatalogError } from './service-catalog.js';

describe('ServiceCatalog', () => {
  it('registers a service without changing the engine and describes its node kinds', () => {
    const catalog = new ServiceCatalog([echoService]);

    expect(catalog.kindOf('echo.message_received')).toBe('trigger');
    expect(catalog.kindOf('echo.repeat_message')).toBe('reaction');
    expect(catalog.outputsOf('echo.message_received')).toEqual(['message']);
    expect(catalog.outputsOf('unknown.type')).toBeUndefined();
    expect(catalog.describe()).toMatchObject([
      { id: 'echo', actions: [{ type: 'echo.message_received' }], reactions: [{ type: 'echo.repeat_message' }] },
    ]);
  });

  it('validates parameters and executes a reaction, returning its declared outputs', async () => {
    const run = vi.fn(async (params: Record<string, unknown>) => ({ message: params.message }));
    const catalog = new ServiceCatalog([{
      ...echoService,
      reactions: [{ ...echoService.reactions[0], run }],
    }]);

    await expect(catalog.runReaction('echo.repeat_message', { message: 'hello' }))
      .resolves.toEqual({ message: 'hello' });
    expect(run).toHaveBeenCalledWith({ message: 'hello' });
    expect(() => catalog.validateParams('echo.repeat_message', {})).toThrow('Missing parameter');
    expect(() => catalog.validateParams('echo.repeat_message', { message: 42 })).toThrow('must be string');
    expect(() => catalog.validateParams('echo.repeat_message', { message: 'ok', extra: true })).toThrow('Unknown parameter');
  });

  it('rejects unknown types, trigger execution, duplicate types and undeclared outputs', async () => {
    const catalog = new ServiceCatalog([echoService]);
    expect(() => catalog.validateParams('unknown.type', {})).toThrow(ServiceCatalogError);
    await expect(catalog.runReaction('echo.message_received', {})).rejects.toThrow('is a trigger');
    expect(() => catalog.register(echoService)).toThrow('Duplicate or empty service id');

    const invalid = new ServiceCatalog([{
      ...echoService,
      reactions: [{
        ...echoService.reactions[0],
        async run() { return { unexpected: true }; },
      }],
    }]);
    await expect(invalid.runReaction('echo.repeat_message', { message: 'x' }))
      .rejects.toThrow('undeclared output');
  });
});
