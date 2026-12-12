import { describe, expect, it } from 'vitest';
import { faker } from '@faker-js/faker';

import { HeatStatus } from '@/api/types/live';
import { sampleData, sampleHeat } from '@/lib/overlay/sample';

describe('sampleHeat', () => {
  it('returns an official heat of ten finished lanes with the given event name', () => {
    const eventName = faker.lorem.words(2);

    const heat = sampleHeat(eventName, faker.lorem.word());

    expect(heat.status).toBe(HeatStatus.Official);
    expect(heat.name).toBe(eventName);
    expect(Object.values(heat.lanes).filter((lane) => lane.finished)).toHaveLength(10);
  });
});

describe('sampleData', () => {
  it('announces the record of the winner in the given record table', () => {
    const recordTable = faker.lorem.word();

    const data = sampleData(faker.lorem.words(2), recordTable);

    expect(data.record?.lane.rank).toBe(1);
    expect(data.record?.record.tableName).toBe(recordTable);
  });
});
