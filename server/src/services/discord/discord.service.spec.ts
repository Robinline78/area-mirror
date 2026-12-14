import { Test } from '@nestjs/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { executeWorkflow } from '../../workflows/engine/executor.js';
import { validateWorkflow } from '../../workflows/engine/saveValidation.js';
import { ServiceCatalog } from '../catalog/service-catalog.js';
import { ServicesModule } from '../services.module.js';
import { timerService } from '../timer/timer.service.js';
import { discordService, sendWebhookMessage } from './discord.service.js';

const VALID_WEBHOOK =
  'https://discord.com/api/webhooks/123456789012345678/secret-token-value';

describe('discordService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('sendWebhookMessage', () => {
    it('posts the JSON payload with the abort signal and returns status and sentAt', async () => {
      const controller = new AbortController();
      const fetchMock = vi.fn<typeof fetch>(
        async () => new Response(null, { status: 204 }),
      );

      const result = await sendWebhookMessage(
        {
          webhookUrl: VALID_WEBHOOK,
          content: 'Hello from AREA',
          username: 'AREA Bot',
        },
        { signal: controller.signal },
        fetchMock,
      );

      expect(fetchMock).toHaveBeenCalledWith(VALID_WEBHOOK, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: 'Hello from AREA',
          allowed_mentions: { parse: [] },
          username: 'AREA Bot',
        }),
        signal: controller.signal,
        redirect: 'error',
      });
      expect(result).toEqual({
        status: 204,
        sentAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      });
    });

    it('omits username when absent or blank', async () => {
      const fetchMock = vi.fn<typeof fetch>(
        async () => new Response(null, { status: 204 }),
      );

      await sendWebhookMessage(
        { webhookUrl: VALID_WEBHOOK, content: 'Ping', username: '   ' },
        { signal: new AbortController().signal },
        fetchMock,
      );

      expect(fetchMock).toHaveBeenCalledWith(
        VALID_WEBHOOK,
        expect.objectContaining({
          body: JSON.stringify({
            content: 'Ping',
            allowed_mentions: { parse: [] },
          }),
        }),
      );
    });

    it.each([
      'https://discord.com/api/webhooks/123/abc',
      'https://ptb.discord.com/api/webhooks/123/abc',
      'https://canary.discord.com/api/webhooks/123/abc',
      'https://discordapp.com/api/webhooks/123/abc',
      'https://discord.com/api/v10/webhooks/123/abc?thread_id=456',
    ])('accepts valid Discord webhook URL %s', async (webhookUrl) => {
      const fetchMock = vi.fn<typeof fetch>(
        async () => new Response(null, { status: 204 }),
      );

      await expect(
        sendWebhookMessage(
          { webhookUrl, content: 'Valid' },
          { signal: new AbortController().signal },
          fetchMock,
        ),
      ).resolves.toMatchObject({ status: 204 });
    });

    it.each([
      '',
      '   ',
      'not-a-url',
      'http://discord.com/api/webhooks/123/abc',
      'https://user:pass@discord.com/api/webhooks/123/abc',
      'https://evil.example.com/api/webhooks/123/abc',
      'https://discord.com/api/users/@me',
      'https://discord.com/api/webhooks/not-numeric/abc',
      'https://discord.com/api/webhooks/123/',
      'https://discord.com:8443/api/webhooks/123/abc',
    ])('rejects invalid or unsafe webhook URL %j', async (webhookUrl) => {
      const fetchMock = vi.fn<typeof fetch>();

      await expect(
        sendWebhookMessage(
          { webhookUrl, content: 'Blocked' },
          { signal: new AbortController().signal },
          fetchMock,
        ),
      ).rejects.toThrow(/webhookUrl/);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each([
      { content: '' },
      { content: '   ' },
      { content: 'x'.repeat(2001) },
    ])('rejects invalid content %j', async ({ content }) => {
      const fetchMock = vi.fn<typeof fetch>();

      await expect(
        sendWebhookMessage(
          { webhookUrl: VALID_WEBHOOK, content },
          { signal: new AbortController().signal },
          fetchMock,
        ),
      ).rejects.toThrow(/content/);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('rejects a username longer than 80 characters', async () => {
      const fetchMock = vi.fn<typeof fetch>();

      await expect(
        sendWebhookMessage(
          {
            webhookUrl: VALID_WEBHOOK,
            content: 'Hi',
            username: 'a'.repeat(81),
          },
          { signal: new AbortController().signal },
          fetchMock,
        ),
      ).rejects.toThrow(/username/);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('throws without leaking the webhook secret when Discord returns an error', async () => {
      const fetchMock = vi.fn<typeof fetch>(
        async () => new Response('Unknown Webhook', { status: 404 }),
      );

      let caught: Error | undefined;
      try {
        await sendWebhookMessage(
          { webhookUrl: VALID_WEBHOOK, content: 'Hi' },
          { signal: new AbortController().signal },
          fetchMock,
        );
      } catch (error) {
        caught = error as Error;
      }

      expect(caught).toBeInstanceOf(Error);
      expect(caught?.message).toBe('Discord webhook failed with status 404');
      expect(caught?.message).not.toContain('secret-token-value');
    });

    it('hides the webhook URL when the network request fails', async () => {
      const fetchMock = vi.fn<typeof fetch>(async () => {
        throw new Error(`Network failure for ${VALID_WEBHOOK}`);
      });

      await expect(
        sendWebhookMessage(
          { webhookUrl: VALID_WEBHOOK, content: 'Hi' },
          { signal: new AbortController().signal },
          fetchMock,
        ),
      ).rejects.toThrow('Discord webhook request failed');
    });
  });

  describe('catalog and workflow integration', () => {
    it('registers discord without OAuth in ServicesModule', async () => {
      const moduleRef = await Test.createTestingModule({
        imports: [ServicesModule],
      }).compile();
      const catalog = moduleRef.get(ServiceCatalog);

      expect(catalog.serviceOf('discord.send_webhook_message')).toEqual({
        id: 'discord',
        auth: 'none',
      });
      expect(catalog.sensitiveParametersOf('discord.send_webhook_message')).toEqual([
        'webhookUrl',
      ]);
      expect(catalog.describe()).toContainEqual(
        expect.objectContaining({
          id: 'discord',
          auth: 'none',
          actions: [],
          reactions: [
            expect.objectContaining({
              kind: 'reaction',
              type: 'discord.send_webhook_message',
              outputs: ['status', 'sentAt'],
            }),
          ],
        }),
      );
    });

    it('passes workflow validation and executes through the engine without leaking secrets in history', async () => {
      const catalog = new ServiceCatalog([timerService, discordService]);
      const nodes = [
        {
          key: 'trigger',
          kind: 'TRIGGER' as const,
          type: 'timer.every_day',
          branch: 'MAIN' as const,
          position: 0,
          params: { time: '09:00' },
        },
        {
          key: 'notify',
          kind: 'REACTION' as const,
          type: 'discord.send_webhook_message',
          branch: 'MAIN' as const,
          position: 1,
          params: {
            webhookUrl: VALID_WEBHOOK,
            content: 'Daily check at {{ trigger.time }}',
          },
        },
      ];

      expect(validateWorkflow(nodes, catalog)).toEqual([]);

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(null, { status: 204 }),
      );
      const recorded: unknown[] = [];
      const result = await executeWorkflow(
        nodes,
        {
          firedAt: '2026-12-14T08:00:00.000Z',
          date: '2026-12-14',
          time: '09:00',
        },
        {
          runReaction: (type, params, signal) =>
            catalog.runReaction(type, params, { signal }),
          recordedOutputsOf: (type) => catalog.recordedOutputsOf(type),
          sensitiveParametersOf: (type) => catalog.sensitiveParametersOf(type),
          recorder: {
            start: async (step) => {
              recorded.push(step);
            },
            finish: async (nodeKey, end) => {
              recorded.push({ nodeKey, ...end });
            },
          },
        },
      );

      expect(result).toEqual({ status: 'SUCCEEDED' });
      expect(recorded).toContainEqual(
        expect.objectContaining({
          nodeKey: 'notify',
          status: 'SUCCEEDED',
          output: {
            status: 204,
            sentAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
          },
        }),
      );
      expect(recorded).toContainEqual(
        expect.objectContaining({
          nodeKey: 'notify',
          input: {
            params: {
              webhookUrl: '[redacted]',
              content: 'Daily check at {{ trigger.time }}',
            },
            values: { 'trigger.time': 'string(5)' },
          },
        }),
      );
      expect(JSON.stringify(recorded)).not.toContain('secret-token-value');
    });
  });
});
