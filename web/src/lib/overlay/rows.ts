/** The sizes of the rows of a list widget in pixels. */
export type RowMetrics = {
  rowHeight: number;
  gap: number;
  fontSize: number;
};

/**
 * Divides the height of a box into rows with a gap between two of them, both given as the number of rows
 * and the gap in percent of a row, and returns the size of the text as textSize percent of a row.
 */
export function rowMetrics(
  height: number,
  rows: number,
  gap: number,
  textSize: number,
): RowMetrics {
  const gapShare = gap / 100;
  const rowHeight = height / Math.max(1, rows + (rows - 1) * gapShare);
  return {
    rowHeight,
    gap: rowHeight * gapShare,
    fontSize: (rowHeight * textSize) / 100,
  };
}
