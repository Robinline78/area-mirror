import {
  localParts,
  pollEveryDay,
  pollEveryInterval,
} from './timer.service.js';

const at = (iso: string) => new Date(iso);
const paris = (date: string) => `09:00|Europe/Paris|${date}`;

describe('localParts', () => {
  it.each([
    ['2026-12-14T08:00:00Z', 'Europe/Paris', '2026-12-14', '09:00'], // hiver, UTC+1
    ['2026-07-14T07:00:00Z', 'Europe/Paris', '2026-07-14', '09:00'], // été, UTC+2
    ['2026-12-14T23:15:00Z', 'Europe/Paris', '2026-12-15', '00:15'], // le jour local a changé
    ['2026-12-14T14:00:00Z', 'America/New_York', '2026-12-14', '09:00'],
  ])('%s in %s → %s %s', (iso, timezone, date, time) => {
    expect(localParts(at(iso), timezone)).toEqual({ date, time });
  });
});

describe('timer.every_day', () => {
  const params = { time: '09:00' };

  it('does not fire on the first poll, only records the cursor', () => {
    expect(pollEveryDay(params, { now: at('2026-12-14T10:00:00Z') })).toEqual({
      events: [],
      cursor: paris('2026-12-14'),
    });
  });

  it('does not fire before the time', () => {
    const result = pollEveryDay(params, {
      cursor: paris('2026-12-13'),
      now: at('2026-12-14T07:59:00Z'), // 08:59 à Paris
    });
    expect(result).toEqual({ events: [], cursor: paris('2026-12-13') });
  });

  it('fires once the time is reached', () => {
    expect(
      pollEveryDay(params, {
        cursor: paris('2026-12-13'),
        now: at('2026-12-14T08:00:00Z'),
      }),
    ).toEqual({
      events: [
        {
          id: 'daily:09:00:Europe/Paris:2026-12-14',
          payload: {
            firedAt: '2026-12-14T08:00:00.000Z',
            date: '2026-12-14',
            time: '09:00',
          },
        },
      ],
      cursor: paris('2026-12-14'),
    });
  });

  it('does not fire twice the same day', () => {
    const result = pollEveryDay(params, {
      cursor: paris('2026-12-14'),
      now: at('2026-12-14T15:00:00Z'),
    });
    expect(result.events).toEqual([]);
  });

  it('gives the same id to every poll of the same slot (dedup by the database)', () => {
    const cursor = paris('2026-12-13');
    const first = pollEveryDay(params, {
      cursor,
      now: at('2026-12-14T08:01:00Z'),
    });
    const second = pollEveryDay(params, {
      cursor,
      now: at('2026-12-14T15:00:00Z'),
    });
    expect(first.events[0].id).toBe(second.events[0].id);
  });

  it.each([
    [
      'summer time (UTC+2)',
      '2026-07-13',
      '2026-07-14T06:59:00Z',
      '2026-07-14T07:00:00Z',
    ],
    [
      'the day of the switch to summer time',
      '2026-03-28',
      '2026-03-29T06:59:00Z',
      '2026-03-29T07:00:00Z',
    ],
    [
      'the day of the switch to winter time',
      '2026-10-24',
      '2026-10-25T07:59:00Z',
      '2026-10-25T08:00:00Z',
    ],
  ])('keeps 09:00 local on %s', (_case, previous, before, after) => {
    expect(
      pollEveryDay(params, { cursor: paris(previous), now: at(before) }).events,
    ).toEqual([]);
    expect(
      pollEveryDay(params, { cursor: paris(previous), now: at(after) }).events,
    ).toHaveLength(1);
  });

  it('uses the given timezone', () => {
    const nyParams = { time: '09:00', timezone: 'America/New_York' };
    const cursor = '09:00|America/New_York|2026-12-13';
    expect(
      pollEveryDay(nyParams, { cursor, now: at('2026-12-14T13:59:00Z') })
        .events,
    ).toEqual([]);
    expect(
      pollEveryDay(nyParams, { cursor, now: at('2026-12-14T14:00:00Z') })
        .events,
    ).toHaveLength(1);
  });

  it('uses the local date, not the UTC one, around midnight', () => {
    const late = { time: '23:30' };
    const result = pollEveryDay(late, {
      cursor: '23:30|Europe/Paris|2026-12-13',
      now: at('2026-12-14T22:45:00Z'), // 23:45 à Paris
    });
    expect(result.events[0].payload.date).toBe('2026-12-14');

    const afterMidnight = pollEveryDay(late, {
      cursor: result.cursor,
      now: at('2026-12-14T23:15:00Z'), // 00:15 le 15 à Paris
    });
    expect(afterMidnight.events).toEqual([]);
  });

  it('fires only the latest missed day after a downtime', () => {
    const result = pollEveryDay(params, {
      cursor: paris('2026-12-10'),
      now: at('2026-12-14T10:00:00Z'),
    });
    expect(result.events.map((event) => event.payload.date)).toEqual([
      '2026-12-14',
    ]);
  });

  it('fires the day before when the server restarts before the time', () => {
    const result = pollEveryDay(params, {
      cursor: paris('2026-12-10'),
      now: at('2026-12-14T07:00:00Z'), // 08:00 à Paris
    });
    expect(result.events.map((event) => event.payload.date)).toEqual([
      '2026-12-13',
    ]);
  });

  it('starts over without firing when the parameters changed', () => {
    const result = pollEveryDay(params, {
      cursor: '08:00|Europe/Paris|2026-12-13',
      now: at('2026-12-14T10:00:00Z'),
    });
    expect(result).toEqual({ events: [], cursor: paris('2026-12-14') });
  });

  it.each(['9:00', '24:00', '09:60', 900, undefined])(
    'rejects the time %j',
    (time) => {
      expect(() =>
        pollEveryDay({ time }, { now: at('2026-12-14T10:00:00Z') }),
      ).toThrow('time must be HH:MM');
    },
  );

  it('rejects an unknown timezone', () => {
    expect(() =>
      pollEveryDay(
        { time: '09:00', timezone: 'Mars/Olympus' },
        { now: at('2026-12-14T10:00:00Z') },
      ),
    ).toThrow('Unknown timezone: Mars/Olympus');
  });
});

describe('timer.every_interval', () => {
  const params = { minutes: 15 };
  const tenAm = Date.parse('2026-12-14T10:00:00Z');
  const slot = tenAm / (15 * 60_000);
  const cursorAt = (n: number) => `15|${n}`;

  it('does not fire on the first poll, only records the cursor', () => {
    expect(pollEveryInterval(params, { now: new Date(tenAm) })).toEqual({
      events: [],
      cursor: cursorAt(slot),
    });
  });

  it('does not fire twice in the same interval', () => {
    const result = pollEveryInterval(params, {
      cursor: cursorAt(slot),
      now: at('2026-12-14T10:14:59Z'),
    });
    expect(result.events).toEqual([]);
  });

  it('fires at the next interval, with the local date and time of the slot', () => {
    expect(
      pollEveryInterval(params, {
        cursor: cursorAt(slot),
        now: at('2026-12-14T10:15:20Z'),
      }),
    ).toEqual({
      events: [
        {
          id: `every:15:${slot + 1}`,
          payload: {
            firedAt: '2026-12-14T10:15:20.000Z',
            date: '2026-12-14',
            time: '11:15',
          },
        },
      ],
      cursor: cursorAt(slot + 1),
    });
  });

  it('gives the same id to every poll of the same slot', () => {
    const cursor = cursorAt(slot);
    const first = pollEveryInterval(params, {
      cursor,
      now: at('2026-12-14T10:15:00Z'),
    });
    const second = pollEveryInterval(params, {
      cursor,
      now: at('2026-12-14T10:29:59Z'),
    });
    expect(first.events[0].id).toBe(second.events[0].id);
  });

  it('fires only the latest missed interval after a downtime', () => {
    const result = pollEveryInterval(params, {
      cursor: cursorAt(slot - 100),
      now: new Date(tenAm),
    });
    expect(result.events.map((event) => event.id)).toEqual([
      `every:15:${slot}`,
    ]);
  });

  it('starts over without firing when the interval changed', () => {
    const result = pollEveryInterval(params, {
      cursor: `5|${slot * 3}`,
      now: new Date(tenAm),
    });
    expect(result).toEqual({ events: [], cursor: cursorAt(slot) });
  });

  it.each([0, 1.5, -15, '15', 7 * 24 * 60 + 1])(
    'rejects minutes = %j',
    (minutes) => {
      expect(() =>
        pollEveryInterval({ minutes }, { now: new Date(tenAm) }),
      ).toThrow('minutes must be an integer');
    },
  );
});
