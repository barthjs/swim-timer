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
export type LayoutElementKind = 'lane';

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

export type LayoutLaneRequest = {
  // Counts the lanes of the layout from 1 without gaps, the overlay starts at the first lane of the heat
  number: number;
  // The height of the text in percent of the height of the lane
  textSize: number;
  textAnchor: TextAnchor;
};

/**
 * One element of a layout, a quad of four corners in the output image.
 * Exactly the data of its kind is set.
 */
export type LayoutElementRequest = Record<CornerKey, LayoutPointRequest> & {
  id: string;
  kind: LayoutElementKind;
  name: string;
  // Keeps the element in place in the editor, the overlay ignores it
  locked: boolean;
  lane?: LayoutLaneRequest;
};

/** A layout to create or replace. The name has to match the name in the path. */
export type LayoutSaveRequest = {
  name: string;
  description: string | null;
  // The reference resolution of the output image. It sets the aspect ratio the editor draws the layout in
  // and the pixels it shows, while the elements are stored as fractions.
  frame: LayoutFrameRequest;
  elements: LayoutElementRequest[];
};

export type LayoutPointResponse = LayoutPointRequest;

export type LayoutFrameResponse = LayoutFrameRequest;

export type LayoutLaneResponse = LayoutLaneRequest;

export type LayoutElementResponse = LayoutElementRequest;

export type LayoutResponse = LayoutSaveRequest;
