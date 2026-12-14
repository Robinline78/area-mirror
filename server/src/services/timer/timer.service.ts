import type {
  ActionContext,
  PollResult,
  ServiceDefinition,
} from '../catalog/service-definition.js';

export const DEFAULT_TIMEZONE = 'Europe/Paris';
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_INTERVAL_MINUTES = 7 * 24 * 60;
const OUTPUTS = ['firedAt', 'date', 'time'] as const;

export const timerService: ServiceDefinition = {
  id: 'timer',
  name: 'Timer',
  description: 'Starts a workflow at a fixed time or at a regular interval.',
  auth: 'none',
  actions: [
    {
      type: 'timer.every_day',
      name: 'Every day at a given time',
      parameters: [
        {
          name: 'time',
          type: 'string',
          required: true,
          description: 'HH:MM, 24h',
        },
        {
          name: 'timezone',
          type: 'string',
          description: `IANA zone, default ${DEFAULT_TIMEZONE}`,
        },
      ],
      outputs: OUTPUTS,
      recordedOutputs: OUTPUTS, // dates et heures : pas de donnée personnelle
      poll: async (params, context) => pollEveryDay(params, context),
    },
    {
      type: 'timer.every_interval',
      name: 'Every X minutes',
      parameters: [
        {
          name: 'minutes',
          type: 'number',
          required: true,
          description: `1 to ${MAX_INTERVAL_MINUTES}`,
        },
        {
          name: 'timezone',
          type: 'string',
          description: `IANA zone for date and time, default ${DEFAULT_TIMEZONE}`,
        },
      ],
      outputs: OUTPUTS,
      recordedOutputs: OUTPUTS, // dates et heures : pas de donnée personnelle
      poll: async (params, context) => pollEveryInterval(params, context),
    },
  ],
  reactions: [],
};

export function pollEveryDay(
  params: Record<string, unknown>,
  { cursor, now }: Pick<ActionContext, 'cursor' | 'now'>,
): PollResult {
  const time = params.time;
  if (typeof time !== 'string' || !TIME_PATTERN.test(time)) {
    throw new Error('time must be HH:MM (00:00 to 23:59)');
  }
  const timezone = timezoneOf(params);
  const local = localParts(now, timezone);

  const slot = local.time >= time ? local.date : previousDate(local.date);
  const prefix = `${time}|${timezone}|`;
  const newCursor = prefix + slot;

  if (!cursor?.startsWith(prefix) || cursor.slice(prefix.length) >= slot) {
    return { events: [], cursor: newCursor };
  }
  return {
    events: [
      {
        id: `daily:${time}:${timezone}:${slot}`,
        payload: { firedAt: now.toISOString(), date: slot, time },
      },
    ],
    cursor: newCursor,
  };
}

export function pollEveryInterval(
  params: Record<string, unknown>,
  { cursor, now }: Pick<ActionContext, 'cursor' | 'now'>,
): PollResult {
  const minutes = params.minutes;
  if (
    typeof minutes !== 'number' ||
    !Number.isInteger(minutes) ||
    minutes < 1 ||
    minutes > MAX_INTERVAL_MINUTES
  ) {
    throw new Error(
      `minutes must be an integer from 1 to ${MAX_INTERVAL_MINUTES}`,
    );
  }
  const timezone = timezoneOf(params);
  const size = minutes * 60_000;
  const slot = Math.floor(now.getTime() / size);
  const prefix = `${minutes}|`;
  const newCursor = prefix + String(slot);

  if (
    !cursor?.startsWith(prefix) ||
    Number(cursor.slice(prefix.length)) >= slot
  ) {
    return { events: [], cursor: newCursor };
  }
  const start = localParts(new Date(slot * size), timezone);
  return {
    events: [
      {
        id: `every:${minutes}:${slot}`,
        payload: {
          firedAt: now.toISOString(),
          date: start.date,
          time: start.time,
        },
      },
    ],
    cursor: newCursor,
  };
}

function timezoneOf(params: Record<string, unknown>): string {
  const timezone = params.timezone ?? DEFAULT_TIMEZONE;
  if (typeof timezone !== 'string')
    throw new Error('timezone must be a string');
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
  } catch {
    throw new Error(`Unknown timezone: ${timezone}`);
  }
  return timezone;
}

export function localParts(
  instant: Date,
  timezone: string,
): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';
  return {
    date: `${part('year')}-${part('month')}-${part('day')}`,
    time: `${part('hour')}:${part('minute')}`,
  };
}

function previousDate(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}
