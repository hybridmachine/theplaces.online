/**
 * The empty board: which squares each piece reaches from each square. Squares are numbered as in `board.ts`.
 *
 * A set of squares is two 32-bit halves, a1–h4 then a5–h8, because that is as wide as a bitwise operator goes. A table of
 * sets holds the halves for `at` at `at * 2` and `at * 2 + 1`.
 */
const onBoard = (file: number, rank: number) => file >= 0 && file < 8 && rank >= 0 && rank < 8;
const steps = (offsets: readonly number[][]) => Array.from({length: 64}, (_, from) => offsets
  .map(([df, dr]) => [(from & 7) + df, (from >> 3) + dr]).filter(([f, r]) => onBoard(f, r)).map(([f, r]) => f + r * 8));

// Directions 0–3 run along ranks and files, 4–7 along diagonals.
const DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
/** Per square, the squares in each direction, nearest first. */
export const RAYS = Array.from({length: 64}, (_, from) => DIRECTIONS.map(([df, dr]) => {
  const ray: number[] = [];
  for (let f = (from & 7) + df, r = (from >> 3) + dr; onBoard(f, r); f += df, r += dr) ray.push(f + r * 8);
  return ray;
}));

export const half = (at: number, upper: 0 | 1) => at >> 5 === upper ? 1 << at : 0;
/** A table of sets, one from each list of squares. */
export const sets = (lists: readonly (readonly number[])[]) => Int32Array.from({length: lists.length * 2}, (_, index) =>
  lists[index >> 1].reduce((set, at) => set | half(at, index & 1 ? 1 : 0), 0));
/** The lowest square of a half that isn't empty, 0–31. */
export const lowest = (set: number) => 31 - Math.clz32(set & -set);

export const KNIGHT_SET = sets(steps([[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]));
export const KING_SET = sets(steps(DIRECTIONS));
/** Indexed by side: the squares a pawn of that side attacks. */
export const PAWN_SET = [sets(steps([[-1, 1], [1, 1]])), sets(steps([[-1, -1], [1, -1]]))];
export const STRAIGHT_SET = sets(RAYS.map(rays => rays.slice(0, 4).flat()));
export const DIAGONAL_SET = sets(RAYS.map(rays => rays.slice(4).flat()));

const between: number[][] = Array.from({length: 4096}, () => []);
/** `ALIGNED[a * 64 + b]`: a and b share a rank, file or diagonal. */
export const ALIGNED = new Uint8Array(4096);
RAYS.forEach((rays, from) => rays.forEach(ray => ray.forEach((to, index) => {
  ALIGNED[from * 64 + to] = 1;
  between[from * 64 + to] = ray.slice(0, index);
})));
/** A table of sets by `a * 64 + b`: the squares strictly between two aligned squares. */
export const BETWEEN_SET = sets(between);

/** How many squares are in a set. */
export const countOf = (set0: number, set1: number) => {
  set0 -= set0 >>> 1 & 0x55555555;
  set1 -= set1 >>> 1 & 0x55555555;
  set0 = (set0 & 0x33333333) + (set0 >>> 2 & 0x33333333) + (set1 & 0x33333333) + (set1 >>> 2 & 0x33333333);
  set0 = (set0 & 0x0f0f0f0f) + (set0 >>> 4 & 0x0f0f0f0f);
  return Math.imul(set0, 0x01010101) >>> 24;
};
