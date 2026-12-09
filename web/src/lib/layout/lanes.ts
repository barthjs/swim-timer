import type { LiveHeat } from '@/api/types/live';
import {
  CornerKey,
  type Fraction,
  type LayoutElementKind,
  type LayoutElementResponse,
  type LayoutLaneRequest,
  type LayoutPointResponse,
  type LayoutResponse,
  type LayoutSaveRequest,
  TextAnchor,
} from '@/api/types/layout';
import { newElementId } from '@/lib/editor/elements';
import { pointsBounds, rotatePoint, type Bounds, type Point } from '@/lib/editor/geometry';
import type { ElementKind } from '@/lib/editor/kinds';
import { rowCells } from '@/lib/editor/placement';
import type { Sequence } from '@/lib/editor/sequence';
import type { PointTargets, Segment } from '@/lib/editor/snap';
import type { FrameSize } from '@/lib/layout/frame';
import {
  isConvexClockwise,
  mapPoint,
  squareToQuad,
  toMatrix3d,
  type Quad,
} from '@/lib/layout/homography';
import { isRecord } from '@/lib/types/guards';

/**
 * Below this absolute determinant, squareToQuad drops the perspective.
 * A valid quad, which every caller checks first with isConvexClockwise, always stays far above it.
 */
const MIN_DETERMINANT = 0.0001;

/** The share of the image the lanes of a new layout fill, centered horizontally and with a margin above and below. */
const NEW_LANES_WIDTH = 0.5;
const NEW_LANES_MARGIN = 0.1;

/**
 * Decimal places of a stored fraction. A millionth stays below a hundredth of a pixel
 * up to a reference resolution of 10000 pixels.
 */
const FRACTION_DIGITS = 6;

/** Decimal places of a pixel coordinate in the editor, which hides the rounding of the stored fractions. */
const PIXEL_DIGITS = 2;

/** How far an imported fraction may lie outside 0 to 1 to be clamped instead of rejected. */
const FRACTION_TOLERANCE = 0.001;

export const CORNERS = Object.values(CornerKey);

/** The reference resolution of a new layout, the usual size of a browser source. */
export const DEFAULT_FRAME_WIDTH = 1920;
export const DEFAULT_FRAME_HEIGHT = 1080;

/** The range the backend accepts for the reference resolution of a layout. */
export const DIMENSION_MIN = 1;
export const DIMENSION_MAX = 100000;

/** The text size of a new lane and the range the backend accepts, in percent of the lane height. */
export const DEFAULT_TEXT_SIZE = 64;
export const TEXT_SIZE_MIN = 10;
export const TEXT_SIZE_MAX = 100;

/**
 * The gap between the lanes that distributing them keeps until another one is entered, and the range of the field,
 * in percent of the lane height. 19 percent gives the lanes of an 8-lane pool a gap of about 2 percent of the pool height.
 */
export const DEFAULT_LANE_GAP = 19;
export const LANE_GAP_MIN = 0;
export const LANE_GAP_MAX = 100;

/**
 * The size of the content box every lane shares before the projection adds its perspective,
 * large enough that the text stays sharp where the projection enlarges it.
 */
export const LANE_CONTENT_WIDTH = 2000;
export const LANE_CONTENT_HEIGHT = 200;

/**
 * The maximum lengths the backend accepts for the name and the description of a layout.
 * The name is the file name of the layout, and 60 characters keep it within the file name limit in any script.
 */
export const LAYOUT_NAME_MAX = 60;
export const LAYOUT_DESCRIPTION_MAX = 1000;

/** The lowest lane number of the pool while no heat is known. */
export const DEFAULT_FIRST_LANE = 1;

/**
 * The kinds of elements of a layout. A lane is a quad whose corners follow the perspective of the camera,
 * and a layout holds one lane at least and ten at most, as many as a timing device reports.
 */
export const LAYOUT_KINDS: Record<LayoutElementKind, ElementKind> = {
  lane: {
    shape: 'quad',
    transforms: ['resize', 'rotate', 'distort'],
    groupable: false,
    count: {
      min: 1,
      max: 10,
      per: 'document',
    },
    icon: 'i-lucide-rectangle-horizontal',
  },
};

/** The numbers of the lanes, which count from 1 over the layout. */
export const LANE_SEQUENCE: Sequence<{ lane?: LayoutLaneRequest }> = {
  get: (element) => element.lane?.number ?? 0,
  set: (element, number) => {
    if (element.lane) element.lane.number = number;
  },
};

declare const pixelBrand: unique symbol;

/** A position in pixels of a frame. The brand keeps it apart from the stored fractions. */
export type PixelPoint = Point & { readonly [pixelBrand]: true };

/** The corners of a lane in any coordinate space, for geometry that only reads them. */
export type LaneCorners = Record<CornerKey, Point>;

/** An element with its corners in pixels of a frame. */
export type PixelElement = Omit<LayoutElementResponse, CornerKey> & Record<CornerKey, PixelPoint>;

/**
 * A layout as the editor edits it, with the elements in pixels of the reference resolution.
 * Only toLayoutRequest turns it back into fractions.
 */
export type EditorLayout = Omit<LayoutResponse, 'elements'> & {
  elements: PixelElement[];
};

/** Rounds a value to the given number of decimal places. */
export function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** Keeps a share within 0 to 1 and rounds it to the precision a layout stores. */
export function toFraction(value: number): Fraction {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- the brand marks a share that was clamped and rounded here
  return roundTo(Math.min(1, Math.max(0, value)), FRACTION_DIGITS) as Fraction;
}

/** Creates a position in pixels of a frame. */
export function pixelPoint(x: number, y: number): PixelPoint {
  const point: Point = {
    x,
    y,
  };
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- the brand marks a position created as pixels
  return point as PixelPoint;
}

/** Converts a stored element into pixels of a frame of the given size. */
export function toPixelElement(element: LayoutElementResponse, frame: FrameSize): PixelElement {
  return {
    ...element,
    ...mapCorners((corner) =>
      pixelPoint(
        roundTo(element[corner].x * frame.width, PIXEL_DIGITS),
        roundTo(element[corner].y * frame.height, PIXEL_DIGITS),
      ),
    ),
  };
}

/** Converts an element in pixels of a frame into the fractions a layout stores. */
export function toFractionElement(element: PixelElement, frame: FrameSize): LayoutElementResponse {
  return {
    ...element,
    ...mapCorners((corner) => ({
      x: toFraction(element[corner].x / frame.width),
      y: toFraction(element[corner].y / frame.height),
    })),
  };
}

/** Creates the four corners of a lane from the point of each corner. */
function mapCorners<P>(point: (corner: CornerKey) => P): Record<CornerKey, P> {
  return {
    [CornerKey.TopLeft]: point(CornerKey.TopLeft),
    [CornerKey.TopRight]: point(CornerKey.TopRight),
    [CornerKey.BottomRight]: point(CornerKey.BottomRight),
    [CornerKey.BottomLeft]: point(CornerKey.BottomLeft),
  };
}

/** Opens a stored layout in pixels of its reference resolution. */
export function toEditorLayout(layout: LayoutResponse): EditorLayout {
  return {
    ...layout,
    elements: layout.elements.map((element) => toPixelElement(element, layout.frame)),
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
    elements: layout.elements.map((element) => toFractionElement(element, layout.frame)),
  };
}

/** Returns the reference resolution of a layout. */
export function frameOf(layout: Pick<LayoutResponse, 'frame'>): FrameSize {
  return {
    width: layout.frame.width,
    height: layout.frame.height,
  };
}

/**
 * Moves every corner from a frame of one size to the same relative position in a frame of another size,
 * so the elements keep their place in the image when the reference resolution changes.
 */
export function scaleElements(elements: PixelElement[], from: FrameSize, to: FrameSize): void {
  const scaleX = to.width / from.width;
  const scaleY = to.height / from.height;
  for (const element of elements) {
    for (const corner of CORNERS) {
      element[corner].x = roundTo(element[corner].x * scaleX, PIXEL_DIGITS);
      element[corner].y = roundTo(element[corner].y * scaleY, PIXEL_DIGITS);
    }
  }
}

/** Returns a new lane with the given number on the rectangle of bounds, with the default text. */
export function newLaneElement(number: number, bounds: Bounds): PixelElement {
  return {
    id: newElementId(),
    kind: 'lane',
    name: '',
    locked: false,
    [CornerKey.TopLeft]: pixelPoint(bounds.minX, bounds.minY),
    [CornerKey.TopRight]: pixelPoint(bounds.maxX, bounds.minY),
    [CornerKey.BottomRight]: pixelPoint(bounds.maxX, bounds.maxY),
    [CornerKey.BottomLeft]: pixelPoint(bounds.minX, bounds.maxY),
    lane: {
      number,
      textSize: DEFAULT_TEXT_SIZE,
      textAnchor: TextAnchor.Left,
    },
  };
}

/**
 * Returns count rectangular lanes numbered from 1, stacked in the middle half of a frame with the default gap,
 * so a new layout starts with evenly spaced lanes.
 */
export function stackedLanes(count: number, frame: FrameSize): PixelElement[] {
  const area = {
    minX: (frame.width * (1 - NEW_LANES_WIDTH)) / 2,
    maxX: (frame.width * (1 + NEW_LANES_WIDTH)) / 2,
    minY: frame.height * NEW_LANES_MARGIN,
    maxY: frame.height * (1 - NEW_LANES_MARGIN),
  };
  // n lanes and n - 1 gaps of DEFAULT_LANE_GAP percent of a lane fill the area
  const gapFactor = DEFAULT_LANE_GAP / 100;
  const laneHeight = (area.maxY - area.minY) / (count + (count - 1) * gapFactor);
  return rowCells(count, area, laneHeight * gapFactor).map((cell, index) =>
    newLaneElement(index + 1, {
      minX: Math.round(cell.minX),
      minY: Math.round(cell.minY),
      maxX: Math.round(cell.maxX),
      maxY: Math.round(cell.maxY),
    }),
  );
}

/** Builds a layout with the given reference resolution and number of lanes, see stackedLanes. */
export function createLayout(
  name: string,
  laneCount: number,
  frame: FrameSize = {
    width: DEFAULT_FRAME_WIDTH,
    height: DEFAULT_FRAME_HEIGHT,
  },
): LayoutResponse {
  return toLayoutRequest({
    name,
    description: null,
    frame: {
      ...frame,
    },
    elements: stackedLanes(laneCount, frame),
  });
}

/** Returns the lanes of a layout, ordered by their number. */
export function layoutLanes<T extends { lane?: LayoutLaneRequest }>(elements: T[]): T[] {
  return elements
    .filter((element) => element.lane !== undefined)
    .sort((a, b) => LANE_SEQUENCE.get(a) - LANE_SEQUENCE.get(b));
}

/**
 * Returns the lane of the heat a lane of a layout shows.
 * The lanes of a layout count from 1, the lanes of the heat from firstLane.
 */
export function heatLaneNumber(number: number, firstLane: number): number {
  return firstLane + number - 1;
}

/**
 * Returns the lowest lane number of the pool from the live heat.
 * Before the first frame, the live heat carries no meet data, so the default applies.
 */
export function liveFirstLane(state: LiveHeat | null): number {
  if (!state?.status) return DEFAULT_FIRST_LANE;
  return state.firstLane;
}

/**
 * Keeps a pixel coordinate within a frame of the given length and rounds it to a whole pixel,
 * since a layout can only store positions inside the image.
 */
export function clampCoordinate(value: number, length: number): number {
  return Math.min(length, Math.max(0, Math.round(value)));
}

/** Keeps both coordinates of a point within a frame, see clampCoordinate. */
export function clampPoint(point: Point, frame: FrameSize): Point {
  return {
    x: clampCoordinate(point.x, frame.width),
    y: clampCoordinate(point.y, frame.height),
  };
}

/**
 * Sets every corner of a lane to the corresponding corner of from,
 * moved by dx and dy and kept within the frame.
 */
export function translateLane(
  lane: PixelElement,
  from: LaneCorners,
  dx: number,
  dy: number,
  frame: FrameSize,
): void {
  for (const corner of CORNERS) {
    lane[corner].x = clampCoordinate(from[corner].x + dx, frame.width);
    lane[corner].y = clampCoordinate(from[corner].y + dy, frame.height);
  }
}

/**
 * Sets every corner of a lane to the corresponding corner of from, turned clockwise by degrees around center
 * and kept within the frame. A lane stores only its corners, so turning it changes them and nothing else.
 */
export function rotateLane(
  lane: PixelElement,
  from: LaneCorners,
  center: Point,
  degrees: number,
  frame: FrameSize,
): void {
  for (const corner of CORNERS) {
    const turned = rotatePoint(from[corner], center, degrees);
    lane[corner].x = clampCoordinate(turned.x, frame.width);
    lane[corner].y = clampCoordinate(turned.y, frame.height);
  }
}

/**
 * Returns the angle of the top edge of a lane in degrees, clockwise from the horizontal,
 * which the editor shows as the rotation of the lane.
 */
export function laneAngle(lane: LaneCorners): number {
  const start = lane[CornerKey.TopLeft];
  const end = lane[CornerKey.TopRight];
  return (Math.atan2(end.y - start.y, end.x - start.x) * 180) / Math.PI;
}

/** Returns the corners of a lane as a quad. */
export function laneQuad(lane: LaneCorners): Quad {
  return {
    topLeft: lane[CornerKey.TopLeft],
    topRight: lane[CornerKey.TopRight],
    bottomRight: lane[CornerKey.BottomRight],
    bottomLeft: lane[CornerKey.BottomLeft],
  };
}

/** Reports whether a lane can be projected, see isConvexClockwise. */
export function isLaneValid(lane: LaneCorners): boolean {
  return isConvexClockwise(laneQuad(lane));
}

/** Returns the average of the four corners, where the editor labels a lane. */
export function laneCenter(lane: LaneCorners): Point {
  let x = 0;
  let y = 0;
  for (const corner of CORNERS) {
    x += lane[corner].x;
    y += lane[corner].y;
  }
  return {
    x: x / CORNERS.length,
    y: y / CORNERS.length,
  };
}

/**
 * Positions the content box of a lane onto the lane in the space of its corners, hiding a lane that cannot be projected.
 */
export function laneStyle(lane: LaneCorners): Record<string, string> {
  if (!isLaneValid(lane)) {
    return {
      display: 'none',
    };
  }

  const width = LANE_CONTENT_WIDTH;
  const height = LANE_CONTENT_HEIGHT;
  const { homography } = squareToQuad(laneQuad(lane), MIN_DETERMINANT);
  return {
    position: 'absolute',
    top: '0',
    left: '0',
    width: `${width}px`,
    height: `${height}px`,
    transformOrigin: '0 0',
    transform: toMatrix3d(homography, width, height),
  };
}

/** Returns the axis-aligned bounds of a lane, which the selection and the alignment work with. */
export function laneBounds(lane: LaneCorners): Bounds {
  return pointsBounds(CORNERS.map((corner) => lane[corner]));
}

/**
 * Collects the corners and edges of every lane except the excluded ones,
 * plus the edges of the image, so a corner can be placed against its neighbors and the image border.
 */
export function lanePointTargets(
  elements: PixelElement[],
  excluded: ReadonlySet<string>,
  frame: FrameSize,
): PointTargets {
  const corners: Point[] = [];
  const edges: Segment[] = [];

  for (const lane of elements) {
    if (excluded.has(lane.id)) continue;

    for (let i = 0; i < CORNERS.length; i++) {
      const start = lane[CORNERS[i]!];
      const end = lane[CORNERS[(i + 1) % CORNERS.length]!];
      corners.push(start);
      edges.push([start, end]);
    }
  }

  const topLeft = {
    x: 0,
    y: 0,
  };
  const topRight = {
    x: frame.width,
    y: 0,
  };
  const bottomRight = {
    x: frame.width,
    y: frame.height,
  };
  const bottomLeft = {
    x: 0,
    y: frame.height,
  };
  edges.push(
    [topLeft, topRight],
    [topRight, bottomRight],
    [bottomRight, bottomLeft],
    [bottomLeft, topLeft],
  );

  return {
    corners,
    edges,
  };
}

/** Returns the bounds of every lane except the excluded ones, which edges align with. */
export function laneBoundsExcluding(
  elements: PixelElement[],
  excluded: ReadonlySet<string>,
): Bounds[] {
  return elements.filter((element) => !excluded.has(element.id)).map(laneBounds);
}

/**
 * Distributes the unlocked lanes between the first and the last lane by number
 * with a gap of laneGap percent of a lane height, and reports whether the two span a valid outline.
 * The outline runs from the top of the upper one to the bottom of the lower one,
 * so lane 1 may lie at the top or at the bottom of the image.
 */
export function alignLanes(elements: PixelElement[], frame: FrameSize, laneGap: number): boolean {
  // Following the perspective of the outline keeps the proportions of the lanes in an oblique view
  const byNumber = layoutLanes(elements);
  if (byNumber.length === 0) return false;

  // Numbered upward, the outline of lane 1 to the last lane stands upside down, so the reverse order spans it
  const order = [byNumber, [...byNumber].reverse()].find((candidate) =>
    isConvexClockwise(outline(candidate)),
  );
  if (!order) return false;
  const pool = outline(order);

  const { homography } = squareToQuad(pool, MIN_DETERMINANT);

  // n lanes and n - 1 gaps of laneGap percent of a lane fill the pool height
  const count = order.length;
  const gapFactor = laneGap / 100;
  const laneRatio = 1 / (count + (count - 1) * gapFactor);
  const gapRatio = laneRatio * gapFactor;

  order.forEach((lane, index) => {
    if (lane.locked) return;

    const top = index * (laneRatio + gapRatio);
    const bottom = top + laneRatio;

    movePoint(lane[CornerKey.TopLeft], clampPoint(mapPoint(homography, 0, top), frame));
    movePoint(lane[CornerKey.TopRight], clampPoint(mapPoint(homography, 1, top), frame));
    movePoint(lane[CornerKey.BottomLeft], clampPoint(mapPoint(homography, 0, bottom), frame));
    movePoint(lane[CornerKey.BottomRight], clampPoint(mapPoint(homography, 1, bottom), frame));
  });

  return true;
}

/** Returns the quad from the top edge of the first of at least one lane to the bottom edge of the last one. */
function outline(lanes: PixelElement[]): Quad {
  const first = lanes[0]!;
  const last = lanes.at(-1)!;
  return {
    topLeft: {
      ...first[CornerKey.TopLeft],
    },
    topRight: {
      ...first[CornerKey.TopRight],
    },
    bottomRight: {
      ...last[CornerKey.BottomRight],
    },
    bottomLeft: {
      ...last[CornerKey.BottomLeft],
    },
  };
}

/** Sets a point to the position of another one, keeping its coordinate space. */
function movePoint(point: PixelPoint, to: Point): void {
  point.x = to.x;
  point.y = to.y;
}

/** Formats the corners of a lane as the points attribute of an SVG polygon. */
export function polygonPoints(lane: LaneCorners): string {
  const order: CornerKey[] = [
    CornerKey.TopLeft,
    CornerKey.TopRight,
    CornerKey.BottomRight,
    CornerKey.BottomLeft,
  ];
  return order.map((corner) => pointString(lane[corner])).join(' ');
}

/** Formats a point as a coordinate pair of an SVG polygon. */
function pointString(point: Point): string {
  return `${point.x},${point.y}`;
}

/**
 * Reads a layout from the JSON of an exported layout file, checking only the shape the editor needs, or returns null.
 * The server checks every other rule when the layout is saved.
 */
export function parseLayout(json: string): LayoutResponse | null {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return null;
  }

  if (!isRecord(value) || !isRecord(value.frame) || !Array.isArray(value.elements)) return null;
  if (!isDimension(value.frame.width) || !isDimension(value.frame.height)) return null;

  const elements = parseElements(value.elements);
  if (!elements) return null;

  return {
    name: typeof value.name === 'string' ? value.name : '',
    description: typeof value.description === 'string' ? value.description : null,
    frame: {
      width: value.frame.width,
      height: value.frame.height,
    },
    elements,
  };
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

/** Reports whether a value is a whole percentage the field of the lane gap accepts. */
export function isLaneGap(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= LANE_GAP_MIN &&
    value <= LANE_GAP_MAX
  );
}

/** Reads the elements of a layout file. It returns null if there are none or one of them is no lane. */
function parseElements(values: unknown[]): LayoutElementResponse[] | null {
  if (values.length === 0) return null;

  const elements: LayoutElementResponse[] = [];
  for (const value of values) {
    if (!isRecord(value) || value.kind !== 'lane' || !isRecord(value.lane)) return null;

    const topLeft = parsePoint(value[CornerKey.TopLeft]);
    const topRight = parsePoint(value[CornerKey.TopRight]);
    const bottomRight = parsePoint(value[CornerKey.BottomRight]);
    const bottomLeft = parsePoint(value[CornerKey.BottomLeft]);
    const { number, textSize, textAnchor } = value.lane;
    if (!topLeft || !topRight || !bottomRight || !bottomLeft) return null;
    if (typeof number !== 'number' || typeof textSize !== 'number') return null;

    elements.push({
      id: typeof value.id === 'string' && value.id ? value.id : newElementId(),
      kind: 'lane',
      name: typeof value.name === 'string' ? value.name : '',
      locked: value.locked === true,
      [CornerKey.TopLeft]: topLeft,
      [CornerKey.TopRight]: topRight,
      [CornerKey.BottomRight]: bottomRight,
      [CornerKey.BottomLeft]: bottomLeft,
      lane: {
        number,
        textSize,
        textAnchor: textAnchor === TextAnchor.Right ? TextAnchor.Right : TextAnchor.Left,
      },
    });
  }
  return elements;
}

/** Reads a corner of an element of a layout file. It returns null for a missing or invalid one. */
function parsePoint(value: unknown): LayoutPointResponse | null {
  if (!isRecord(value)) return null;
  const x = parseFraction(value.x);
  const y = parseFraction(value.y);
  if (x === null || y === null) return null;
  return {
    x,
    y,
  };
}

/**
 * Reads a coordinate of a layout file. Values within the tolerance around 0 to 1 are clamped,
 * as rounding in other tools may leave them, every other value is rejected with null.
 */
function parseFraction(value: unknown): Fraction | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (value < -FRACTION_TOLERANCE || value > 1 + FRACTION_TOLERANCE) return null;
  return toFraction(value);
}
