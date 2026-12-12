import { describe, expect, it } from 'vitest';

import { safeAreaBounds, safeAreaTargets } from '@/lib/layout/safeAreas';

const frame = {
  width: 1920,
  height: 1080,
};

describe('safeAreaBounds', () => {
  it('insets the action safe area by 3.5 percent on each side', () => {
    const bounds = safeAreaBounds(frame, 'action');

    expect(bounds.minX).toBeCloseTo(67.2);
    expect(bounds.maxX).toBeCloseTo(1852.8);
    expect(bounds.minY).toBeCloseTo(37.8);
    expect(bounds.maxY).toBeCloseTo(1042.2);
  });

  it('insets the title safe area by 5 percent on each side', () => {
    expect(safeAreaBounds(frame, 'title')).toEqual({
      minX: 96,
      maxX: 1824,
      minY: 54,
      maxY: 1026,
    });
  });
});

describe('safeAreaTargets', () => {
  it('returns the edges of both safe areas', () => {
    const targets = safeAreaTargets(frame);

    expect(targets.x).toHaveLength(4);
    expect(targets.x).toContain(96);
    expect(targets.x).toContain(1824);
    expect(targets.y).toContain(54);
    expect(targets.y).toContain(1026);
  });
});
