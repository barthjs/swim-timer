import type {
  LayoutBackgroundRequest,
  LayoutBoxKind,
  LayoutDetailResponse,
  LayoutElementKind,
  LayoutFormatRequest,
  LayoutPaletteRequest,
  LayoutSaveRequest,
  LayoutStyleRequest,
  LayoutTextCase,
  LayoutTextAlignX,
} from '@/api/types/layout';
import type { ElementKind } from '@/lib/editor/kinds';
import type { FrameSize } from '@/lib/layout/frame';
import {
  parseLanes,
  stackedLanes,
  toFractionElement,
  toPixelElement,
  type PixelElement,
} from '@/lib/layout/lanes';
import { isRecord } from '@/lib/types/guards';

/** The reference resolution of a new layout, the usual size of a browser source. */
export const DEFAULT_FRAME_WIDTH = 1920;
export const DEFAULT_FRAME_HEIGHT = 1080;

/** The range the backend accepts for the reference resolution of a layout. */
export const DIMENSION_MIN = 1;
export const DIMENSION_MAX = 100000;

/**
 * The maximum lengths the backend accepts for the texts of a layout, and the most elements in a list.
 * The name is the file name of the layout, and 60 characters keep it within the file name limit in any script.
 */
export const LAYOUT_LIMITS = {
  name: 60,
  description: 1000,
  elementName: 60,
  template: 1024,
  recordBadge: 60,
  elements: 50,
} as const;

/** The text size of a new widget and the range the backend accepts, in percent of the height of a row. */
export const DEFAULT_TEXT_SIZE = 60;
export const TEXT_SIZE_MIN = 10;
export const TEXT_SIZE_MAX = 100;

/** The largest radius of the corners of a row or a lane the backend accepts, in percent of the height of a row. */
export const ROW_CORNER_RADIUS_MAX = 50;

/** The cases of letters a text or a widget can show, with the icons of their buttons. */
export const TEXT_CASES: readonly {
  value: LayoutTextCase;
  icon: string;
}[] = [
  {
    value: 'none',
    icon: 'i-lucide-case-sensitive',
  },
  {
    value: 'upper',
    icon: 'i-lucide-case-upper',
  },
  {
    value: 'lower',
    icon: 'i-lucide-case-lower',
  },
];

/** The places of the line of a heading or a lane row in its box, with the icons of their buttons. */
export const LINE_ALIGNMENTS: readonly {
  value: LayoutTextAlignX;
  icon: string;
}[] = [
  {
    value: 'left',
    icon: 'i-lucide-align-left',
  },
  {
    value: 'center',
    icon: 'i-lucide-align-center',
  },
  {
    value: 'right',
    icon: 'i-lucide-align-right',
  },
];

/** The colors of a new layout, a blue and a yellow on dark rows for a video. */
export const DEFAULT_PALETTE: LayoutPaletteRequest = {
  primary: '#155dfd',
  accent: '#ffba02',
  text: '#ffffff',
  ink: '#0f172b',
  surface: '#0f172af2',
  row: '#1e3a8ab3',
};

/** The background of a new layout, transparent over the video. */
export const DEFAULT_BACKGROUND: LayoutBackgroundRequest = {
  enabled: false,
  color: '#000000',
  opacity: 1,
};

/**
 * The kinds of elements of a layout. A lane is a quad whose corners follow the perspective of the camera,
 * and a layout holds at most ten lanes, as many as a timing device reports. The other kinds are boxes.
 */
export const LAYOUT_KINDS: Record<LayoutElementKind, ElementKind> = {
  lane: {
    shape: 'quad',
    transforms: ['resize', 'rotate', 'distort'],
    groupable: false,
    count: {
      max: 10,
      per: 'document',
    },
    icon: 'i-lucide-rectangle-horizontal',
  },
  text: {
    shape: 'box',
    transforms: ['resize', 'rotate'],
    groupable: true,
    icon: 'i-lucide-type',
  },
  image: {
    shape: 'box',
    transforms: ['resize', 'rotate'],
    groupable: true,
    icon: 'i-lucide-image',
  },
  splits: {
    shape: 'box',
    transforms: ['resize', 'rotate'],
    groupable: true,
    icon: 'i-lucide-list-ordered',
  },
  startList: {
    shape: 'box',
    transforms: ['resize', 'rotate'],
    groupable: true,
    icon: 'i-lucide-list',
  },
  heading: {
    shape: 'box',
    transforms: ['resize', 'rotate'],
    groupable: true,
    icon: 'i-lucide-heading',
  },
  laneRow: {
    shape: 'box',
    transforms: ['resize', 'rotate'],
    groupable: true,
    icon: 'i-lucide-id-card',
  },
  group: {
    shape: 'box',
    transforms: ['resize'],
    groupable: true,
    icon: 'i-lucide-group',
  },
};

/**
 * A layout as the editor edits it, with the lanes in pixels of the reference resolution,
 * since their corners follow the perspective, and the elements in the fractions the layout stores.
 * Only toLayoutRequest turns the lanes back into fractions.
 */
export type EditorLayout = Omit<LayoutDetailResponse, 'lanes'> & {
  lanes: PixelElement[];
};

/** Returns the format of a new layout, with the decimal separator of the language of the interface. */
export function defaultFormat(locale: string): LayoutFormatRequest {
  return {
    minutes: 'auto',
    decimals: 2,
    decimalSeparator: locale === 'de' ? 'comma' : 'point',
    name: 'full',
  };
}

/** Returns the style of a new widget in font, in capitals, and in the colors of the palette. */
export function defaultStyle(font: string): LayoutStyleRequest {
  return {
    font,
    textSize: DEFAULT_TEXT_SIZE,
    textCase: 'upper',
    colors: {
      primary: '',
      accent: '',
      text: '',
      ink: '',
      surface: '',
      row: '',
    },
    cornerRadius: 0,
  };
}

/** Reports whether a kind of element has a box, as every kind but a lane has. */
export function isBoxKind(kind: string): kind is LayoutBoxKind {
  return kind in LAYOUT_KINDS && kind !== 'lane';
}

/** Opens a stored layout with its lanes in pixels of its reference resolution. */
export function toEditorLayout(layout: LayoutDetailResponse): EditorLayout {
  return {
    ...layout,
    lanes: layout.lanes.map((lane) => toPixelElement(lane, layout.frame)),
  };
}

/** Converts the layout of the editor back into the fractions the backend stores. */
export function toLayoutRequest(layout: EditorLayout): LayoutSaveRequest {
  return {
    name: layout.name,
    description: layout.description,
    frame: {
      ...layout.frame,
    },
    background: {
      ...layout.background,
    },
    palette: {
      ...layout.palette,
    },
    format: {
      ...layout.format,
    },
    lanes: layout.lanes.map((lane) => toFractionElement(lane, layout.frame)),
    elements: layout.elements,
  };
}

/** Returns the reference resolution of a layout. */
export function frameOf(layout: Pick<LayoutDetailResponse, 'frame'>): FrameSize {
  return {
    width: layout.frame.width,
    height: layout.frame.height,
  };
}

/** The data a new layout starts with besides its name and its resolution. */
export type NewLayoutOptions = {
  laneCount: number;
  frame: FrameSize;
  // The language of the interface, which sets the decimal separator
  locale: string;
  // The font of the lanes, empty for the default font of the browser
  font: string;
  // The text of the record badge of the lanes
  recordBadge: string;
};

/** Builds a layout with evenly spaced lanes, see stackedLanes, and no other element. */
export function createLayout(name: string, options: NewLayoutOptions): LayoutDetailResponse {
  return toLayoutRequest({
    name,
    description: null,
    frame: {
      ...options.frame,
    },
    background: {
      ...DEFAULT_BACKGROUND,
    },
    palette: {
      ...DEFAULT_PALETTE,
    },
    format: defaultFormat(options.locale),
    lanes: stackedLanes(
      options.laneCount,
      options.frame,
      defaultStyle(options.font),
      options.recordBadge,
    ),
    elements: [],
  });
}

/** Reports whether a value is a whole number of pixels the backend accepts as a size. */
export function isDimension(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= DIMENSION_MIN &&
    value <= DIMENSION_MAX
  );
}

/**
 * Reads a layout from the JSON of an exported layout file, or returns null for a file that holds none.
 * It checks the resolution and the corners of the lanes, which the editor computes with,
 * and takes the palette, the format, and the background from a new layout where the file lacks them.
 * The server checks every other rule when the layout is saved.
 */
export function parseLayout(json: string, locale: string): LayoutDetailResponse | null {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return null;
  }

  if (!isRecord(value) || !isRecord(value.frame)) return null;
  if (!isDimension(value.frame.width) || !isDimension(value.frame.height)) return null;
  if (!Array.isArray(value.lanes) || !Array.isArray(value.elements)) return null;

  const lanes = parseLanes(value.lanes);
  if (!lanes) return null;

  /* eslint-disable @typescript-eslint/no-unsafe-type-assertion -- the data stays as the file holds it, the server checks it on save */
  return {
    name: typeof value.name === 'string' ? value.name : '',
    description: typeof value.description === 'string' ? value.description : null,
    frame: {
      width: value.frame.width,
      height: value.frame.height,
    },
    background: isRecord(value.background)
      ? (value.background as LayoutBackgroundRequest)
      : {
          ...DEFAULT_BACKGROUND,
        },
    palette: isRecord(value.palette)
      ? (value.palette as LayoutPaletteRequest)
      : {
          ...DEFAULT_PALETTE,
        },
    format: isRecord(value.format) ? (value.format as LayoutFormatRequest) : defaultFormat(locale),
    lanes,
    elements: value.elements as LayoutDetailResponse['elements'],
  };
  /* eslint-enable @typescript-eslint/no-unsafe-type-assertion */
}
