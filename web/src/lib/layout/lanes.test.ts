import { describe, expect, it } from 'vitest';
import { faker } from '@faker-js/faker';

import type { LiveHeat } from '@/api/types/live';
import { CornerKey, type LayoutResponse } from '@/api/types/layout';
import {
  DEFAULT_FIRST_LANE,
  DEFAULT_FRAME_HEIGHT,
  DEFAULT_FRAME_WIDTH,
  DEFAULT_LANE_GAP,
  DEFAULT_TEXT_SIZE,
  LANE_CONTENT_HEIGHT,
  LANE_CONTENT_WIDTH,
  alignLanes,
  clampCoordinate,
  createLayout,
  heatLaneNumber,
  isLaneValid,
  laneBounds,
  laneBoundsExcluding,
  laneCenter,
  lanePointTargets,
  laneAngle,
  laneStyle,
  liveFirstLane,
  layoutLanes,
  newLaneElement,
  parseLayout,
  pixelPoint,
  rotateLane,
  scaleElements,
  toEditorLayout,
  toFraction,
  toLayoutRequest,
  type EditorLayout,
} from '@/lib/layout/lanes';

const FRAME = {
  width: DEFAULT_FRAME_WIDTH,
  height: DEFAULT_FRAME_HEIGHT,
};

/**
 * Returns a layout of the given number of lanes in pixels of the default reference resolution.
 * Lane n has the number n and spans x 480 to 1440 and y 100 + 60n to 150 + 60n.
 */
function editorLayout(laneCount: number): EditorLayout {
  return {
    name: faker.lorem.word(),
    description: null,
    frame: {
      ...FRAME,
    },
    elements: Array.from({ length: laneCount }, (_, index) =>
      newLaneElement(index + 1, {
        minX: 480,
        minY: 160 + 60 * index,
        maxX: 1440,
        maxY: 210 + 60 * index,
      }),
    ),
  };
}

describe('toFraction', () => {
  it('rounds a share to six decimal places', () => {
    const fraction = toFraction(0.1234567);

    expect(fraction).toBe(0.123457);
  });

  it.each([
    {
      value: -0.2,
      expected: 0,
    },
    {
      value: 1.3,
      expected: 1,
    },
  ])('keeps the share $value within 0 and 1', ({ value, expected }) => {
    const fraction = toFraction(value);

    expect(fraction).toBe(expected);
  });
});

describe('toEditorLayout', () => {
  it('converts the fractions into pixels of the reference resolution', () => {
    const stored = toLayoutRequest(editorLayout(2));

    const layout = toEditorLayout(stored);

    expect(layout.elements[0]?.[CornerKey.TopLeft]).toEqual({
      x: 480,
      y: 160,
    });
    expect(layout.elements[1]?.[CornerKey.BottomRight]).toEqual({
      x: 1440,
      y: 270,
    });
  });

  it('round-trips through toLayoutRequest', () => {
    const stored = createLayout(faker.lorem.word(), 3);

    const layout = toEditorLayout(stored);

    expect(toLayoutRequest(layout)).toEqual(stored);
  });
});

describe('toLayoutRequest', () => {
  it('stores the corners as fractions rounded to six decimal places', () => {
    const layout = editorLayout(1);
    layout.elements[0]![CornerKey.TopLeft] = pixelPoint(100, 1000);

    const request = toLayoutRequest(layout);

    expect(request.elements[0]?.[CornerKey.TopLeft]).toEqual({
      x: 0.052083,
      y: 0.925926,
    });
  });
});

describe('scaleElements', () => {
  it('keeps the relative position of the lanes for another resolution', () => {
    const layout = editorLayout(1);

    scaleElements(layout.elements, FRAME, {
      width: 1280,
      height: 720,
    });

    expect(layout.elements[0]?.[CornerKey.TopLeft]).toEqual({
      x: 320,
      y: 106.67,
    });
    expect(layout.elements[0]?.[CornerKey.BottomRight]).toEqual({
      x: 960,
      y: 140,
    });
  });
});

describe('createLayout', () => {
  it('uses the default reference resolution and text size', () => {
    const layout = createLayout(faker.lorem.word(), 2);

    expect(layout.frame).toEqual({
      width: DEFAULT_FRAME_WIDTH,
      height: DEFAULT_FRAME_HEIGHT,
    });
    expect(layout.elements.map((element) => element.lane?.textSize)).toEqual([
      DEFAULT_TEXT_SIZE,
      DEFAULT_TEXT_SIZE,
    ]);
  });

  it('stacks numbered lanes in the middle half of the image as fractions', () => {
    const layout = createLayout(faker.lorem.word(), 2);

    expect(layout.elements.map((element) => element.lane?.number)).toEqual([1, 2]);
    expect(layout.elements[0]?.[CornerKey.TopLeft]).toEqual({
      x: 0.25,
      y: 0.1,
    });
    expect(layout.elements[1]?.[CornerKey.BottomRight]).toEqual({
      x: 0.75,
      y: 0.9,
    });
  });

  it('keeps the default gap between the lanes', () => {
    const layout = toEditorLayout(createLayout(faker.lorem.word(), 2));

    const gap =
      layout.elements[1]![CornerKey.TopLeft].y - layout.elements[0]![CornerKey.BottomLeft].y;
    const height =
      layout.elements[0]![CornerKey.BottomLeft].y - layout.elements[0]![CornerKey.TopLeft].y;

    expect(gap / height).toBeCloseTo(DEFAULT_LANE_GAP / 100, 2);
  });
});

describe('layoutLanes', () => {
  it('returns the lanes ordered by their number', () => {
    const layout = editorLayout(3);
    layout.elements[0]!.lane!.number = 3;
    layout.elements[2]!.lane!.number = 1;

    const lanes = layoutLanes(layout.elements);

    expect(lanes.map((lane) => lane.lane?.number)).toEqual([1, 2, 3]);
  });
});

describe('heatLaneNumber', () => {
  it.each([
    {
      number: 1,
      firstLane: 1,
      expected: 1,
    },
    {
      number: 8,
      firstLane: 1,
      expected: 8,
    },
    {
      number: 1,
      firstLane: 0,
      expected: 0,
    },
    {
      number: 8,
      firstLane: 0,
      expected: 7,
    },
  ])(
    'maps lane $number of the layout to its heat lane from first lane $firstLane',
    ({ number, firstLane, expected }) => {
      const lane = heatLaneNumber(number, firstLane);

      expect(lane).toBe(expected);
    },
  );
});

describe('liveFirstLane', () => {
  const heat: LiveHeat = {
    event: 1,
    phase: 0,
    phaseName: '',
    heat: 1,
    heatCount: 1,
    lapCount: 2,
    name: '',
    status: 'load',
    firstLane: 0,
    lanes: {},
  };

  it('returns the first lane of a loaded heat', () => {
    const firstLane = liveFirstLane(heat);

    expect(firstLane).toBe(0);
  });

  it.each<{ name: string; state: LiveHeat | null }>([
    {
      name: 'without a live heat',
      state: null,
    },
    {
      name: 'before the first frame',
      state: {
        ...heat,
        status: '',
      },
    },
  ])('falls back to the default $name', ({ state }) => {
    const firstLane = liveFirstLane(state);

    expect(firstLane).toBe(DEFAULT_FIRST_LANE);
  });
});

describe('clampCoordinate', () => {
  it('rounds a coordinate to whole pixels', () => {
    const coordinate = clampCoordinate(12.6, 1920);

    expect(coordinate).toBe(13);
  });

  it.each([
    {
      value: -4,
      expected: 0,
    },
    {
      value: 2000,
      expected: 1920,
    },
  ])('keeps the coordinate $value within the frame', ({ value, expected }) => {
    const coordinate = clampCoordinate(value, 1920);

    expect(coordinate).toBe(expected);
  });
});

describe('rotateLane', () => {
  it('turns the corners clockwise around the center', () => {
    const lane = newLaneElement(1, {
      minX: 860,
      minY: 160,
      maxX: 1060,
      maxY: 210,
    });

    rotateLane(lane, structuredClone(lane), laneCenter(lane), 90, FRAME);

    expect(lane[CornerKey.TopLeft]).toEqual({
      x: 985,
      y: 85,
    });
    expect(lane[CornerKey.TopRight]).toEqual({
      x: 985,
      y: 285,
    });
  });
});

describe('laneAngle', () => {
  it('returns the angle of the top edge, clockwise from the horizontal', () => {
    const lane = editorLayout(1).elements[0]!;
    lane[CornerKey.TopRight] = pixelPoint(
      lane[CornerKey.TopLeft].x + 100,
      lane[CornerKey.TopLeft].y + 100,
    );

    expect(laneAngle(lane)).toBeCloseTo(45);
  });
});

describe('isLaneValid', () => {
  it('accepts a lane that can be projected', () => {
    const lane = editorLayout(1).elements[0]!;

    const valid = isLaneValid(lane);

    expect(valid).toBe(true);
  });

  it('rejects a lane that cannot be projected', () => {
    const lane = editorLayout(1).elements[0]!;
    lane[CornerKey.TopLeft] = pixelPoint(1500, 200);

    const valid = isLaneValid(lane);

    expect(valid).toBe(false);
  });
});

describe('laneCenter', () => {
  it('averages the corners', () => {
    const lane = editorLayout(1).elements[0]!;

    const center = laneCenter(lane);

    expect(center).toEqual({
      x: 960,
      y: 185,
    });
  });
});

describe('laneStyle', () => {
  it('projects the content box onto the lane', () => {
    const lane = editorLayout(1).elements[0]!;

    const style = laneStyle(lane);

    expect(style.width).toBe(`${LANE_CONTENT_WIDTH}px`);
    expect(style.height).toBe(`${LANE_CONTENT_HEIGHT}px`);
    expect(style.transformOrigin).toBe('0 0');
    expect(style.transform).toMatch(/^matrix3d\(/);
  });

  it('hides a lane that cannot be projected', () => {
    const lane = editorLayout(1).elements[0]!;
    lane[CornerKey.TopLeft] = pixelPoint(1500, 200);

    const style = laneStyle(lane);

    expect(style).toEqual({
      display: 'none',
    });
  });
});

describe('laneBounds', () => {
  it('spans every corner of the lane', () => {
    const lane = editorLayout(1).elements[0]!;
    lane[CornerKey.BottomLeft] = pixelPoint(400, 300);

    const bounds = laneBounds(lane);

    expect(bounds).toEqual({
      minX: 400,
      maxX: 1440,
      minY: 160,
      maxY: 300,
    });
  });
});

describe('lanePointTargets', () => {
  it('collects the corners and edges of the other lanes and the image border', () => {
    const lanes = editorLayout(2).elements;

    const targets = lanePointTargets(lanes, new Set([lanes[1]!.id]), FRAME);

    expect(targets.corners).toHaveLength(4);
    expect(targets.edges).toHaveLength(8);
    expect(targets.corners).toContainEqual(lanes[0]![CornerKey.BottomRight]);
  });
});

describe('laneBoundsExcluding', () => {
  it('returns the bounds of the other lanes', () => {
    const lanes = editorLayout(2).elements;

    const bounds = laneBoundsExcluding(lanes, new Set([lanes[1]!.id]));

    expect(bounds).toEqual([laneBounds(lanes[0]!)]);
  });
});

describe('alignLanes', () => {
  /** Places the first and the last lane so they span a square outline. */
  function squarePool(laneCount: number) {
    const layout = editorLayout(laneCount);
    const first = layout.elements[0]!;
    const last = layout.elements[laneCount - 1]!;
    first[CornerKey.TopLeft] = pixelPoint(100, 100);
    first[CornerKey.TopRight] = pixelPoint(1100, 100);
    last[CornerKey.BottomRight] = pixelPoint(1100, 1100);
    last[CornerKey.BottomLeft] = pixelPoint(100, 1100);
    return layout;
  }

  it('distributes rectangular lanes evenly with gaps of a share of the lane height', () => {
    const layout = squarePool(3);

    const aligned = alignLanes(
      layout.elements,
      {
        width: 2000,
        height: 2000,
      },
      25,
    );

    expect(aligned).toBe(true);
    // 1 / (3 + 2 * 0.25) = 0.2857 per lane, a quarter of it per gap
    expect(layout.elements[1]?.[CornerKey.TopLeft]).toEqual({
      x: 100,
      y: 457,
    });
    expect(layout.elements[1]?.[CornerKey.BottomRight]).toEqual({
      x: 1100,
      y: 743,
    });
  });

  it('distributes lanes numbered from the bottom of the image upward', () => {
    const layout = squarePool(3);
    const [top, , bottom] = layout.elements;
    top!.lane!.number = 3;
    bottom!.lane!.number = 1;

    const aligned = alignLanes(
      layout.elements,
      {
        width: 2000,
        height: 2000,
      },
      25,
    );

    expect(aligned).toBe(true);
    expect(layout.elements[1]?.[CornerKey.TopLeft]).toEqual({
      x: 100,
      y: 457,
    });
    expect(layout.elements[2]?.[CornerKey.BottomRight]).toEqual({
      x: 1100,
      y: 1100,
    });
  });

  it('lets the lanes touch without a gap', () => {
    const layout = squarePool(3);

    const aligned = alignLanes(
      layout.elements,
      {
        width: 2000,
        height: 2000,
      },
      0,
    );

    expect(aligned).toBe(true);
    expect(layout.elements[0]?.[CornerKey.BottomLeft].y).toBe(433);
    expect(layout.elements[1]?.[CornerKey.TopLeft].y).toBe(433);
    expect(layout.elements[1]?.[CornerKey.BottomLeft].y).toBe(767);
    expect(layout.elements[2]?.[CornerKey.TopLeft].y).toBe(767);
  });

  it('keeps the default gap small relative to the outline for a full set of lanes', () => {
    const layout = squarePool(8);

    const aligned = alignLanes(
      layout.elements,
      {
        width: 2000,
        height: 2000,
      },
      DEFAULT_LANE_GAP,
    );

    expect(aligned).toBe(true);
    // A fixed gap of 0.02 of the outline leaves (1 - 0.14) / 8 = 0.1075 per lane
    expect(layout.elements[1]?.[CornerKey.TopLeft].y).toBe(228);
    expect(layout.elements[7]?.[CornerKey.TopLeft].y).toBeCloseTo(992.5, -0.5);
  });

  it('keeps the aligned lanes within the frame', () => {
    const layout = editorLayout(3);
    layout.elements[2]![CornerKey.BottomRight] = pixelPoint(1920, 1080);
    layout.elements[2]![CornerKey.BottomLeft] = pixelPoint(0, 1080);

    const aligned = alignLanes(
      layout.elements,
      {
        width: 1000,
        height: 500,
      },
      DEFAULT_LANE_GAP,
    );

    expect(aligned).toBe(true);
    for (const lane of layout.elements) {
      expect(lane[CornerKey.BottomRight].x).toBeLessThanOrEqual(1920);
    }
    expect(layout.elements[1]![CornerKey.BottomRight].y).toBeLessThanOrEqual(500);
  });

  it('keeps locked lanes in place', () => {
    const layout = editorLayout(3);
    const locked = structuredClone(layout.elements[1]!);
    layout.elements[1]!.locked = true;

    alignLanes(layout.elements, FRAME, DEFAULT_LANE_GAP);

    expect(layout.elements[1]?.[CornerKey.TopLeft]).toEqual(locked[CornerKey.TopLeft]);
  });

  it('rejects an outline that is not a valid quad', () => {
    const layout = editorLayout(3);
    const before = structuredClone(layout.elements[1]!);
    layout.elements[2]![CornerKey.BottomRight] = pixelPoint(100, 50);

    const aligned = alignLanes(layout.elements, FRAME, DEFAULT_LANE_GAP);

    expect(aligned).toBe(false);
    expect(layout.elements[1]).toEqual(before);
  });
});

describe('parseLayout', () => {
  const layout: LayoutResponse = createLayout(faker.lorem.word(), 1);
  const lane = layout.elements[0]!;

  /** Returns the JSON of the layout with its lane changed. */
  function withLane(change: Record<string, unknown>): string {
    return JSON.stringify({
      ...layout,
      elements: [
        {
          ...lane,
          ...change,
        },
      ],
    });
  }

  it('returns an exported layout', () => {
    const exported = createLayout(faker.lorem.word(), 2);

    const parsed = parseLayout(JSON.stringify(exported));

    expect(parsed).toEqual(exported);
  });

  it('clamps fractions slightly outside of the image', () => {
    const json = withLane({
      tl: {
        x: -0.0004,
        y: 1.0004,
      },
    });

    const parsed = parseLayout(json);

    expect(parsed?.elements[0]?.[CornerKey.TopLeft]).toEqual({
      x: 0,
      y: 1,
    });
  });

  it('gives an element without an ID a new one', () => {
    const json = withLane({
      id: '',
    });

    const parsed = parseLayout(json);

    expect(parsed?.elements[0]?.id).toMatch(/^[0-9a-f]{16}$/);
  });

  it.each([
    {
      name: 'content that is not JSON',
      json: 'not json',
    },
    {
      name: 'content that is not a layout',
      json: '{"name":"layout"}',
    },
    {
      name: 'a layout without elements',
      json: JSON.stringify({
        ...layout,
        elements: [],
      }),
    },
    {
      name: 'an element of an unknown kind',
      json: withLane({
        kind: 'timer',
      }),
    },
    {
      name: 'a lane without its data',
      json: withLane({
        lane: undefined,
      }),
    },
    {
      name: 'an empty frame',
      json: JSON.stringify({
        ...layout,
        frame: {
          width: 0,
          height: 1080,
        },
      }),
    },
    {
      name: 'a corner without both coordinates',
      json: withLane({
        tl: {
          x: 1,
        },
      }),
    },
    {
      name: 'a layout with pixel coordinates',
      json: withLane({
        tl: {
          x: 480,
          y: 160,
        },
      }),
    },
  ])('rejects $name', ({ json }) => {
    const parsed = parseLayout(json);

    expect(parsed).toBeNull();
  });
});
