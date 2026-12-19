/** Common output ratios (images and video). */
const RATIOS: [string, number][] = [['1:1', 1], ['4:5', 4 / 5], ['5:4', 5 / 4], ['3:4', 3 / 4], ['4:3', 4 / 3], ['2:3', 2 / 3], ['3:2', 3 / 2], ['9:16', 9 / 16], ['16:9', 16 / 9], ['9:21', 9 / 21], ['21:9', 21 / 9]];
/** The real ratio of a file: the nearest common one (within 2%), else the pixels decide. */
export function ratioLabel(w: number, h: number) {
  const r = w / h;
  const [name, v] = RATIOS.reduce((a, b) => (Math.abs(b[1] - r) < Math.abs(a[1] - r) ? b : a));
  if (Math.abs(v - r) / v <= 0.02) return name;
  return r >= 1 ? `${r.toFixed(2)}:1` : `1:${(1 / r).toFixed(2)}`;
}
