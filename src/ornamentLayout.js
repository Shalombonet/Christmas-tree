const rowCounts = [4, 6, 7, 8, 9, 10, 10, 10, 10, 10];
const rowSpans = [24, 40, 48, 56, 62, 70, 76, 76, 74, 68];

export function layoutOrnament(index) {
  let row = 0;
  let slot = Math.max(0, index);
  while (row < rowCounts.length - 1 && slot >= rowCounts[row]) {
    slot -= rowCounts[row];
    row += 1;
  }
  const count = rowCounts[row];
  const x = count === 1 ? 50 : 50 + (slot / (count - 1) - 0.5) * rowSpans[row];
  return { x, y: 16 + row * 7.6 };
}
