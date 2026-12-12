import { describe, expect, it } from 'vitest';

import { rowMetrics } from '@/lib/overlay/rows';

describe('rowMetrics', () => {
  it('divides the height into rows and gaps and sizes the text by a row', () => {
    const metrics = rowMetrics(440, 4, 25, 50);

    expect(metrics.rowHeight).toBeCloseTo(92.63, 2);
    expect(metrics.gap).toBeCloseTo(23.16, 2);
    expect(metrics.fontSize).toBeCloseTo(46.32, 2);
  });

  it('gives a single row the whole height', () => {
    const metrics = rowMetrics(100, 1, 50, 60);

    expect(metrics.rowHeight).toBe(100);
    expect(metrics.fontSize).toBe(60);
  });
});
