import type { TextMeasure } from '@/lib/editor/textLayout';

// The size characters are measured at, large enough that rounding of the browser does not matter
const MEASURE_SIZE_PX = 100;

/** Loads a font file under a family name for the page and resolves once the browser can draw with it. */
export async function loadFontFace(family: string, url: string): Promise<void> {
  const face = new FontFace(family, `url("${url}")`);
  await face.load();
  document.fonts.add(face);
}

/**
 * Returns a measure of a loaded font family that sums the advances of single characters at a font size of 1,
 * leaving out kerning and ligatures like textLayout expects, or null without a canvas.
 */
export function characterMeasure(family: string): TextMeasure | null {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return null;
  context.font = `${MEASURE_SIZE_PX}px "${family}"`;

  const advances = new Map<string, number>();
  return (text) => {
    let width = 0;
    for (const character of text) {
      let advance = advances.get(character);
      if (advance === undefined) {
        advance = context.measureText(character).width / MEASURE_SIZE_PX;
        advances.set(character, advance);
      }
      width += advance;
    }
    return width;
  };
}
