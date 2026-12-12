export const TextAnchor = {
  Left: 'left',
  Right: 'right',
} as const;
export type TextAnchor = (typeof TextAnchor)[keyof typeof TextAnchor];

export const CornerKey = {
  TopLeft: 'tl',
  TopRight: 'tr',
  BottomRight: 'br',
  BottomLeft: 'bl',
} as const;
export type CornerKey = (typeof CornerKey)[keyof typeof CornerKey];

/** What a layout element shows. */
export type LayoutElementKind =
  'lane' | 'text' | 'image' | 'splits' | 'startList' | 'heading' | 'laneRow' | 'group';

/** The kinds of the elements above the lanes, which have a box. */
export type LayoutBoxKind = Exclude<LayoutElementKind, 'lane'>;

export type LayoutTextAlignX = 'left' | 'center' | 'right';

export type LayoutTextAlignY = 'top' | 'middle' | 'bottom';

export type LayoutTextCase = 'none' | 'upper' | 'lower';

export type LayoutImageFit = 'contain' | 'cover';

/** The state of the live heat in which an element appears. */
export type LayoutShow =
  | 'always'
  | 'heat'
  | 'beforeStart'
  | 'running'
  | 'notRunning'
  | 'finished'
  | 'official'
  | 'record'
  | 'recordNew'
  | 'recordEqualled';

/** How an element appears and disappears. */
export type LayoutAnimation =
  'none' | 'fade' | 'slideLeft' | 'slideRight' | 'slideUp' | 'slideDown' | 'fold';

export type LayoutMinutes = 'auto' | 'always';

export type LayoutDecimalSeparator = 'point' | 'comma';

export type LayoutNameFormat = 'full' | 'short' | 'lastFirst';

/** The roles of the colors of a palette. */
export type PaletteRole = 'primary' | 'accent' | 'text' | 'ink' | 'surface' | 'row';

declare const fractionBrand: unique symbol;

/**
 * A share of the width or height of the output image, from 0 to 1.
 * The brand keeps the stored fractions apart from pixel values, which are plain numbers.
 */
export type Fraction = number & { readonly [fractionBrand]: true };

/**
 * A position in the output image as fractions of its width and height,
 * from 0, 0 at the top left to 1, 1 at the bottom right.
 */
export type LayoutPointRequest = {
  x: Fraction;
  y: Fraction;
};

export type LayoutFrameRequest = {
  width: number;
  height: number;
};

export type LayoutBackgroundRequest = {
  enabled: boolean;
  // A color as #rrggbb or #rrggbbaa, or a role of the palette as $role
  color: string;
  // From 0 for transparent to 1 for opaque
  opacity: number;
};

/** The colors of a layout by their role, each as #rrggbb or #rrggbbaa. */
export type LayoutPaletteRequest = Record<PaletteRole, string>;

/** The colors a widget overrides, an empty role takes the color of the palette of the layout. */
export type LayoutColorsRequest = Record<PaletteRole, string>;

export type LayoutFormatRequest = {
  minutes: LayoutMinutes;
  // The digits after the seconds, 1 or 2
  decimals: number;
  decimalSeparator: LayoutDecimalSeparator;
  name: LayoutNameFormat;
};

export type LayoutVisibilityRequest = {
  show: LayoutShow;
  animation: LayoutAnimation;
};

export type LayoutStyleRequest = {
  // A font of the font list, an empty one shows the default font of the browser
  font: string;
  // The height of the text in percent of the height of a row
  textSize: number;
  textCase: LayoutTextCase;
  colors: LayoutColorsRequest;
  // Rounds the rows and the badges in percent of the height of a row
  cornerRadius: number;
};

export type LayoutLaneRequest = {
  // Counts the lanes of the layout from 1 without gaps, the overlay starts at the first lane of the heat
  number: number;
  textAnchor: TextAnchor;
  style: LayoutStyleRequest;
  recordBadge: string;
};

/** A lane of a layout, a quad of four corners in the output image. */
export type LayoutLaneElementRequest = Record<CornerKey, LayoutPointRequest> & {
  id: string;
  kind: 'lane';
  name: string;
  // Keeps the element in place in the editor, the overlay ignores it
  locked: boolean;
  visibility: LayoutVisibilityRequest;
  lane: LayoutLaneRequest;
};

export type LayoutTextRequest = {
  template: string;
  font: string;
  // A size in points of the reference resolution, which has 96 pixels per inch like CSS
  fontSizePt: number;
  // Shrinks the font until the text fits its box
  fitToBox: boolean;
  color: string;
  alignX: LayoutTextAlignX;
  alignY: LayoutTextAlignY;
  // The distance of two baselines as a multiple of the font size
  lineHeight: number;
  background: LayoutBackgroundRequest;
  textCase: LayoutTextCase;
  // Rounds the background in pixels of the reference resolution
  cornerRadius: number;
  // The lane the placeholders of a lane show when the address of the overlay names none
  lane: number;
};

export type LayoutImageRequest = {
  asset: string;
  fit: LayoutImageFit;
  opacity: number;
};

export type LayoutSplitsRequest = {
  style: LayoutStyleRequest;
  // The number of rows the box is divided into, the most times it shows at once
  rows: number;
  // The space between two rows in percent of the height of a row
  gap: number;
  // How many seconds a time stays
  durationS: number;
};

export type LayoutStartListRequest = {
  style: LayoutStyleRequest;
  // The number of rows the box is divided into, the most lanes it shows
  rows: number;
  // The space between two rows in percent of the height of a row
  gap: number;
  // Draws the event and the heat above the rows, at the height of a row
  showHeading: boolean;
  showBirthYear: boolean;
  showClub: boolean;
  recordBadge: string;
};

export type LayoutHeadingRequest = {
  // Takes its text size and its corners in percent of the height of the box
  style: LayoutStyleRequest;
  // Places the line in its box, which it does not leave
  align: LayoutTextAlignX;
  // Fills the width of the line in the surface color
  background: boolean;
  // Names the phase of a final after the name of the event
  showPhase: boolean;
};

export type LayoutLaneRowRequest = {
  // Takes its text size and its corners in percent of the height of the box
  style: LayoutStyleRequest;
  // Places the line in its box, which it does not leave
  align: LayoutTextAlignX;
  // The lane the row shows when the address of the overlay names none
  lane: number;
  showBirthYear: boolean;
  showClub: boolean;
};

export type LayoutGroupRequest = {
  children: LayoutElementRequest[];
};

/**
 * One element above the lanes. Its box is a fraction of the output image and turns clockwise around its center.
 * Exactly the data of its kind is set, and a group has no box of its own, since it spans its children.
 */
export type LayoutElementRequest = {
  id: string;
  kind: LayoutBoxKind;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotationDeg: number;
  // Keeps the element in place in the editor, the overlay ignores it
  locked: boolean;
  visibility: LayoutVisibilityRequest;
  text?: LayoutTextRequest;
  image?: LayoutImageRequest;
  splits?: LayoutSplitsRequest;
  startList?: LayoutStartListRequest;
  heading?: LayoutHeadingRequest;
  laneRow?: LayoutLaneRowRequest;
  group?: LayoutGroupRequest;
};

/** A layout to create or replace. The name has to match the name in the path. */
export type LayoutSaveRequest = {
  name: string;
  description: string | null;
  // The reference resolution of the output image. It sets the aspect ratio the editor draws the layout in
  // and the pixels it shows, while the elements are stored as fractions.
  frame: LayoutFrameRequest;
  background: LayoutBackgroundRequest;
  palette: LayoutPaletteRequest;
  format: LayoutFormatRequest;
  // Drawn below the elements, in the order of their numbers
  lanes: LayoutLaneElementRequest[];
  // In stacking order, the last one on top
  elements: LayoutElementRequest[];
};

export type LayoutFrameResponse = LayoutFrameRequest;

export type LayoutResponse = {
  name: string;
  description: string | null;
  frame: LayoutFrameResponse;
};

export type LayoutPointResponse = LayoutPointRequest;

export type LayoutLaneResponse = LayoutLaneRequest;

export type LayoutLaneElementResponse = LayoutLaneElementRequest;

export type LayoutElementResponse = LayoutElementRequest;

/** One layout with its lanes and elements, as the editor and the overlays load it. */
export type LayoutDetailResponse = LayoutSaveRequest;
