import { afterEach, describe, expect, it, vi } from 'vitest';
import { faker } from '@faker-js/faker';

import {
  formatDate,
  formatDateTime,
  formatDateTimeNumeric,
  formatPlainDate,
  localInputToUtc,
  supportedTimeZones,
  utcToLocalInput,
} from '@/lib/ui/datetime';

/** The year of the dates of the tests, in which the time zones follow their current rules. */
const year = faker.number.int({
  min: 2020,
  max: 2099,
});

describe('formatDateTime', () => {
  it('includes the year and the time', () => {
    const value = `${year}-03-01T12:00:00Z`;

    const rendered = formatDateTime(value, 'en', 'UTC');

    expect(rendered).toContain(String(year));
    expect(rendered).toMatch(/12:00|12.00/);
  });

  it.each([null, undefined])('renders a dash for %s', (value) => {
    const rendered = formatDateTime(value, 'en', 'UTC');

    expect(rendered).toBe('—');
  });
});

describe('formatDate', () => {
  // 23:30 UTC on the 15th is already the 16th in UTC+2
  it.each([
    {
      timeZone: 'UTC',
      day: '15',
    },
    {
      timeZone: 'Europe/Berlin',
      day: '16',
    },
  ])('renders the day in $timeZone, not the day of the raw UTC instant', ({ timeZone, day }) => {
    const value = `${year}-06-15T23:30:00Z`;

    const rendered = formatDate(value, 'en', timeZone);

    expect(rendered).toContain(day);
  });

  it('renders a dash for a missing value', () => {
    const rendered = formatDate(null, 'en', 'UTC');

    expect(rendered).toBe('—');
  });
});

describe('formatDateTimeNumeric', () => {
  it('renders every timestamp with the same length in digits', () => {
    const lateValue = `${year}-12-24T23:59:00Z`;
    const late = formatDateTimeNumeric(lateValue, 'de', 'UTC');

    const early = formatDateTimeNumeric(`${year}-01-02T03:04:00Z`, 'de', 'UTC');

    expect(early).toBe(`02.01.${year}, 03:04`);
    expect(early).toHaveLength(late.length);
  });

  it('renders the time in the given time zone', () => {
    const value = `${year}-06-15T23:30:00Z`;

    const rendered = formatDateTimeNumeric(value, 'de', 'Europe/Berlin');

    expect(rendered).toBe(`16.06.${year}, 01:30`);
  });

  it('renders a dash for a missing value', () => {
    const rendered = formatDateTimeNumeric(null, 'de', 'UTC');

    expect(rendered).toBe('—');
  });
});

describe('formatPlainDate', () => {
  it('renders a calendar date in digits without shifting it to another day', () => {
    const value = `${year}-03-01`;

    const rendered = formatPlainDate(value, 'de');

    expect(rendered).toBe(`01.03.${year}`);
  });

  it('leaves out the year on request', () => {
    const rendered = formatPlainDate(`${year}-03-01`, 'de', false);

    expect(rendered).toBe('01.03.');
  });
});

/** Europe/Berlin is UTC+1 in January and UTC+2 in July, America/New_York is UTC-5 in January. */
const conversions = [
  {
    name: 'in winter without DST',
    timeZone: 'Europe/Berlin',
    utc: `${year}-01-15T10:00:00.000Z`,
    local: `${year}-01-15T11:00`,
  },
  {
    name: 'in summer with DST',
    timeZone: 'Europe/Berlin',
    utc: `${year}-07-15T10:00:00.000Z`,
    local: `${year}-07-15T12:00`,
  },
  {
    name: 'in a time zone west of UTC',
    timeZone: 'America/New_York',
    utc: `${year}-01-15T10:00:00.000Z`,
    local: `${year}-01-15T05:00`,
  },
];

describe('utcToLocalInput', () => {
  it.each(conversions)(
    'converts a UTC instant to the wall-clock value $name',
    ({ timeZone, utc, local }) => {
      const value = utc.replace('.000Z', 'Z');

      const input = utcToLocalInput(value, timeZone);

      expect(input).toBe(local);
    },
  );

  it.each([null, undefined])('returns an empty value for %s', (value) => {
    const input = utcToLocalInput(value, 'UTC');

    expect(input).toBe('');
  });
});

describe('localInputToUtc', () => {
  it.each(conversions)(
    'converts a wall-clock value back to its UTC instant $name',
    ({ timeZone, utc, local }) => {
      const instant = localInputToUtc(local, timeZone);

      expect(instant).toBe(utc);
    },
  );

  // Europe/Berlin moves from UTC+1 to UTC+2 on the last Sunday of March and back on the last Sunday of October,
  // both at 01:00 UTC. The points of the fall-back avoid the repeated local hour, whose wall-clock values are ambiguous.
  const springForward = lastSunday(2);
  const fallBack = lastSunday(9);
  it.each([
    {
      name: 'before the spring-forward',
      utc: new Date(Date.UTC(year, 2, springForward, 0, 30)).toISOString(),
    },
    {
      name: 'after the spring-forward',
      utc: new Date(Date.UTC(year, 2, springForward, 1, 30)).toISOString(),
    },
    {
      name: 'before the fall-back',
      utc: new Date(Date.UTC(year, 9, fallBack - 1, 20)).toISOString(),
    },
    {
      name: 'after the fall-back',
      utc: new Date(Date.UTC(year, 9, fallBack, 4)).toISOString(),
    },
  ])('round-trips an instant $name', ({ utc }) => {
    const input = utcToLocalInput(utc, 'Europe/Berlin');

    const instant = localInputToUtc(input, 'Europe/Berlin');

    expect(instant).toBe(new Date(utc).toISOString());
  });

  it.each([null, ''])('returns null for %j', (value) => {
    const instant = localInputToUtc(value, 'UTC');

    expect(instant).toBeNull();
  });
});

describe('supportedTimeZones', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the IANA time zones of the browser', () => {
    const zones = supportedTimeZones();

    expect(zones).toContain('Europe/Berlin');
  });

  it('returns no time zone if the browser cannot list them', () => {
    vi.stubGlobal('Intl', {
      supportedValuesOf: undefined,
    });

    const zones = supportedTimeZones();

    expect(zones).toEqual([]);
  });
});

/** Returns the day of the last Sunday of a month in the year of the tests, counting the months from 0. */
function lastSunday(month: number): number {
  const lastDay = new Date(Date.UTC(year, month + 1, 0));
  return lastDay.getUTCDate() - lastDay.getUTCDay();
}
