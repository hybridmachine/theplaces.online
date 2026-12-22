// The rules of a 200-piece jigsaw on a fixed table. Pure: every function returns new state and leaves its input alone.
// Lengths are integers, 1/100 mm, from the table's far left corner: x runs right, y toward the sitter. turn is 0–3 clockwise quarter turns.
// State: {order: number[200] (bottom to top), pieces: {x, y, turn, group}[200]}. group is its smallest piece index.
export const CUT = 1, COLS = 20, ROWS = 10, COUNT = 200;
export const PIECE = [3000, 3375], TABLE = [120000, 66000], SNAP = 600, TILT = 7;
export const LID_CORNER = [26000, 17000];            // kept clear at the top right when tipping out
const SPACING = 3600, MARGIN = 2200;                 // between tipped-out centres, and from the edges
const DEPTH = 2850;                                  // scales the tab curve across its edge

// mulberry32: integer arithmetic only, so every browser draws the same numbers.
function mulberry32(seed) {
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
export function cutEdges(seed) {
  const random = mulberry32(seed), sway = range => (random() - .5) * range;
  const edge = () => ({ sign: random() < .5 ? -1 : 1, a: sway(.08), b: sway(.1), c: sway(.08), d: sway(.08), e: sway(.08) });
  const grid = (rows, cols, inner) => Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => inner(r, c) ? edge() : null));
  const across = grid(ROWS + 1, COLS, r => r > 0 && r < ROWS);
  return { across, down: grid(ROWS, COLS + 1, (r, c) => c > 0 && c < COLS) };
}

// One edge as [along, across] bezier points, along running 0–1. A positive sign bulges toward +y or +x.
function curve(edge) {
  if (!edge) return [[0, 0], [1 / 3, 0], [2 / 3, 0], [1, 0]];
  const { sign, a, b, c, d, e } = edge, t = .1;
  return [[0, 0], [.2, a], [.5 + b + d, -t + c], [.5 - t + b, t + c], [.5 - 2 * t + b - d, 3 * t + c], [.5 + 2 * t + b - d, 3 * t + c],
    [.5 + t + b, t + c], [.5 + b + d, -t + c], [.8, e], [1, 0]].map(([l, w]) => [l, w * sign * DEPTH]);
}

// Bezier points about the piece's centre at turn 0: a start, then triples, clockwise from the far left corner.
export function outline(cut, index) {
  const col = index % COLS, row = Math.floor(index / COLS), [w, h] = PIECE;
  const level = (edge, y) => curve(edge).map(([l, s]) => [l * w - w / 2, y + s]);
  const upright = (edge, x) => curve(edge).map(([l, s]) => [x + s, l * h - h / 2]);
  const sides = [level(cut.across[row][col], -h / 2), upright(cut.down[row][col + 1], w / 2),
    level(cut.across[row + 1][col], h / 2).reverse(), upright(cut.down[row][col], -w / 2).reverse()];
  return [sides[0][0], ...sides.flatMap(side => side.slice(1))];
}

// Scatters every piece face up, apart from the others and clear of the lid. The seed should be fresh for each tipping out.
export function tipOut(seed) {
  const random = mulberry32(seed), pieces = [], order = Array.from({ length: COUNT }, (_, i) => i);
  const within = length => MARGIN + Math.floor(random() * (length - 2 * MARGIN + 1));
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

export function groupOf(state, index) {
  const { group } = state.pieces[index], members = [];
  for (let i = 0; i < state.pieces.length; i++) if (state.pieces[i].group === group) members.push(i);
  return members;
}

// Half the width and height of a cell at a quarter turn.
const halfCell = turns => turns % 2 ? [PIECE[1] / 2, PIECE[0] / 2] : [PIECE[0] / 2, PIECE[1] / 2];

// Moves a whole group by as much of [dx, dy] as the table allows, writing into `pieces`. A loose piece may hang over
// as far as its centre; every cell of a joined group stays on. With no movement it slides a strayed group back.
function keep(pieces, members, dx = 0, dy = 0) {
  const [hx, hy] = members.length > 1 ? halfCell(pieces[members[0]].turn).map(Math.ceil) : [0, 0];
  let left = -Infinity, right = Infinity, far = -Infinity, near = Infinity;
  for (const i of members) {
    const { x, y } = pieces[i];
    left = Math.max(left, hx - x); right = Math.min(right, TABLE[0] - hx - x);
    far = Math.max(far, hy - y); near = Math.min(near, TABLE[1] - hy - y);
  }
  shift(pieces, members, Math.min(Math.max(dx, left), right), Math.min(Math.max(dy, far), near));
}
function shift(pieces, members, dx, dy) {
  for (const i of members) pieces[i] = { ...pieces[i], x: pieces[i].x + dx, y: pieces[i].y + dy };
}

export function move(state, index, dx, dy) {
  const pieces = state.pieces.slice();
  keep(pieces, groupOf(state, index), Math.round(dx), Math.round(dy));
  return { order: state.order, pieces };
}

// direction is 1 (clockwise) or -1. The group turns about the held piece's centre, then slides back onto the table.
export function turn(state, index, direction) {
  const pieces = state.pieces.slice(), members = groupOf(state, index), { x, y } = pieces[index];
  for (const i of members) {
    const p = pieces[i];
    pieces[i] = { ...p, x: x - direction * (p.y - y), y: y + direction * (p.x - x), turn: (p.turn + direction + 4) % 4 };
  }
  keep(pieces, members);
  return { order: state.order, pieces };
}

function neighbours(index) {
  const col = index % COLS, list = [];
  if (col > 0) list.push(index - 1);
  if (col < COLS - 1) list.push(index + 1);
  if (index >= COLS) list.push(index - COLS);
  if (index < COUNT - COLS) list.push(index + COLS);
  return list;
}

// Where piece `to` belongs relative to piece `from`, both at this quarter turn.
function fit(from, to, turns) {
  let x = (to % COLS - from % COLS) * PIECE[0], y = (Math.floor(to / COLS) - Math.floor(from / COLS)) * PIECE[1];
  for (let n = 0; n < turns; n++) [x, y] = [-y, x];
  return [x, y];
}

// The closest true neighbour outside `held` that is within reach, with its distance from exact.
function nearest(pieces, held) {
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
export function settle(state, index) {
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
function lift(order, members) {
  const up = new Set(members);
  return [...order.filter(i => !up.has(i)), ...order.filter(i => up.has(i))];
}

export function raise(state, index) {
  return { order: lift(state.order, groupOf(state, index)), pieces: state.pieces };
}

// A drop. Raising after settling puts everything it joined on top too.
export function putDown(state, index) {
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

export function isComplete(state) {
  return state.pieces.every(p => p.group === 0);
}

// Only a finished picture is straightened; anyone's unfinished pieces stay where they are.
export function straighten(state) {
  if (!isComplete(state)) return state;
  const x = Math.round((TABLE[0] - (COLS - 1) * PIECE[0]) / 2), y = Math.round((TABLE[1] - (ROWS - 1) * PIECE[1]) / 2);
  const pieces = state.pieces.map((p, i) => ({ ...p, x: x + i % COLS * PIECE[0], y: y + Math.floor(i / COLS) * PIECE[1], turn: 0 }));
  return { order: state.order, pieces };
}

// Degrees a loose piece rests crooked, -TILT to TILT. Only for show.
export const tiltOf = index => mulberry32(index)() * 2 * TILT - TILT;
