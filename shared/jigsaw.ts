import {isRecord} from './guards.ts';
export interface Piece {x: number; y: number; turn: number; group: number}
export interface PuzzleState {pieces: Piece[]; order: number[]}
export interface PuzzleView {x: number; y: number; scale: number}
interface Edge {sign: number; a: number; b: number; c: number; d: number; e: number}
// The rules of a 200-piece jigsaw on a fixed table. Pure: every function returns new state and leaves its input alone.
// Lengths are integers, 1/100 mm, from the table's far left corner: x runs right, y toward the sitter. turn is 0–3 clockwise quarter turns.
// State: {order: number[200] (bottom to top), pieces: {x, y, turn, group}[200]}. group is its smallest piece index.
export const CUT = 1, COLS = 20, ROWS = 10, COUNT = 200;
export const PIECE = [3000, 3375], TABLE = [120000, 66000], SNAP = 600, TILT = 7;
export const LID_CORNER = [26000, 17000];            // kept clear at the top right when tipping out
const SPACING = 3600, MARGIN = 2200;                 // between tipped-out centres, and from the edges
const DEPTH = 2850;                                  // scales the tab curve across its edge

// mulberry32: integer arithmetic only, so every browser draws the same numbers.
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = a + 0x6d2b79f5 >>> 0;
    let t = Math.imul(a ^ a >>> 15, a | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// The cut is saved work's shape: once released, neither these draws nor the curve below may change.
// across[row line][column] are the level edges and down[row][column line] the upright ones; the border is null.
export function cutEdges(seed: number) {
  const random = mulberry32(seed), sway = (range: number) => (random() - .5) * range;
  const edge = () => ({ sign: random() < .5 ? -1 : 1, a: sway(.08), b: sway(.1), c: sway(.08), d: sway(.08), e: sway(.08) });
  const grid = (rows: number, cols: number, inner: (row: number, col: number) => boolean) => Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => inner(r, c) ? edge() : null));
  const across = grid(ROWS + 1, COLS, r => r > 0 && r < ROWS);
  return { across, down: grid(ROWS, COLS + 1, (r, c) => c > 0 && c < COLS) };
}

// One edge as [along, across] bezier points, along running 0–1. A positive sign bulges toward +y or +x.
function curve(edge: Edge | null) {
  if (!edge) return [[0, 0], [1 / 3, 0], [2 / 3, 0], [1, 0]];
  const { sign, a, b, c, d, e } = edge, t = .1;
  return [[0, 0], [.2, a], [.5 + b + d, -t + c], [.5 - t + b, t + c], [.5 - 2 * t + b - d, 3 * t + c], [.5 + 2 * t + b - d, 3 * t + c],
    [.5 + t + b, t + c], [.5 + b + d, -t + c], [.8, e], [1, 0]].map(([l, w]) => [l, w * sign * DEPTH]);
}

// Bezier points about the piece's centre at turn 0: a start, then triples, clockwise from the far left corner.
export function outline(cut: ReturnType<typeof cutEdges>, index: number) {
  const col = index % COLS, row = Math.floor(index / COLS), [w, h] = PIECE;
  const level = (edge: Edge | null, y: number) => curve(edge).map(([l, s]) => [l * w - w / 2, y + s]);
  const upright = (edge: Edge | null, x: number) => curve(edge).map(([l, s]) => [x + s, l * h - h / 2]);
  const sides = [level(cut.across[row][col], -h / 2), upright(cut.down[row][col + 1], w / 2),
    level(cut.across[row + 1][col], h / 2).reverse(), upright(cut.down[row][col], -w / 2).reverse()];
  return [sides[0][0], ...sides.flatMap(side => side.slice(1))];
}

/** Scatters every piece face up, apart from the others and clear of the lid. The seed should be fresh for each tipping out. */
export function tipOut(seed: number) {
  const random = mulberry32(seed), pieces: Piece[] = [], order = Array.from({ length: COUNT }, (_, i) => i);
  const within = (length: number) => MARGIN + Math.floor(random() * (length - 2 * MARGIN + 1));
  while (pieces.length < COUNT) {
    const x = within(TABLE[0]), y = within(TABLE[1]);
    if (x > TABLE[0] - LID_CORNER[0] && y < LID_CORNER[1]) continue;
    if (pieces.some(p => (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y) < SPACING * SPACING)) continue;
    pieces.push({ x, y, turn: Math.floor(random() * 4), group: pieces.length });
  }
  for (let i = COUNT - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { order, pieces };
}

export function groupOf(state: {pieces: Piece[]}, index: number) {
  const { group } = state.pieces[index], members = [];
  for (let i = 0; i < state.pieces.length; i++) if (state.pieces[i].group === group) members.push(i);
  return members;
}

// Half the width and height of a cell at a quarter turn.
const halfCell = (turns: number) => turns % 2 ? [PIECE[1] / 2, PIECE[0] / 2] : [PIECE[0] / 2, PIECE[1] / 2];

// Moves a whole group by as much of [dx, dy] as the table allows, writing into `pieces`. A loose piece may hang over
// as far as its centre; every cell of a joined group stays on. With no movement it slides a strayed group back.
function keep(pieces: Piece[], members: readonly number[], dx = 0, dy = 0) {
  const [hx, hy] = members.length > 1 ? halfCell(pieces[members[0]].turn).map(Math.ceil) : [0, 0];
  let left = -Infinity, right = Infinity, far = -Infinity, near = Infinity;
  for (const i of members) {
    const { x, y } = pieces[i];
    left = Math.max(left, hx - x); right = Math.min(right, TABLE[0] - hx - x);
    far = Math.max(far, hy - y); near = Math.min(near, TABLE[1] - hy - y);
  }
  shift(pieces, members, Math.min(Math.max(dx, left), right), Math.min(Math.max(dy, far), near));
}
function shift(pieces: Piece[], members: readonly number[], dx: number, dy: number) {
  for (const i of members) pieces[i] = { ...pieces[i], x: pieces[i].x + dx, y: pieces[i].y + dy };
}

export function move(state: PuzzleState, index: number, dx: number, dy: number) {
  const pieces = state.pieces.slice();
  keep(pieces, groupOf(state, index), Math.round(dx), Math.round(dy));
  return { order: state.order, pieces };
}

/** direction is 1 (clockwise) or -1. The group turns about the held piece's centre, then slides back onto the table. */
export function turn(state: PuzzleState, index: number, direction: number) {
  const pieces = state.pieces.slice(), members = groupOf(state, index), { x, y } = pieces[index];
  for (const i of members) {
    const p = pieces[i];
    pieces[i] = { ...p, x: x - direction * (p.y - y), y: y + direction * (p.x - x), turn: (p.turn + direction + 4) % 4 };
  }
  keep(pieces, members);
  return { order: state.order, pieces };
}

function neighbours(index: number) {
  const col = index % COLS, list = [];
  if (col > 0) list.push(index - 1);
  if (col < COLS - 1) list.push(index + 1);
  if (index >= COLS) list.push(index - COLS);
  if (index < COUNT - COLS) list.push(index + COLS);
  return list;
}

// Where piece `to` belongs relative to piece `from`, both at this quarter turn.
function fit(from: number, to: number, turns: number) {
  let x = (to % COLS - from % COLS) * PIECE[0], y = (Math.floor(to / COLS) - Math.floor(from / COLS)) * PIECE[1];
  for (let n = 0; n < turns; n++) [x, y] = [-y, x];
  return [x, y];
}

// The closest true neighbour outside `held` that is within reach, with its distance from exact.
function nearest(pieces: Piece[], held: Set<number>) {
  let best = null;
  for (const i of held) for (const n of neighbours(i)) {
    const a = pieces[i], b = pieces[n];
    if (held.has(n) || a.turn !== b.turn) continue;
    const [x, y] = fit(i, n, a.turn), dx = b.x - a.x - x, dy = b.y - a.y - y, square = dx * dx + dy * dy;
    if (square <= SNAP * SNAP && (!best || square < best.square)) best = { index: n, dx, dy, square };
  }
  return best;
}

// The held group goes to its nearest matching neighbour; any further group then within reach comes to meet it.
// joined counts the neighbouring groups merged.
export function settle(state: PuzzleState, index: number) {
  const pieces = state.pieces.slice(), held = new Set(groupOf(state, index));
  let joined = 0, before;
  // The clamp can bring another neighbour within reach, so join and clamp again until a pass finds nothing.
  do {
    before = joined;
    for (let found; (found = nearest(pieces, held)); joined++) {
      const others = groupOf({ pieces }, found.index);
      if (joined) shift(pieces, others, -found.dx, -found.dy);
      else shift(pieces, [...held], found.dx, found.dy);
      for (const i of others) held.add(i);
    }
    if (joined > before) keep(pieces, [...held]);
  } while (joined > before);
  if (!joined) return { state, joined };
  const members = [...held], group = Math.min(...members);
  for (const i of members) pieces[i] = { ...pieces[i], group };
  return { state: { order: state.order, pieces }, joined };
}

// Puts these pieces on top, keeping their order among themselves.
function lift(order: readonly number[], members: readonly number[]) {
  const up = new Set(members);
  return [...order.filter(i => !up.has(i)), ...order.filter(i => up.has(i))];
}

export function raise(state: PuzzleState, index: number) {
  return { order: lift(state.order, groupOf(state, index)), pieces: state.pieces };
}

// A drop. Raising after settling puts everything it joined on top too.
export function putDown(state: PuzzleState, index: number) {
  const settled = settle(state, index), { joined } = settled;
  let next = raise(settled.state, index);
  const members = groupOf(next, index);
  if (members.length > 1) {
    // A group never covers a loose piece: any whose centre lies in one of its cells goes above it.
    const { pieces } = next, [hx, hy] = halfCell(pieces[index].turn), sizes = new Map();
    for (const p of pieces) sizes.set(p.group, (sizes.get(p.group) || 0) + 1);
    const beneath = next.order.filter(i => {
      const loose = pieces[i];
      return sizes.get(loose.group) === 1 && members.some(m => Math.abs(loose.x - pieces[m].x) <= hx && Math.abs(loose.y - pieces[m].y) <= hy);
    });
    if (beneath.length) next = { order: lift(next.order, beneath), pieces };
  }
  return { state: next, joined };
}

export function isComplete(state: PuzzleState) {
  return state.pieces.every(p => p.group === 0);
}

// Only a finished picture is straightened; anyone's unfinished pieces stay where they are.
export function straighten(state: PuzzleState) {
  if (!isComplete(state)) return state;
  const x = Math.round((TABLE[0] - (COLS - 1) * PIECE[0]) / 2), y = Math.round((TABLE[1] - (ROWS - 1) * PIECE[1]) / 2);
  const pieces = state.pieces.map((p, i) => ({ ...p, x: x + i % COLS * PIECE[0], y: y + Math.floor(i / COLS) * PIECE[1], turn: 0 }));
  return { order: state.order, pieces };
}

// Degrees a loose piece rests crooked, -TILT to TILT. Only for show.
export const tiltOf = (index: number) => mulberry32(index)() * 2 * TILT - TILT;

const VERSION = 1;
// What a browser keeps of one puzzle: {version, cut, id, rev, order, pieces: [x, y, turn, group][], view, done}.
const viewOf = (v: unknown) => isRecord(v) && typeof v.x === 'number' && typeof v.y === 'number' && typeof v.scale === 'number' && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.scale) && v.scale > 0 ? { x: v.x, y: v.y, scale: v.scale } : null;

export function pack(id: string, state: PuzzleState, { rev, view, done }: {rev: number; view?: PuzzleView | null; done?: number | null}) {
  return { version: VERSION, cut: CUT, id, rev, order: [...state.order], pieces: state.pieces.map(p => [p.x, p.y, p.turn, p.group]), view: viewOf(view), done: done ?? null };
}

// Whether the rules above could have left the pieces like this: groups connected, exact and on the table.
function possible(pieces: Piece[]) {
  const kept = pieces.slice(), seen = new Set();
  // In index order, the first piece met from each group must be the one it is named for.
  for (let first = 0; first < COUNT; first++) {
    if (seen.has(first)) continue;
    if (pieces[first].group !== first) return false;
    const { x, y, turn: turns } = pieces[first], members = [first];
    seen.add(first);
    for (const i of members) for (const n of neighbours(i)) {
      if (seen.has(n) || pieces[n].group !== first) continue;
      const [dx, dy] = fit(first, n, turns), p = pieces[n];
      if (p.turn !== turns || p.x - x !== dx || p.y - y !== dy) return false;
      seen.add(n); members.push(n);
    }
    if (members.length !== groupOf({ pieces }, first).length) return false;
    keep(kept, members);
    if (members.some(i => kept[i].x !== pieces[i].x || kept[i].y !== pieces[i].y)) return false;
  }
  return true;
}

/**
 * Whether something saved comes from a later version of this code, or a later cut. It isn't damaged, only not for us to read or touch.
 * Nothing but a greater number counts.
 */
export function isAhead(value: unknown) {
  const past = (n: unknown, ours: number) => typeof n === 'number' && n > ours;
  return isRecord(value) && (past(value?.version, VERSION) || past(value?.cut, CUT));
}

/** The saved puzzle, or null if any part of it is not to be trusted. A bad view alone is only dropped. */
export function unpack(value: unknown, id: string) {
  if (!isRecord(value) || value.version !== VERSION || value.cut !== CUT || value.id !== id) return null;
  const { rev, order, pieces, view, done } = value;
  const whole = (n: unknown, max: number) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max;
  if (typeof rev !== 'number' || !Number.isSafeInteger(rev) || rev < 1 || (done !== null && !(typeof done === 'number' && Number.isFinite(done) && done > 0))) return null;
  if (!Array.isArray(order) || order.length !== COUNT || !order.every(i => whole(i, COUNT - 1)) || new Set(order).size !== COUNT) return null;
  const max = [TABLE[0], TABLE[1], 3, COUNT - 1];
  if (!Array.isArray(pieces) || pieces.length !== COUNT || !pieces.every(p => Array.isArray(p) && p.length === 4 && max.every((m, i) => whole(p[i], m)))) return null;
  const state = { order: [...order], pieces: pieces.map(([x, y, turn, group]) => ({ x, y, turn, group })) };
  return possible(state.pieces) ? { state, rev, view: viewOf(view), done } : null;
}
