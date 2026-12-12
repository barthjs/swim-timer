import type { LayoutColorsRequest, LayoutPaletteRequest, PaletteRole } from '@/api/types/layout';

/** The roles of the colors of a palette in the order the editor shows them. */
export const PALETTE_ROLES: readonly PaletteRole[] = [
  'primary',
  'accent',
  'text',
  'ink',
  'surface',
  'row',
];

/** The prefix of a color that refers to a role of the palette, such as $accent. */
const ROLE_PREFIX = '$';

/** Returns the reference to a role of the palette, which a color of an element may hold. */
export function roleColor(role: PaletteRole): string {
  return `${ROLE_PREFIX}${role}`;
}

/** Returns the color a color of an element stands for, the color of the palette for a reference to a role. */
export function resolveColor(color: string, palette: LayoutPaletteRequest): string {
  if (!color.startsWith(ROLE_PREFIX)) return color;
  const role = color.slice(ROLE_PREFIX.length);
  return isPaletteRole(role) ? palette[role] : color;
}

/** Returns the colors of a widget, each from the widget where it sets one and from the palette otherwise. */
export function widgetColors(
  colors: LayoutColorsRequest,
  palette: LayoutPaletteRequest,
): LayoutPaletteRequest {
  const resolved = {
    ...palette,
  };
  for (const role of PALETTE_ROLES) {
    if (colors[role]) resolved[role] = resolveColor(colors[role], palette);
  }
  return resolved;
}

/** Returns the colors of a palette as the CSS variables the widgets read, such as --color-accent. */
export function colorVariables(colors: LayoutPaletteRequest): Record<string, string> {
  return Object.fromEntries(PALETTE_ROLES.map((role) => [`--color-${role}`, colors[role]]));
}

/**
 * Returns a color of the form #rrggbb or #rrggbbaa with its alpha multiplied by opacity as rgba,
 * which every browser of the overlays reads, or the color as it is for any other form.
 */
export function withOpacity(color: string, opacity: number): string {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})?$/i.exec(color);
  if (!match) return color;
  const [, red, green, blue, alpha] = match;
  const base = alpha === undefined ? 1 : Number.parseInt(alpha, 16) / 255;
  return `rgba(${Number.parseInt(red!, 16)}, ${Number.parseInt(green!, 16)}, ${Number.parseInt(blue!, 16)}, ${roundAlpha(base * opacity)})`;
}

/** Reports whether a value names a role of the palette. */
function isPaletteRole(value: string): value is PaletteRole {
  return (PALETTE_ROLES as readonly string[]).includes(value);
}

/** Rounds an alpha to three digits, enough for the 256 steps of a color. */
function roundAlpha(alpha: number): number {
  return Math.round(alpha * 1000) / 1000;
}
