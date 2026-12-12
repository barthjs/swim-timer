import type { Bounds, Size } from '@/lib/editor/geometry';
import type { AxisTargets } from '@/lib/editor/snap';

/**
 * The margins of the safe areas of television as a share of the width and the height on each side,
 * after EBU R 95 for HD: actions stay within the action safe area, texts and graphics within the title safe area,
 * so a screen that crops the edges still shows them.
 */
export const SAFE_AREA_MARGINS = {
  action: 0.035,
  title: 0.05,
} as const;

/** The name of a safe area. */
export type SafeArea = keyof typeof SAFE_AREA_MARGINS;

/** The safe areas from the outer to the inner one. */
export const SAFE_AREAS: readonly SafeArea[] = ['action', 'title'];

/** Returns the bounds of a safe area of a frame. */
export function safeAreaBounds(frame: Size, area: SafeArea): Bounds {
  const margin = SAFE_AREA_MARGINS[area];
  return {
    minX: frame.width * margin,
    maxX: frame.width * (1 - margin),
    minY: frame.height * margin,
    maxY: frame.height * (1 - margin),
  };
}

/** Returns the edges of both safe areas of a frame, which items snap to while the safe areas show. */
export function safeAreaTargets(frame: Size): AxisTargets {
  const areas = SAFE_AREAS.map((area) => safeAreaBounds(frame, area));
  return {
    x: areas.flatMap((bounds) => [bounds.minX, bounds.maxX]),
    y: areas.flatMap((bounds) => [bounds.minY, bounds.maxY]),
  };
}
