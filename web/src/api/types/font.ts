export type FontResponse = {
  // The file name of an uploaded font, or "system:" and the PostScript name of a font of the operating system
  name: string;
  family: string;
  style: string;
  // A font of the operating system, which cannot be deleted
  system: boolean;
  // The font a new text or widget starts with
  default: boolean;
  // The extent above and below the baseline at a font size of 1, which places the lines of a text like the overlay
  ascent: number;
  descent: number;
};
