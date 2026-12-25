import type {TableScreen, TableLight, Glide, Cut, PieceMove, TableDrawing, TablePicture} from './types.ts';
import type {Piece, PuzzleState} from '../../../shared/jigsaw.ts';
import {context, paintImage} from './dom.ts';

export type Mark = [HTMLCanvasElement, number, number];
export type Sprites = ReturnType<typeof makeSprites>;
interface PiecePosition {x: number; y: number; angle: number; lift: number}
export interface TableLayers extends TableDrawing {
  sprites?: Sprites;
  light?: Pick<TableLight, 'tint' | 'wash'>;
  wood?: HTMLCanvasElement | null;
  only?: 'held' | 'still';
}
interface GroupDrawing extends Pick<TableLayers, 'held' | 'glide' | 'only' | 'chosen'> {
  state: PuzzleState;
  sprites: Sprites;
  place: readonly number[];
  area: readonly number[];
}

import {COLS, ROWS, COUNT, PIECE, TABLE, groupOf, outline, tiltOf} from '../../../shared/jigsaw.ts';
import {NEUTRAL} from './table-light.ts';

// Draws the jigsaw. Sizes here are millimetres unless they say px. Light falls from the window, at the top left of the
// screen, so a piece's bevel is painted for the way it is turned rather than turning with it.
const [W, H] = [PIECE[0] / 100, PIECE[1] / 100], PICTURE = W * COLS;
const PAD = 9, SOFT = 18;                            // room around a cell for its tabs (8.3 at most), and for a shadow's blur
const RING = 15;                                     // from the middle of a hidden piece to the ring round it
const RISE = 3;                                      // px a lifted piece comes up
const HALF = COLS / 2;
const TILTS = Array.from({length: COUNT}, (_, i) => tiltOf(i) * Math.PI / 180);
const QUARTER = Math.PI / 2;
const RIM = ['#140a03', '#fff6dc'], RIM_WIDE = [1.6, 2.4];   // the outline of the chosen piece: light, with dark on both sides of it so that it shows on anything; and px across the light, at least and at most
const SMOOTHING = 'medium';                          // enlarging by 'high' takes ten times as long, and a drag close up would stutter

const sheet = (width: number, height: number) => Object.assign(document.createElement('canvas'), {width: Math.ceil(width), height: Math.ceil(height)});
// `how` is anything else to be said of the image, such as its priority.
export function loadPicture(url: string, how: {fetchPriority?: string} = {}) {
  const image = Object.assign(new Image, how);
  image.src = url;
  return image.decode().then(() => image);
}
const groupSizes = ({pieces}: PuzzleState) => { const sizes = new Uint8Array(COUNT); for (const p of pieces) sizes[p.group]++; return sizes; };
const restAngle = (piece: Piece, index: number, sizes: Uint8Array) => piece.turn * QUARTER + (sizes[piece.group] === 1 ? TILTS[index] : 0);

// ——— Finding a piece ———

// Each piece's outline as a polygon about its centre, in table units.
export function outlines(cut: Cut) {
  return Array.from({length: COUNT}, (_, index) => {
    const points = outline(cut, index), shape = [points[0]];
    for (let i = 1; i < points.length; i += 3) {
      const [a, b, c, d] = [points[i - 1], points[i], points[i + 1], points[i + 2]];
      for (let n = 1; n <= 6; n++) {
        const t = n / 6, u = 1 - t;
        shape.push([0, 1].map(k => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]));
      }
    }
    return shape;
  });
}
function inside(shape: readonly (readonly number[])[], x: number, y: number) {
  let within = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [ax, ay] = shape[i], [bx, by] = shape[j];
    if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) within = !within;
  }
  return within;
}
/** The topmost piece at this table point, as it is drawn, or -1. */
export function hitPiece(state: PuzzleState, shapes: ReturnType<typeof outlines>, [x, y]: readonly number[]) {
  const sizes = groupSizes(state), reach = Math.hypot(...PIECE) / 2 + 900;
  for (let n = COUNT - 1; n >= 0; n--) {
    const index = state.order[n], p = state.pieces[index], dx = x - p.x, dy = y - p.y;
    if (Math.abs(dx) > reach || Math.abs(dy) > reach) continue;
    const angle = restAngle(p, index, sizes), cos = Math.cos(angle), sin = Math.sin(angle);
    if (inside(shapes[index], dx * cos + dy * sin, dy * cos - dx * sin)) return index;
  }
  return -1;
}

// ——— Settling ———

// How each piece that moved between two states gets there: about `pivot`, back by `angle` and [dx, dy], all easing to
// nothing. A group swings as one, about the held piece, so its pieces never part on the way.
export function glideBetween(before: PuzzleState, after: PuzzleState, index: number) {
  const moves = new Map<number, PieceMove>(), sizes = [groupSizes(before), groupSizes(after)], lead = new Map([[before.pieces[index].group, index]]);
  for (let i = 0; i < COUNT; i++) {
    const {group} = before.pieces[i];
    if (!lead.has(group)) lead.set(group, i);
    const at = lead.get(group) ?? index, from = before.pieces[at], to = after.pieces[at];
    const angle = restAngle(from, at, sizes[0]) - restAngle(to, at, sizes[1]), short = Math.atan2(Math.sin(angle), Math.cos(angle));
    if (from.x !== to.x || from.y !== to.y || Math.abs(short) > 1e-9) moves.set(i, {pivot: [to.x, to.y], dx: from.x - to.x, dy: from.y - to.y, angle: short});
  }
  return moves;
}

const SLIDING = 80;   // ms, a little over twice as long as a key held down takes to repeat
/** One step of a piece moved by key, beginning wherever `last`, the glide before, had got to, so that a key held down moves it evenly. */
export function slideOn(last: Glide | null, before: PuzzleState, after: PuzzleState, index: number, now: number) {
  const {x, y} = after.pieces[index], p = before.pieces[index], left = last?.even ? Math.max(0, 1 - (now - last.since) / last.time) : 0, rest = last?.even ? last.moves.get(index) : null;
  const move = {pivot: [x, y], dx: p.x - x + (rest?.dx ?? 0) * left, dy: p.y - y + (rest?.dy ?? 0) * left, angle: 0};
  return {moves: new Map(groupOf(after, index).map(i => [i, move])), landing: new Set<number>, from: 0, since: now, time: SLIDING, even: true};
}

// ——— The pieces, painted once ———

// The pieces share two sheets, left and right halves of the picture, so that drawing them stays a few batches. One sheet
// at 1.5 detail passes the size Chrome will keep on the GPU, and every frame then takes ten times as long. Two more hold
// blurred shadows: one for lying on the table and one for being lifted. A piece is repainted only when it is turned or
// gains a neighbour. detail over 1 keeps the cut edges crisp on a dense screen.
export function makeSprites(image: TablePicture, cut: Cut, detail: number = 1) {
  const px = image.width / PICTURE * detail, cell: [number, number] = [Math.ceil((W + 2 * PAD) * px), Math.ceil((H + 2 * PAD) * px)];
  const body = [0, 1].map(() => sheet(cell[0] * HALF, cell[1] * ROWS));
  // A decoded copy: an <img> may be dropped and decoded again in the middle of someone's drag.
  const picture = sheet(image.width, image.height);
  paintImage(context(picture), image, 0, 0);
  const sides = Array.from({length: COUNT}, (_, index) => sidesOf(cut, index, px)), painted = new Int16Array(COUNT).fill(-1);
  const near = shadows(cut, 1.4, .85), far = shadows(cut, .7, 3);

  function paint(index: number, turn: number, joined: number) {
    const col = index % COLS, row = Math.floor(index / COLS), {whole, edges} = sides[index];
    const g = context(body[+(col >= HALF)]), x = col % HALF * cell[0], y = row * cell[1];
    // Toward the light, in the piece's own frame.
    let [lx, ly] = [-1, -1];
    for (let n = 0; n < turn; n++) [lx, ly] = [ly, -lx];
    g.save();
    g.beginPath(); g.rect(x, y, ...cell); g.clip();
    g.clearRect(x, y, ...cell);
    g.translate(x + cell[0] / 2, y + cell[1] / 2);
    g.lineCap = g.lineJoin = 'round';
    const stroke = (path: Path2D, width: number, colour: string, dx = 0, dy = 0) => { g.save(); g.translate(dx * px, dy * px); g.lineWidth = width * px; g.strokeStyle = colour; g.stroke(path); g.restore(); };
    g.fillStyle = '#000'; g.fill(whole);
    // Joined sides run a hair past the cut, or the table would glint through the seam.
    edges.forEach((edge, side) => { if (joined >> side & 1) stroke(edge, .5, '#000'); });
    g.globalCompositeOperation = 'source-in';
    g.drawImage(picture, -(col + .5) * W * px, -(row + .5) * H * px, picture.width * detail, picture.height * detail);
    g.globalCompositeOperation = 'source-atop';
    edges.forEach((edge, side) => {
      if (joined >> side & 1) { stroke(edge, .7, '#fff8e83d', -lx * .42, -ly * .42); stroke(edge, .5, '#1d140c80'); return; }
      stroke(edge, 1.9, '#1c10061f', lx * .5, ly * .5); stroke(edge, .8, '#1c100666', lx * .22, ly * .22);
      stroke(edge, 1.7, '#fff6e030', -lx * .6, -ly * .6); stroke(edge, .72, '#fffaee9c', -lx * .34, -ly * .34);
    });
    edges.forEach((edge, side) => { if (!(joined >> side & 1)) stroke(edge, .3, '#1d140c7a'); });
    g.restore();
  }

  return {
    body: {sheets: body, cell: [cell[0] / px, cell[1] / px]}, near, far, picture,
    // Everything here that a browser could wipe, each with a point that is never clear once sync() has run.
    marks: [...body.map((b): Mark => [b, cell[0] / 2, cell[1] / 2]), [picture, 9, 9] satisfies Mark, ...[near, far].map(({sheets: [s]}): Mark => [s, s.width / COLS / 2, s.height / ROWS / 2])],
    // The sides of a piece that no other is joined to, as paths about its centre at `px` per mm. Good once sync() has run.
    rim: (index: number) => ({px, paths: sides[index].edges.filter((_, side) => !(painted[index] >> 2 >> side & 1))}),
    // Repaints whichever pieces have changed how they look.
    sync({pieces}: PuzzleState) {
      for (let i = 0; i < COUNT; i++) {
        const {group, turn} = pieces[i], col = i % COLS, same = (j: number) => pieces[j]?.group === group;
        const joined = Number(same(i - COLS)) | Number(col < COLS - 1 && same(i + 1)) << 1 | Number(same(i + COLS)) << 2 | Number(col > 0 && same(i - 1)) << 3;
        if (painted[i] !== (painted[i] = joined << 2 | turn)) paint(i, turn, joined);
      }
    },
  };
}
// Whether these canvases still hold what was painted on them. One small read back, so not for every frame.
export function intact(marks: readonly Mark[]) {
  if (!marks.length) return true;
  const probe = sheet(marks.length, 1), g = context(probe);
  marks.forEach(([canvas, x, y], i) => g.drawImage(canvas, Math.floor(x), Math.floor(y), 1, 1, i, 0, 1, 1));
  const {data} = g.getImageData(0, 0, marks.length, 1);
  return marks.every((_, i) => data[i * 4 + 3] > 0);
}
// The outline whole and as its far, right, near and left sides, about the piece's centre at `px` per mm.
function sidesOf(cut: Cut, index: number, px: number) {
  const points = outline(cut, index).map(([x, y]): [number, number] => [x / 100 * px, y / 100 * px]), col = index % COLS, row = Math.floor(index / COLS);
  const trace = (from: number, to: number) => {
    const path = new Path2D;
    path.moveTo(...points[from]);
    for (let i = from + 1; i < to; i += 3) path.bezierCurveTo(...points[i], ...points[i + 1], ...points[i + 2]);
    return path;
  };
  const whole = trace(0, points.length), edges = [];
  whole.closePath();
  let from = 0;
  for (const inner of [row > 0, col < COLS - 1, row < ROWS - 1, col > 0]) edges.push(trace(from, (from += inner ? 9 : 3) + 1));
  return {whole, edges};
}
// All 200 silhouettes blurred in one go. A drawn shadow does it, since Safari has no canvas filter.
function shadows(cut: Cut, px: number, blur: number) {
  const cell = [Math.ceil((W + 2 * SOFT) * px), Math.ceil((H + 2 * SOFT) * px)], flat = sheet(cell[0] * COLS, cell[1] * ROWS), soft = sheet(flat.width, flat.height);
  let g = context(flat);
  for (let i = 0; i < COUNT; i++) {
    g.save(); g.translate((i % COLS + .5) * cell[0], (Math.floor(i / COLS) + .5) * cell[1]); g.fill(sidesOf(cut, i, px).whole); g.restore();
  }
  g = context(soft);
  g.shadowColor = '#140a03'; g.shadowBlur = 2 * blur * px; g.shadowOffsetX = flat.width;
  g.drawImage(flat, -flat.width, 0);
  flat.width = flat.height = 0;
  return {sheets: [soft], cell: [cell[0] / px, cell[1] / px]};
}

// Draws pieces bottom to top. `place` is [x, y, px per mm] of the table's corner, `area` the visible [width, height].
// `only` picks out the held group, or everything but it. chosen is {index, hidden} or null: its group is outlined as it lies, whatever is
// over it left over the outline too, or if it is hidden a ring shows where it is.
function drawGroups(ctx: CanvasRenderingContext2D, {state, sprites, place, area, held = undefined, glide = undefined, only = undefined, chosen = undefined}: GroupDrawing) {
  sprites.sync(state);
  const [left, top, px] = place, {pieces, order} = state, sizes = groupSizes(state), up = held ? pieces[held.index].group : -1;
  const reach = (Math.hypot(W, H) / 2 + 12) * px + RISE;
  const wide = Math.min(Math.max(px * 1.4, RIM_WIDE[0]), RIM_WIDE[1]), marked = chosen && !chosen.hidden ? pieces[chosen.index].group : -1;
  const rim = (trace: (width: number) => void) => [wide + 3.2, wide].forEach((width, i) => { ctx.strokeStyle = RIM[i]; ctx.lineCap = ctx.lineJoin = 'round'; trace(width); });
  const blit = ({sheets, cell}: Sprites['body'], index: number, {x, y, angle}: PiecePosition, dx: number, dy: number) => {
    const across = COLS / sheets.length, col = index % COLS, from = sheets[Math.floor(col / across)];
    const cw = from.width / across, ch = from.height / ROWS, w = cell[0] * px, h = cell[1] * px;
    ctx.save(); ctx.translate(x + dx, y + dy); ctx.rotate(angle);
    ctx.drawImage(from, col % across * cw, Math.floor(index / COLS) * ch, cw, ch, -w / 2, -h / 2, w, h);
    ctx.restore();
  };
  // Pieces of one group lie together in the order. All their shadows go down before any of them, so none falls on a neighbour.
  let run: {index: number; at: PiecePosition}[] = [];
  const flush = () => {
    for (const {index, at} of run) {
      const {lift} = at;
      if (lift < 1) { ctx.globalAlpha = .62 * (1 - lift); blit(sprites.near, index, at, .7 * px, 1.15 * px); }
      if (lift > 0) { ctx.globalAlpha = .5 * lift; blit(sprites.far, index, at, 1.6 * px * lift, 3.4 * px * lift + RISE); }
    }
    ctx.globalAlpha = 1;
    for (const {index, at} of run) blit(sprites.body, index, at, 0, -RISE * at.lift);
    if (run.length && group === marked) rim((width: number) => {
      for (const {index, at} of run) {
        const {px: full, paths} = sprites.rim(index), k = px / full;
        ctx.save(); ctx.translate(at.x, at.y - RISE * at.lift); ctx.rotate(at.angle); ctx.scale(k, k); ctx.lineWidth = width / k;
        for (const path of paths) ctx.stroke(path);
        ctx.restore();
      }
    });
    run = [];
  };
  let group = -1;
  for (const index of order) {
    const p = pieces[index];
    if (only && (p.group === up) !== (only === 'held')) continue;
    if (p.group !== group) { flush(); group = p.group; }
    let {x, y} = p, angle = restAngle(p, index, sizes), lift = held && p.group === up ? held.lift : 0;
    const move = glide?.moves.get(index);
    if (move && glide) {
      const {left: k} = glide, turn = move.angle * k, cos = Math.cos(turn), sin = Math.sin(turn), rx = x - move.pivot[0], ry = y - move.pivot[1];
      x = move.pivot[0] + rx * cos - ry * sin + move.dx * k; y = move.pivot[1] + rx * sin + ry * cos + move.dy * k; angle += turn;
    }
    if (glide?.landing?.has(index)) lift = Math.max(lift, glide.lift);
    x = left + x / 100 * px; y = top + y / 100 * px;
    if (x < -reach || y < -reach || x > area[0] + reach || y > area[1] + reach) continue;
    run.push({index, at: {x, y, angle, lift}});
  }
  flush();
  if (chosen?.hidden && only !== 'held') {
    const {x, y} = pieces[chosen.index];
    rim((width: number) => { ctx.lineWidth = width; ctx.beginPath(); ctx.arc(left + x / 100 * px, top + y / 100 * px, Math.max(RING * px, 7), 0, 2 * Math.PI); ctx.stroke(); });
  }
}
// The seams of a finished picture, softened by laying the picture itself over them. It turns and settles as the pieces do.
function drawSoft(ctx: CanvasRenderingContext2D, {state, sprites, place: [left, top, px], glide, soft}: Omit<GroupDrawing, 'area'> & {soft: number}) {
  const [{x, y}] = state.pieces, move = glide?.moves.get(0), k = glide?.left ?? 0, pivot = move?.pivot ?? [x, y];
  ctx.save();
  ctx.globalAlpha = soft; ctx.translate(left + (pivot[0] + (move?.dx ?? 0) * k) / 100 * px, top + (pivot[1] + (move?.dy ?? 0) * k) / 100 * px); ctx.rotate((move?.angle ?? 0) * k);
  ctx.drawImage(sprites.picture, ((x - pivot[0]) / 100 - W / 2) * px, ((y - pivot[1]) / 100 - H / 2) * px, PICTURE * px, H * ROWS * px);
  ctx.restore();
}

// ——— The table ———

const WOOD = '#ab7b57';
// The cabin's oak, stained to a warm brown. null leaves a plain table.
export function makeWood(image: TablePicture) {
  const stained = sheet(image.width, image.height), g = context(stained);
  paintImage(g, image, 0, 0);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = '#5a331c8c'; g.fillRect(0, 0, stained.width, stained.height);
  return stained;
}
function drawWood(ctx: CanvasRenderingContext2D, wood: HTMLCanvasElement | null, [left, top, px]: readonly number[], {width, height}: TableScreen) {
  ctx.fillStyle = WOOD; ctx.fillRect(0, 0, width, height);
  if (!wood) return;
  // Two layers of the same oak, whose sizes never line up again within the table, so that no knot is seen twice.
  for (const [size, x, y, alpha] of [[610, -90, -40, 1], [-437, 210, 130, .36]]) {
    const k = Math.abs(size) / wood.width * px, flip = Math.sign(size);
    ctx.save();
    ctx.globalAlpha = alpha; ctx.translate(left + x * px, top + y * px); ctx.scale(k * flip, k);
    ctx.fillStyle = ctx.createPattern(wood, 'repeat') ?? WOOD;
    const x0 = -(left + x * px) / k, y0 = -(top + y * px) / k, w = width / k, h = height / k;
    ctx.fillRect(flip < 0 ? -x0 - w : x0, y0, w, h);
    ctx.restore();
  }
}
// Daylight from the window side, `wash` of it, and a gentle shade past the edge of what can be reached.
function drawWash(ctx: CanvasRenderingContext2D, [left, top, px]: readonly number[], {width, height}: TableScreen, wash: number) {
  const glow = ctx.createRadialGradient(width * .42, -height * .1, 0, width * .42, -height * .1, Math.hypot(width, height) * .95);
  glow.addColorStop(0, `rgb(255 233 189 / ${.314 * wash})`); glow.addColorStop(.45, `rgb(255 233 189 / ${.071 * wash})`); glow.addColorStop(1, '#0f080458');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, width, height);
  const right = left + TABLE[0] / 100 * px, near = top + TABLE[1] / 100 * px, deep = 90 * px + 40;
  for (const [edge, across, sign] of [[left, true, -1], [right, true, 1], [top, false, -1], [near, false, 1]] as const) {
    const size = across ? width : height, from = sign < 0 ? 0 : Math.max(0, edge), to = sign < 0 ? Math.min(size, edge) : size;
    if (to <= from) continue;
    const shade = across ? ctx.createLinearGradient(edge, 0, edge + sign * deep, 0) : ctx.createLinearGradient(0, edge, 0, edge + sign * deep);
    shade.addColorStop(0, '#1a0d0500'); shade.addColorStop(1, '#1a0d055c');
    ctx.fillStyle = shade;
    if (across) ctx.fillRect(from, 0, to - from, height); else ctx.fillRect(0, from, width, to - from);
  }
}

const css = (tint: readonly number[]) => `rgb(${tint.map(v => Math.round(v * 255)).join(' ')})`;
// The tint as a colour the page can use too. It can only take light away.
export const lightColour = (tint: readonly number[]) => css(tint.map(v => Math.min(v, 1)));
/** Lays the light over everything drawn so far, which is what makes a change of light cheap. A tint over 1 brightens. */
export function drawLight(ctx: CanvasRenderingContext2D, tint: readonly number[], {width, height}: TableScreen) {
  const lay = (how: GlobalCompositeOperation, colour: string) => { ctx.globalCompositeOperation = how; ctx.fillStyle = colour; ctx.fillRect(0, 0, width, height); };
  if (lightColour(tint) !== 'rgb(255 255 255)') lay('multiply', lightColour(tint));
  if (tint.some(v => v > 1)) lay('color-dodge', css(tint.map(v => v > 1 ? 1 - 1 / v : 0)));
  ctx.globalCompositeOperation = 'source-over';
}

// The table in `view`. held is {index, lift 0–1} or null; glide {moves, left 1–0, landing, lift} eases pieces into place.
// `soft`, 0–1, is how far the seams of a finished, upright picture have gone.
// chosen is what to outline, as drawGroups has it.
// `only: 'still'` leaves out the held group and `only: 'held'` draws nothing else. No state is a bare table. light is {tint, wash}, and
// 'still' is drawn without its tint, for that to be laid over the rest.
export function drawTable(ctx: CanvasRenderingContext2D, {state, sprites = undefined, view, screen, held = null, light = NEUTRAL, wood = null, glide = null, soft = 0, chosen = null, only = undefined}: TableLayers) {
  const {width, height} = screen, place: [number, number, number] = [width / 2 - view.x / 100 * view.scale, height / 2 - view.y / 100 * view.scale, view.scale];
  ctx.imageSmoothingQuality = SMOOTHING;
  if (only !== 'held') {
    drawWood(ctx, wood, place, screen); drawWash(ctx, place, screen, light.wash);
    if (state && sprites) drawGroups(ctx, {state, sprites, place, area: [width, height], held, glide, chosen, only: held ? 'still' : undefined});
    if (state && sprites && soft) drawSoft(ctx, {state, sprites, place, glide, soft});
  }
  if (held && state && sprites && only !== 'still') drawGroups(ctx, {state, sprites, place, area: [width, height], held, glide, chosen, only: 'held'});
  if (only !== 'still') drawLight(ctx, light.tint, screen);
}

/** Only the pieces, on whatever is already there, with the table's whole width across `width`. */
export function drawPieces(ctx: CanvasRenderingContext2D, {state, sprites, width, height}: TableScreen & {state: PuzzleState; sprites: Sprites}) {
  ctx.imageSmoothingQuality = SMOOTHING;
  drawGroups(ctx, {state, sprites, place: [0, 0, Math.min(width / TABLE[0], height / TABLE[1]) * 100], area: [width, height]});
}
