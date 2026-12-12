import { describe, expect, it } from 'vitest';

import type { LayoutFormatRequest } from '@/api/types/layout';
import { applyCase, formatCompetitor, formatTime } from '@/lib/overlay/format';

/** Returns a format of times with the given minutes, decimals, and decimal separator. */
function format(
  minutes: LayoutFormatRequest['minutes'],
  decimals: number,
  decimalSeparator: LayoutFormatRequest['decimalSeparator'] = 'point',
): LayoutFormatRequest {
  return {
    minutes,
    decimals,
    decimalSeparator,
    name: 'full',
  };
}

describe('formatTime', () => {
  it.each([
    {
      name: 'seconds with hundredths below one minute',
      ms: 58_734,
      format: format('auto', 2),
      expected: '58.73',
    },
    {
      name: 'the minutes below one minute when asked to',
      ms: 8_734,
      format: format('always', 2),
      expected: '0:08.73',
    },
    {
      name: 'minutes and padded seconds from one minute on',
      ms: 61_050,
      format: format('auto', 2),
      expected: '1:01.05',
    },
    {
      name: 'tenths cut off like a timing device',
      ms: 61_099,
      format: format('auto', 1),
      expected: '1:01.0',
    },
    {
      name: 'a comma as decimal separator',
      ms: 58_734,
      format: format('auto', 2, 'comma'),
      expected: '58,73',
    },
    {
      name: 'hours from one hour on',
      ms: 3_723_450,
      format: format('auto', 2),
      expected: '1:02:03.45',
    },
    {
      name: 'zero for a negative time',
      ms: -10,
      format: format('auto', 2),
      expected: '0.00',
    },
  ])('writes $name', ({ ms, format: timeFormat, expected }) => {
    expect(formatTime(ms, timeFormat)).toBe(expected);
  });
});

describe('formatCompetitor', () => {
  it.each([
    {
      format: 'full' as const,
      expected: 'Anna BERG',
    },
    {
      format: 'short' as const,
      expected: 'A. Berg',
    },
    {
      format: 'lastFirst' as const,
      expected: 'Berg, Anna',
    },
  ])('writes the name in the $format format', ({ format: nameFormat, expected }) => {
    expect(formatCompetitor('Anna', 'BERG', nameFormat)).toBe(expected);
  });
});

describe('applyCase', () => {
  it.each([
    {
      textCase: 'none' as const,
      expected: 'Heat 2',
    },
    {
      textCase: 'upper' as const,
      expected: 'HEAT 2',
    },
    {
      textCase: 'lower' as const,
      expected: 'heat 2',
    },
  ])('changes the letters to $textCase', ({ textCase, expected }) => {
    expect(applyCase('Heat 2', textCase)).toBe(expected);
  });
});
