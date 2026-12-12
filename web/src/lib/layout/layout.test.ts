import { describe, expect, it } from 'vitest';
import { faker } from '@faker-js/faker';

import { CornerKey } from '@/api/types/layout';
import { pixelPoint } from '@/lib/layout/lanes';
import {
  DEFAULT_FRAME_HEIGHT,
  DEFAULT_FRAME_WIDTH,
  DEFAULT_PALETTE,
  createLayout,
  defaultFormat,
  isBoxKind,
  parseLayout,
  toEditorLayout,
  toLayoutRequest,
  type NewLayoutOptions,
} from '@/lib/layout/layout';
import { newTextElement } from '@/lib/layout/layoutElements';

/** Returns the options of a new layout of the given number of lanes in the default reference resolution. */
function options(laneCount: number): NewLayoutOptions {
  return {
    laneCount,
    frame: {
      width: DEFAULT_FRAME_WIDTH,
      height: DEFAULT_FRAME_HEIGHT,
    },
    locale: 'en',
    font: faker.lorem.word(),
    recordBadge: faker.lorem.word(),
  };
}

describe('defaultFormat', () => {
  it.each([
    {
      locale: 'en',
      expected: 'point',
    },
    {
      locale: 'de',
      expected: 'comma',
    },
  ])('writes the decimals after a $expected in $locale', ({ locale, expected }) => {
    const format = defaultFormat(locale);

    expect(format.decimalSeparator).toBe(expected);
  });
});

describe('isBoxKind', () => {
  it.each([
    {
      kind: 'text',
      expected: true,
    },
    {
      kind: 'group',
      expected: true,
    },
    {
      kind: 'lane',
      expected: false,
    },
    {
      kind: 'timer',
      expected: false,
    },
  ])('reports $expected for $kind', ({ kind, expected }) => {
    expect(isBoxKind(kind)).toBe(expected);
  });
});

describe('toEditorLayout', () => {
  it('converts the corners of the lanes into pixels and keeps the boxes as fractions', () => {
    const stored = createLayout(faker.lorem.word(), options(2));
    const text = newTextElement(faker.lorem.word());
    stored.elements.push(text);

    const layout = toEditorLayout(stored);

    expect(layout.lanes[0]?.[CornerKey.TopLeft]).toEqual({
      x: 480,
      y: 108,
    });
    expect(layout.elements).toEqual([text]);
  });

  it('round-trips through toLayoutRequest', () => {
    const stored = createLayout(faker.lorem.word(), options(3));

    const layout = toEditorLayout(stored);

    expect(toLayoutRequest(layout)).toEqual(stored);
  });
});

describe('toLayoutRequest', () => {
  it('stores the corners as fractions rounded to six decimal places', () => {
    const layout = toEditorLayout(createLayout(faker.lorem.word(), options(1)));
    layout.lanes[0]![CornerKey.TopLeft] = pixelPoint(100, 1000);

    const request = toLayoutRequest(layout);

    expect(request.lanes[0]?.[CornerKey.TopLeft]).toEqual({
      x: 0.052083,
      y: 0.925926,
    });
  });
});

describe('createLayout', () => {
  it('starts with the default palette, a transparent background, and lanes in the font', () => {
    const created = options(2);

    const layout = createLayout(faker.lorem.word(), created);

    expect(layout.palette).toEqual(DEFAULT_PALETTE);
    expect(layout.background.enabled).toBe(false);
    expect(layout.lanes.map((lane) => lane.lane.number)).toEqual([1, 2]);
    expect(layout.lanes.map((lane) => lane.lane.style.font)).toEqual([created.font, created.font]);
    expect(layout.lanes[1]?.lane.recordBadge).toBe(created.recordBadge);
    expect(layout.elements).toEqual([]);
  });

  it('starts without lanes', () => {
    const layout = createLayout(faker.lorem.word(), options(0));

    expect(layout.lanes).toEqual([]);
  });
});

describe('parseLayout', () => {
  const layout = createLayout(faker.lorem.word(), options(1));
  const lane = layout.lanes[0]!;

  /** Returns the JSON of the layout with its lane changed. */
  function withLane(change: Record<string, unknown>): string {
    return JSON.stringify({
      ...layout,
      lanes: [
        {
          ...lane,
          ...change,
        },
      ],
    });
  }

  it('returns an exported layout', () => {
    const exported = createLayout(faker.lorem.word(), options(2));
    exported.elements.push(newTextElement(faker.lorem.word()));

    const parsed = parseLayout(JSON.stringify(exported), 'en');

    expect(parsed).toEqual(exported);
  });

  it('takes the palette, the format, and the background of a new layout where the file lacks them', () => {
    const json = JSON.stringify({
      ...layout,
      palette: undefined,
      format: undefined,
      background: undefined,
    });

    const parsed = parseLayout(json, 'de');

    expect(parsed?.palette).toEqual(DEFAULT_PALETTE);
    expect(parsed?.format).toEqual(defaultFormat('de'));
    expect(parsed?.background.enabled).toBe(false);
  });

  it('clamps fractions slightly outside of the image', () => {
    const json = withLane({
      tl: {
        x: -0.0004,
        y: 1.0004,
      },
    });

    const parsed = parseLayout(json, 'en');

    expect(parsed?.lanes[0]?.[CornerKey.TopLeft]).toEqual({
      x: 0,
      y: 1,
    });
  });

  it('gives a lane without an ID a new one', () => {
    const json = withLane({
      id: '',
    });

    const parsed = parseLayout(json, 'en');

    expect(parsed?.lanes[0]?.id).toMatch(/^[0-9a-f]{16}$/);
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
      name: 'a layout without a list of elements',
      json: JSON.stringify({
        ...layout,
        elements: undefined,
      }),
    },
    {
      name: 'a lane of another kind',
      json: withLane({
        kind: 'text',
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
    const parsed = parseLayout(json, 'en');

    expect(parsed).toBeNull();
  });
});
