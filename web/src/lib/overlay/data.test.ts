import { describe, expect, it } from 'vitest';
import { faker } from '@faker-js/faker';

import { HeatStatus, type LiveHeat } from '@/api/types/live';
import type { LayoutFormatRequest } from '@/api/types/layout';
import {
  elementLane,
  fillTemplate,
  isShown,
  placeholderToken,
  usesLane,
  type OverlayData,
} from '@/lib/overlay/data';
import { sampleData, sampleHeat } from '@/lib/overlay/sample';

const FORMAT: LayoutFormatRequest = {
  minutes: 'auto',
  decimals: 2,
  decimalSeparator: 'point',
  name: 'full',
};

/** Returns the data of the sample heat in a status, with the time of the heat and without a record. */
function data(status: LiveHeat['status'], change: Partial<OverlayData> = {}): OverlayData {
  return {
    heat: {
      ...sampleHeat(faker.lorem.words(2), faker.lorem.word()),
      status,
    },
    time: 0,
    record: null,
    lane: null,
    ...change,
  };
}

describe('placeholderToken', () => {
  it('writes a placeholder in double braces', () => {
    expect(placeholderToken('eventName')).toBe('{{eventName}}');
  });
});

describe('usesLane', () => {
  it.each([
    {
      template: 'Lane {{lane}}: {{name}}',
      expected: true,
    },
    {
      template: 'Event {{event}} {{unknown}}',
      expected: false,
    },
  ])('reports $expected for "$template"', ({ template, expected }) => {
    expect(usesLane(template)).toBe(expected);
  });
});

describe('elementLane', () => {
  it('takes the lane the address names before the fallback of the element', () => {
    const overlay = data(HeatStatus.Load, {
      lane: 3,
    });

    expect(elementLane(overlay, 'heat', 1)?.number).toBe(3);
  });

  it('takes the fallback of the element without a lane in the address', () => {
    expect(elementLane(data(HeatStatus.Load), 'heat', 2)?.number).toBe(2);
  });

  it('takes the lane of the announced record while a record shows', () => {
    const overlay = sampleData(faker.lorem.words(2), faker.lorem.word());

    expect(elementLane(overlay, 'record', 5)?.number).toBe(overlay.record?.lane.number);
  });

  it('returns null for a lane the heat lacks', () => {
    expect(elementLane(data(HeatStatus.Load), 'heat', 11)).toBeNull();
  });
});

describe('fillTemplate', () => {
  it('fills the placeholders of the heat and of the lane', () => {
    const overlay = data(HeatStatus.Official, {
      time: 61_240,
    });
    const lane = overlay.heat!.lanes['3']!;

    const text = fillTemplate(
      'Event {{event}} · Heat {{heat}}/{{heats}} · {{time}} · {{lane}} {{name}} {{laneTime}}',
      overlay,
      lane,
      FORMAT,
    );

    expect(text).toBe(
      `Event 12 · Heat 2/4 · 1:01.24 · 3 ${lane.firstName} ${lane.lastName} 1:01.24`,
    );
  });

  it('fills the placeholders of the announced record', () => {
    const overlay = sampleData(faker.lorem.words(2), faker.lorem.word());
    const record = overlay.record!.record;

    const text = fillTemplate(
      '{{recordTable}} {{recordPrevious}} {{recordPreviousName}}',
      overlay,
      null,
      FORMAT,
    );

    expect(text).toBe(`${record.tableName} 1:02.06 ${record.previousName}`);
  });

  it('leaves the placeholders of a missing lane empty and unknown ones as they are', () => {
    const text = fillTemplate('{{name}}|{{club}}|{{unknown}}', data(HeatStatus.Load), null, FORMAT);

    expect(text).toBe('||{{unknown}}');
  });
});

describe('isShown', () => {
  it.each([
    {
      show: 'always' as const,
      status: '' as const,
      expected: true,
    },
    {
      show: 'heat' as const,
      status: '' as const,
      expected: false,
    },
    {
      show: 'beforeStart' as const,
      status: HeatStatus.Load,
      expected: true,
    },
    {
      show: 'running' as const,
      status: HeatStatus.Start,
      expected: true,
    },
    {
      show: 'notRunning' as const,
      status: HeatStatus.Start,
      expected: false,
    },
    {
      show: 'official' as const,
      status: HeatStatus.Official,
      expected: true,
    },
    {
      show: 'finished' as const,
      status: HeatStatus.Start,
      expected: false,
    },
  ])('reports $expected for $show in the status "$status"', ({ show, status, expected }) => {
    expect(isShown(show, data(status))).toBe(expected);
  });

  it('follows the lane of an element bound to one', () => {
    const overlay = data(HeatStatus.Start);
    const lane = overlay.heat!.lanes['1']!;

    expect(isShown('notRunning', overlay, lane)).toBe(true);
    expect(isShown('finished', overlay, lane)).toBe(true);
    expect(isShown('heat', overlay, null)).toBe(false);
  });

  it('shows the states of a record only while one is announced', () => {
    const overlay = sampleData(faker.lorem.words(2), faker.lorem.word());

    expect(isShown('record', overlay)).toBe(true);
    expect(isShown('recordNew', overlay)).toBe(true);
    expect(isShown('recordEqualled', overlay)).toBe(false);
    expect(isShown('record', data(HeatStatus.Official))).toBe(false);
  });
});
