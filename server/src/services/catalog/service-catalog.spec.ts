import { describe, expect, it, vi } from 'vitest';
import { echoService } from '../examples/echo.service.js';
import { ServiceCatalog, ServiceCatalogError } from './service-catalog.js';

const context = { signal: new AbortController().signal };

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

    await expect(catalog.runReaction('echo.repeat_message', { message: 'hello' }, context))
      .resolves.toEqual({ message: 'hello' });
    expect(run).toHaveBeenCalledWith({ message: 'hello' }, context);
    expect(() => catalog.validateParams('echo.repeat_message', {})).toThrow('Missing parameter');
    expect(() => catalog.validateParams('echo.repeat_message', { message: 42 })).toThrow('must be string');
    expect(() => catalog.validateParams('echo.repeat_message', { message: 'ok', extra: true })).toThrow('Unknown parameter');
  });

  it('rejects unknown types, trigger execution, duplicate types and undeclared outputs', async () => {
    const catalog = new ServiceCatalog([echoService]);
    expect(() => catalog.validateParams('unknown.type', {})).toThrow(ServiceCatalogError);
    await expect(catalog.runReaction('echo.message_received', {}, context)).rejects.toThrow('is a trigger');
    expect(() => catalog.register(echoService)).toThrow('Duplicate or empty service id');

    const invalid = new ServiceCatalog([{
      ...echoService,
      reactions: [{
        ...echoService.reactions[0],
        async run() { return { unexpected: true }; },
      }],
    }]);
    await expect(invalid.runReaction('echo.repeat_message', { message: 'x' }, context))
      .rejects.toThrow('undeclared output');
  });

  it('describes parameters and the service auth of each type', () => {
    const catalog = new ServiceCatalog([echoService]);

    expect(catalog.parametersOf('echo.repeat_message')).toEqual([
      { name: 'message', type: 'string', required: true },
    ]);
    expect(catalog.parametersOf('unknown.type')).toBeUndefined();
    expect(catalog.serviceOf('echo.repeat_message')).toEqual({ id: 'echo', auth: 'none' });
    expect(catalog.serviceOf('unknown.type')).toBeUndefined();
    expect(catalog.describe()).toMatchObject([{ id: 'echo', auth: 'none' }]);
  });

  it('passes the token and the abort signal to the reaction', async () => {
    const run = vi.fn(async () => ({ message: 'ok' }));
    const catalog = new ServiceCatalog([{
      ...echoService,
      auth: 'oauth2',
      reactions: [{ ...echoService.reactions[0], run }],
    }]);
    const oauthContext = { signal: new AbortController().signal, accessToken: 'token' };

    await catalog.runReaction('echo.repeat_message', { message: 'hi' }, oauthContext);

    expect(run).toHaveBeenCalledWith({ message: 'hi' }, oauthContext);
  });
});
