import type {
  ReactionContext,
  ServiceDefinition,
} from '../catalog/service-definition.js';

const MAX_CONTENT_LENGTH = 2000;
const MAX_USERNAME_LENGTH = 80;
const DISCORD_WEBHOOK_HOSTS = new Set([
  'discord.com',
  'ptb.discord.com',
  'canary.discord.com',
  'discordapp.com',
]);
const WEBHOOK_PATH_PATTERN = /^\/api(?:\/v\d+)?\/webhooks\/\d+\/[^/\s]+$/;
const OUTPUTS = ['status', 'sentAt'] as const;

export const discordService: ServiceDefinition = {
  id: 'discord',
  name: 'Discord',
  description: 'Send messages to a Discord channel via webhook.',
  auth: 'none',
  actions: [],
  reactions: [
    {
      type: 'discord.send_webhook_message',
      name: 'Send a message via webhook',
      description: 'Posts a message to a Discord channel using a webhook URL.',
      parameters: [
        {
          name: 'webhookUrl',
          type: 'string',
          required: true,
          sensitive: true,
          description:
            'Discord webhook URL (https://discord.com/api/webhooks/...)',
        },
        {
          name: 'content',
          type: 'string',
          required: true,
          description: `Message content (1 to ${MAX_CONTENT_LENGTH} characters)`,
        },
        {
          name: 'username',
          type: 'string',
          description: `Optional display name (up to ${MAX_USERNAME_LENGTH} characters)`,
        },
      ],
      outputs: OUTPUTS,
      recordedOutputs: OUTPUTS,
      run: (params, context) => sendWebhookMessage(params, context),
    },
  ],
};

export async function sendWebhookMessage(
  params: Record<string, unknown>,
  context: Pick<ReactionContext, 'signal'>,
  fetchFn: typeof fetch = fetch,
): Promise<Record<string, unknown>> {
  const url = parseDiscordWebhookUrl(params.webhookUrl);
  const content = parseContent(params.content);
  const username = parseUsername(params.username);

  const payload: {
    content: string;
    allowed_mentions: { parse: string[] };
    username?: string;
  } = { content, allowed_mentions: { parse: [] } };
  if (username !== undefined) {
    payload.username = username;
  }

  let response: Response;
  try {
    response = await fetchFn(url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: context.signal,
      redirect: 'error',
    });
  } catch {
    throw new Error('Discord webhook request failed');
  }

  if (!response.ok) {
    throw new Error(`Discord webhook failed with status ${response.status}`);
  }

  return {
    status: response.status,
    sentAt: new Date().toISOString(),
  };
}

function parseDiscordWebhookUrl(value: unknown): URL {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('webhookUrl must be a non-empty string');
  }
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error('webhookUrl must be a valid URL');
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) {
    throw new Error('webhookUrl must be an HTTPS Discord webhook URL');
  }
  if (
    !DISCORD_WEBHOOK_HOSTS.has(url.hostname.toLowerCase()) ||
    !WEBHOOK_PATH_PATTERN.test(url.pathname)
  ) {
    throw new Error('webhookUrl must point to a Discord webhook endpoint');
  }
  return url;
}

function parseContent(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('content must be a non-empty string');
  }
  if (value.length > MAX_CONTENT_LENGTH) {
    throw new Error(`content must not exceed ${MAX_CONTENT_LENGTH} characters`);
  }
  return value;
}

function parseUsername(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new Error('username must be a string');
  }
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > MAX_USERNAME_LENGTH) {
    throw new Error(
      `username must not exceed ${MAX_USERNAME_LENGTH} characters`,
    );
  }
  return trimmed;
}
