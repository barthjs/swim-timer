import type {
  LayoutBoxKind,
  LayoutElementRequest,
  LayoutVisibilityRequest,
} from '@/api/types/layout';
import { newElementId } from '@/lib/editor/elements';
import { allowsTransform } from '@/lib/editor/kinds';
import { LAYOUT_KINDS, defaultStyle } from '@/lib/layout/layout';
import { roleColor } from '@/lib/overlay/colors';
import { placeholderToken } from '@/lib/overlay/data';

/** When a new element of a kind appears: a text or an image always, a list in the states it has data for. */
export const DEFAULT_VISIBILITY: Record<LayoutBoxKind, LayoutVisibilityRequest> = {
  text: {
    show: 'always',
    animation: 'none',
  },
  image: {
    show: 'always',
    animation: 'none',
  },
  splits: {
    show: 'heat',
    animation: 'none',
  },
  startList: {
    show: 'notRunning',
    animation: 'fade',
  },
  heading: {
    show: 'heat',
    animation: 'none',
  },
  laneRow: {
    show: 'heat',
    animation: 'slideRight',
  },
  group: {
    show: 'always',
    animation: 'none',
  },
};

/** The text size and the corners of a new heading in percent of its height. */
const HEADING_TEXT_SIZE = 43;
const HEADING_CORNER_RADIUS = 11;

/** The text size of a new lane row in percent of its height. */
const LANE_ROW_TEXT_SIZE = 63;

/** The size of a new text in points of the reference resolution. */
const NEW_TEXT_SIZE_PT = 24;

// The characters of a template a text without a name is labeled with
const TEXT_LABEL_LENGTH = 30;

/** Returns the children of a group, the way the tree functions of the editor read them. */
export function layoutChildren(element: LayoutElementRequest): LayoutElementRequest[] | undefined {
  return element.group?.children;
}

/** Reports whether an element turns with the handle of the selection frame. */
export function isRotatable(element: LayoutElementRequest): boolean {
  return allowsTransform(LAYOUT_KINDS[element.kind], 'rotate');
}

/**
 * Returns how an element is named in the layer list and the panels: its own name, or else the start of its text
 * with fill filling its placeholders, its image, or its kind. translate looks up the texts of the interface.
 */
export function elementLabel(
  element: LayoutElementRequest,
  translate: (key: string) => string,
  fill: (template: string) => string = (template) => template,
): string {
  if (element.name) return element.name;
  if (element.text) {
    const start = fill(element.text.template)
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, TEXT_LABEL_LENGTH);
    return start || translate('pages.editor.kind.text');
  }
  if (element.image) return element.image.asset;
  return translate(`pages.editor.kind.${element.kind}`);
}

/**
 * Returns a new text in a quarter of the width and a band of the height in the middle of the image,
 * with the name of the event in font and on a background of the surface color of the palette.
 * Its placeholders of a lane show lane 1 until the address of the overlay names another one.
 */
export function newTextElement(font: string): LayoutElementRequest {
  return {
    ...newBox('text', 0.375, 0.47, 0.25, 0.06),
    text: {
      template: placeholderToken('eventName'),
      font,
      fontSizePt: NEW_TEXT_SIZE_PT,
      fitToBox: true,
      color: roleColor('text'),
      alignX: 'center',
      alignY: 'middle',
      lineHeight: 1.2,
      background: {
        enabled: true,
        color: roleColor('surface'),
        opacity: 1,
      },
      textCase: 'none',
      cornerRadius: 0,
      lane: 1,
    },
  };
}

/** Returns a new image of an asset in the shape of the asset, a third of the image wide in its middle. */
export function newImageElement(
  asset: string,
  aspect: number,
  frameAspect: number,
): LayoutElementRequest {
  const w = 1 / 3;
  const h = Math.min(1, (w * frameAspect) / aspect);
  return {
    ...newBox('image', (1 - w) / 2, (1 - h) / 2, w, h),
    image: {
      asset,
      fit: 'contain',
      opacity: 1,
    },
  };
}

/** Returns a new list of the splits of eight rows at the top left of the image in font. */
export function newSplitsElement(font: string): LayoutElementRequest {
  return {
    ...newBox('splits', 0.05, 0.05, 0.4, 0.4),
    splits: {
      style: defaultStyle(font),
      rows: 8,
      gap: 20,
      durationS: 7,
    },
  };
}

/** Returns a new start list of ten rows in the middle of the image in font, with the text of its record badge. */
export function newStartListElement(font: string, recordBadge: string): LayoutElementRequest {
  return {
    ...newBox('startList', 0.125, 0.2, 0.75, 0.6),
    startList: {
      style: defaultStyle(font),
      rows: 10,
      gap: 20,
      showHeading: false,
      showBirthYear: true,
      showClub: true,
      recordBadge,
    },
  };
}

/**
 * Returns a new heading at the bottom left of the image in font,
 * with a background and its text size and corners as shares of its height.
 */
export function newHeadingElement(font: string): LayoutElementRequest {
  return {
    ...newBox('heading', 0.05, 0.9, 0.45, 0.05),
    heading: {
      style: {
        ...defaultStyle(font),
        textSize: HEADING_TEXT_SIZE,
        cornerRadius: HEADING_CORNER_RADIUS,
      },
      align: 'left',
      background: true,
      showPhase: false,
    },
  };
}

/**
 * Returns a new lane row of lane 1 at the bottom left of the image in font, with the year of birth and the club,
 * and its text size as a share of its height.
 */
export function newLaneRowElement(font: string): LayoutElementRequest {
  return {
    ...newBox('laneRow', 0.05, 0.9, 0.9, 0.045),
    laneRow: {
      style: {
        ...defaultStyle(font),
        textSize: LANE_ROW_TEXT_SIZE,
      },
      align: 'left',
      lane: 1,
      showBirthYear: true,
      showClub: true,
    },
  };
}

/** Returns a new group of children, which spans them and has no box of its own. */
export function newGroupElement(children: LayoutElementRequest[]): LayoutElementRequest {
  return {
    ...newBox('group', 0, 0, 0, 0),
    group: {
      children,
    },
  };
}

/** Returns the fields every element of a kind shares, with a new ID and the visibility of the kind. */
function newBox(
  kind: LayoutBoxKind,
  x: number,
  y: number,
  w: number,
  h: number,
): LayoutElementRequest {
  return {
    id: newElementId(),
    kind,
    name: '',
    x,
    y,
    w,
    h,
    rotationDeg: 0,
    locked: false,
    visibility: {
      ...DEFAULT_VISIBILITY[kind],
    },
  };
}
