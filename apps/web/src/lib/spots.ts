/** Where the spaces are on the board, and where pieces stand on them. The sizes are those of board.css. */

// The grid: a margin of plain paper, then corners 1.45 spaces deep. GO sits bottom right and play runs clockwise.
const DEEP = 1.45;
const TOTAL = 9 + DEEP * 2;
const PAD = 0.9;
/** The width of a space, in percent of the board. */
const WIDE = (100 - PAD * 2) / TOTAL;
const at = (k: number): number => PAD + (k === 0 ? DEEP / 2 : k === 10 ? TOTAL - DEEP / 2 : DEEP + k - 0.5) * WIDE;
export const cellOf = (i: number): { col: number; row: number } => (i <= 10 ? { col: 10 - i, row: 10 } : i <= 20 ? { col: 0, row: 20 - i } : i <= 30 ? { col: i - 20, row: 0 } : { col: 10, row: i - 30 });
type Edge = 'b' | 'l' | 't' | 'r';
export const sideOf = (i: number): Edge => (i < 10 ? 'b' : i < 20 ? 'l' : i < 30 ? 't' : 'r');

/** Part of a space: its middle, seen from the middle of the space, and its size, all in widths of a space. */
interface Box { x: number; y: number; w: number; h: number }

/** Where pieces stand: between the name and the price, and on the price before they would stand on the name. */
function paperOf(i: number, n: number, small: boolean): Box {
  if (i % 10 === 0) return small ? { x: 0, y: 0.32, w: 1.36, h: 0.72 } : { x: 0, y: 0.38, w: 1.36, h: 0.62 };
  const side = sideOf(i);
  // A small board has no names (see board.css), so all the paper beside the band is free.
  if (small) return side === 'b' || side === 't' ? { x: 0, y: side === 'b' ? 0.3 : -0.3, w: 1, h: 0.84 } : { x: side === 'l' ? -0.3 : 0.3, y: 0, w: 0.84, h: 1 };
  if (side === 'b') return n < 3 ? { x: 0, y: 0.29, w: 1, h: 0.44 } : { x: 0, y: 0.39, w: 1, h: 0.64 };
  if (side === 't') return n < 3 ? { x: 0, y: -0.02, w: 1, h: 0.42 } : { x: 0, y: 0.08, w: 1, h: 0.62 };
  const b = n < 2 ? { x: 0.18, y: 0.23, w: 0.45, h: 0.45 } : n < 4 ? { x: -0.15, y: 0.24, w: 1.12, h: 0.45 } : { x: -0.15, y: 0.09, w: 1.12, h: 0.75 };
  return side === 'l' ? b : { ...b, x: -b.x };
}
/** Visitors to the Jail walk round it: up the outside first, then along the bottom. Closer together when all eight are there. */
const roundJail = (k: number, n: number): { x: number; y: number; step: number } => {
  const each = n > 7 ? 4 : 3;
  const step = 1.1 / each;
  return k <= each ? { x: -0.5, y: 0.5 - k * step, step } : { x: -0.5 + (k - each) * step, y: 0.5, step };
};
/** Those who are locked up stand inside, below the word Jail. */
const INSIDE: Box = { x: 0.22, y: -0.08, w: 0.96, h: 0.66 };

/** Where piece `k` of the `n` on a space stands, in percent of the board, and how large, compared with a piece on its own. */
export function spot(i: number, k: number, n: number, jailed = false, small = false): { x: number; y: number; scale: number } {
  const { col, row } = cellOf(i);
  const full = small ? 0.64 : 0.424; // the size of a piece in board.css, in widths of a space
  const put = (x: number, y: number, size: number) => ({ x: at(col) + x * WIDE, y: at(row) + y * WIDE, scale: size / full });
  if (i === 10 && !jailed) {
    const { x, y, step } = roundJail(k, n);
    return put(x, y, Math.min(small ? 0.46 : 0.36, step * 1.2));
  }
  const box = jailed ? INSIDE : paperOf(i, n, small);
  // As many columns as lets the pieces be largest.
  let size = 0;
  let across = 1;
  for (let c = 1; c <= n; c++) {
    const d = Math.min(full, box.w / c, box.h / Math.ceil(n / c));
    if (d > size + 0.001) [size, across] = [d, c];
  }
  const rows = Math.ceil(n / across);
  const r = Math.floor(k / across);
  const here = r < rows - 1 ? across : n - across * (rows - 1);
  return put(box.x + ((k % across) - (here - 1) / 2) * Math.min(box.w / across, size * 1.06), box.y + (r - (rows - 1) / 2) * Math.min(box.h / rows, size * 1.06), size * (n > 1 ? 0.95 : 1));
}
