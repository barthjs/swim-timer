import type { LayoutFormatRequest, LayoutNameFormat, LayoutTextCase } from '@/api/types/layout';
import { formatName, fullName, lastFirstName } from '@/lib/live/names';

/**
 * Formats a time in milliseconds by the format of a layout: the seconds with the digits after them,
 * with the minutes from one minute on or always, and the hours from one hour on.
 * The digits after the seconds are cut off like a timing device does, and a negative time counts as 0.
 */
export function formatTime(
  ms: number,
  format: Pick<LayoutFormatRequest, 'minutes' | 'decimals' | 'decimalSeparator'>,
): string {
  const divisor = format.decimals === 1 ? 100 : 10;
  const fraction = Math.floor((Math.max(0, ms) % 1000) / divisor);
  const totalSeconds = Math.floor(Math.max(0, ms) / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const separator = format.decimalSeparator === 'comma' ? ',' : '.';
  const tail = `${separator}${fraction.toString().padStart(format.decimals, '0')}`;
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}${tail}`;
  }
  if (minutes > 0 || format.minutes === 'always') {
    return `${minutes}:${pad(seconds)}${tail}`;
  }
  return `${seconds}${tail}`;
}

/** Writes the name of a competitor in a format of a layout. */
export function formatCompetitor(
  firstName: string,
  lastName: string,
  format: LayoutNameFormat,
): string {
  if (format === 'short') return formatName(firstName, lastName);
  if (format === 'lastFirst') return lastFirstName(firstName, lastName);
  return fullName(firstName, lastName);
}

/** Changes the letters of a text to capitals or small letters, or leaves them. */
export function applyCase(text: string, textCase: LayoutTextCase): string {
  if (textCase === 'upper') return text.toLocaleUpperCase();
  if (textCase === 'lower') return text.toLocaleLowerCase();
  return text;
}

/** Writes a number with two digits. */
function pad(value: number): string {
  return value.toString().padStart(2, '0');
}
