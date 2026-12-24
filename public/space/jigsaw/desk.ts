import type {Puzzle, TablePicture, PictureLoader} from './types.ts';
import type {PuzzleState} from '../../../shared/jigsaw.ts';
import type {BufferGeometry, CanvasTexture, Material, Mesh} from 'three';
import type {Colour, PolygonTools} from '../interior/model.ts';
import type {JigsawMemory} from './memory.ts';
import type {Sprites} from './table-draw.ts';
import {context} from './dom.ts';
import {required} from '../../../shared/guards.ts';

export type DeskPuzzle = Puzzle & {wall: readonly number[]};
type FramedPuzzle = DeskPuzzle & {i: number};
export type TableContents = {id: null} | {id: string; whole: boolean; state: PuzzleState; sprites: Sprites | null};
export interface DeskOptions {puzzles: readonly DeskPuzzle[]; size?: number}
export interface DeskTools {
  THREE: typeof import('three');
  kit: ReturnType<typeof import('../interior/furniture-kit.ts').createKit>;
  dark: Colour;
  interior: {wall: number};
  material(spec: 'wood' | {map: CanvasTexture; alphaTest: number}): Material;
}
export interface DeskHost {
  attach(name: string, room: string, build: (tools: DeskTools) => import('three').Group): () => void;
}
export interface StudyOptions extends DeskOptions {
  memory: JigsawMemory;
  loadImage?: PictureLoader;
  idle?: () => Promise<void>;
  onFailure?(error: unknown): void;
}

function paintPrint(g: {drawImage(source: CanvasImageSource | TablePicture, x: number, y: number, w: number, h: number): void},
  image: TablePicture, [x,y,w,h]: readonly number[]) {
  g.drawImage(image, x, y, w, h);
}

import {COUNT, cutEdges, isComplete} from '../../../shared/jigsaw.ts';
import {DESK_AREA, FRAME_CENTRE, pictureUrl} from '../../../shared/lakeside-puzzles.ts';
import {KINDS} from '../../../shared/furniture.ts';
import {mergeGeometries} from '../geometry.ts';
import {boxState} from './memory.ts';
import {drawPieces, loadPicture, makeSprites} from './table-draw.ts';

// What a visitor's own puzzles put in the study: the boxes and the puzzle left out on the desk, and the finished ones framed on
// the wall. Everything printed shares one sheet, so that all of it is two draws: that, and the frames' timber.
const SHEET = 2048, DESK = [0, 0, 2048, 1126] as const;                              // px; a cell is [x, y, width, height]
const PRINT = [819, 457], GAP = 8, CARD = [1660, 1150, 360, 400];           // the gap keeps the prints out of the desk's clear edge at a distance
const printOf = (i: number) => [i % 2 * PRINT[0], DESK[3] + GAP + (i >> 1) * PRINT[1], ...PRINT], titleOf = (i: number) => [840, 1600 + i * 146, 1000, 138];
const LID = [.24, .168], EDGE = .010, NAME = .030, TALL = .036;             // metres: a lid across and deep, its border, the band for its title, a box's height
const STACK = [13.02, .47], CROOKED = [.03, -.045, .02];                    // a, d of the stack, and how each box in it is turned
const TIMBER = .042, DEEP = .03, DARK = .42;                                // a frame's moulding, and its oak against the joinery's
const SAFE = 5;                                                             // px left out round a print, or its neighbour would show at a distance
const LIFT = .0015;                                                         // the pieces, off the wood
const PALE = [.95, .94, .92], shade = (rgb: readonly number[], k: number) => rgb.map(v => v * k);

// `size` is the sheet's: half of 2048 is enough for a phone, and a quarter of the memory. A puzzle's place in `puzzles` is its place on the sheet.
export function createDesk(inside: DeskHost, {puzzles, size = SHEET}: DeskOptions) {
  const canvas = Object.assign(document.createElement('canvas'), {width: size, height: size}), g = context(canvas), k = size / SHEET;
  const small = new Set<string>();
  let boxes: Record<string, string> = {}, frames: string[] = [], table = false, disposed = false;
  let tools: DeskTools, texture: CanvasTexture, prints: Mesh, timber: Mesh;
  g.setTransform(k, 0, 0, k, 0, 0);
  puzzles.forEach((puzzle, i) => { paintCard(g, printOf(i), '#dfd3b4', '#d3c5a2'); paintTitle(g, titleOf(i), puzzle.title); });
  paintCard(g, CARD, '#f3ebd6', '#eae1c9');

  const remove = inside.attach('puzzles', 'study', given => {
    const {THREE, material} = tools = given, group = new THREE.Group();
    texture = Object.assign(new THREE.CanvasTexture(canvas), {colorSpace: THREE.SRGBColorSpace, anisotropy: 8});
    const mesh = (name: string, material: import('three').Material) => { const m = Object.assign(new THREE.Mesh(new THREE.BufferGeometry(), material), {name, visible: false}); group.add(m); return m; };
    // Cut out rather than blended, so the pieces need no sorting against the window.
    prints = mesh('puzzle-pictures', material({map: texture, alphaTest: .5}));
    timber = mesh('puzzle-frames', material('wood'));
    return group;
  });

  // One flat printed panel: `from`, and its sides `u` across and `v` up, in the frame `at`. `tone` is its tint, or [below, above].
  const gradient = (colour: number[] | number[][]): colour is number[][] => Array.isArray(colour[0]);
  const panel = (poly: PolygonTools["poly"], from: readonly number[], u: readonly number[], v: readonly number[], [x, y, w, h]: readonly number[], facing: readonly number[], tone: number[] | number[][] = PALE, [nu, nv] = [1, 1]) => {
    const pts = [], uvs = [], tris = [], tones = [], [low, high] = gradient(tone) ? tone : [tone, tone];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const s = i / nu, t = j / nv, n = j * (nu + 1) + i;
      pts.push(from.map((o, axis) => o + u[axis] * s + v[axis] * t)); uvs.push([(x + w * s) / SHEET, 1 - (y + h * (1 - t)) / SHEET]);
      tones.push(low.map((c, axis) => c + (high[axis] - c) * t));
      if (i < nu && j < nv) tris.push([n, n + 1, n + nu + 2], [n, n + nu + 2, n + nu + 1]);
    }
    poly(pts, tris, tones, {nHint: facing, uvs});
  };
  const within = ([x, y, w, h]: readonly number[], m: number) => [x + m, y + m, w - 2 * m, h - 2 * m];

  // A card box standing at z0, `w` across: its four sides and, for a lid, the printed top. The title is on the side toward the room too.
  function card(poly: PolygonTools["poly"], i: number, [w, d]: readonly number[], z0: number, z1: number, {top = true, tone = 1} = {}) {
    const [x, y] = [w / 2, d / 2], up = [0, 0, z1 - z0], sides = [shade(PALE, .5 * tone), shade(PALE, .82 * tone)], [tx, ty, tw, th] = titleOf(i);
    panel(poly, [-x, -y, z0], [w, 0, 0], up, top ? [tx, ty + th * .1, tw, th * .8] : CARD, [0, -1, 0], sides);
    panel(poly, [x, y, z0], [-w, 0, 0], up, CARD, [0, 1, 0], sides);
    panel(poly, [-x, y, z0], [0, -d, 0], up, CARD, [-1, 0, 0], sides);
    panel(poly, [x, -y, z0], [0, d, 0], up, CARD, [1, 0, 0], sides);
    if (!top) { panel(poly, [-x, -y, z1], [w, 0, 0], [0, d, 0], CARD, [0, 0, 1], shade(PALE, .1)); return; }
    const strip = (x0: number, x1: number, y0: number, y1: number, cell: readonly number[], tone?: number[]) => panel(poly, [x0, y0, z1], [x1 - x0, 0, 0], [0, y1 - y0, 0], cell, [0, 0, 1], tone);
    const [ix, low, high] = [x - EDGE, -y + NAME, y - EDGE];
    strip(-x, x, high, y, CARD); strip(-x, -ix, low, high, CARD); strip(ix, x, low, high, CARD);
    strip(-ix, ix, low, high, within(printOf(i), SAFE)); strip(-x, x, -y, low, titleOf(i));
  }
  // The one in use is on top, its lid put back a little crooked.
  function stack({kit}: DeskTools) {
    const order = puzzles.map(({id}, i) => [boxes[id], i] as const).filter(([state]) => state).sort(([p], [q]) => Number(q === 'started') - Number(p === 'started')) .reverse(), out: BufferGeometry[] = [];
    order.forEach(([state, i], n) => {
      const at = kit.placed({at: STACK, turn: Math.PI + CROOKED[n % 3], lift: DESK_AREA.top + n * TALL, room: 'study'}), open = state === 'started' && n === order.length - 1;
      out.push(...kit.soup(at, ({poly}) => { if (open) card(poly, i, [LID[0] - .006, LID[1] - .006], 0, TALL - .004, {top: false}); else card(poly, i, LID, 0, TALL); }));
      if (open) out.push(...kit.soup(kit.moved(at, [.004, .007, TALL - .004], {turn: .075}), ({poly}) => card(poly, i, LID, 0, .016)));
    });
    return out;
  }
  function picture({kit}: DeskTools) {
    const at = kit.placed({at: DESK_AREA.centre, turn: Math.PI, lift: DESK_AREA.top, room: 'study'}), [w, d] = DESK_AREA.size;
    return kit.soup(at, ({poly}) => panel(poly, [-w / 2, -d / 2, LIFT], [w, 0, 0], [0, d, 0], DESK, [0, 0, 1], PALE, [6, 3]));
  }
  const hung = () => puzzles.map((puzzle, i) => ({...puzzle, i})).filter(({id}) => frames.includes(id) && small.has(id));
  const wallAt = ({kit, interior}: DeskTools, {wall: [a0, a1]}: FramedPuzzle) => ({at: kit.placed({at: [(a0 + a1) / 2, interior.wall / 2], turn: Math.PI, lift: FRAME_CENTRE, room: 'study'}), x: (a1 - a0) / 2, z: KINDS['picture-wide'].height / 2});
  const print = (puzzle: FramedPuzzle) => {
    const {at, x, z} = wallAt(tools, puzzle), [ix, iz] = [x - TIMBER, z - TIMBER], cell = within(printOf(puzzle.i), SAFE), trim = (cell[2] - cell[3] * ix / iz) / 2;
    return tools.kit.soup(at, ({poly}) => panel(poly, [-ix, -.012, -iz], [2 * ix, 0, 0], [0, 0, 2 * iz], [cell[0] + trim, cell[1], cell[2] - 2 * trim, cell[3]], [0, -1, 0], PALE, [4, 3]));
  };
  const frame = (puzzle: FramedPuzzle) => {
    const {at, x, z} = wallAt(tools, puzzle), colour = (p: number[]) => shade(tools.dark(p), DARK), y = [-DEEP, 0], look = {skip: ['back'], tile: .5};
    const {board} = tools.kit;
    return [...board(at, [-x, x], y, [z - TIMBER, z], colour, look), ...board(at, [-x, x], y, [-z, -z + TIMBER], colour, look),
      ...[[-x, -x + TIMBER], [x - TIMBER, x]].flatMap(xs => board(at, xs, y, [-z + TIMBER, z - TIMBER], colour, {...look, swapUv: true}))];
  };
  function fill(mesh: import('three').Mesh, list: import('three').BufferGeometry[]) {
    const {THREE} = tools;
    mesh.geometry.dispose();
    mesh.geometry = list.length ? mergeGeometries(THREE, list) : new THREE.BufferGeometry();
    mesh.visible = list.length > 0;
  }
  function build({wood = false} = {}) {
    fill(prints, [...stack(tools), ...table ? picture(tools) : [], ...hung().flatMap(print)]);
    if (wood) fill(timber, hung().flatMap(frame));
  }
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

  return {
    // The pieces as the flat table draws them, seen from above. No state clears the desk.
    setTable(sprites: Sprites | null, state: PuzzleState | null) {
      if (disposed || !state && !table) return;
      g.save(); g.beginPath(); g.rect(...DESK); g.clip(); g.clearRect(...DESK);
      if (state && sprites) drawPieces(g, {state, sprites, width: DESK[2], height: DESK[3] + 1});
      g.restore();
      texture.needsUpdate = true;
      if (table !== !!state) { table = !!state; build(); }
    },
    // {id: 'closed', 'started' or 'finished'}. A box left out is not there.
    setBoxes(states: Record<string, string>) { if (disposed || same(states, boxes)) return; boxes = {...states}; build(); },
    // Which puzzles are framed. Each waits for its picture.
    setFrames(ids: readonly string[]) { if (disposed || same(ids, frames)) return; frames = [...ids]; build({wood: true}); },
    setSmall(id: string, image: TablePicture) {
      const i = puzzles.findIndex(p => p.id === id);
      if (disposed || i < 0) return;
      g.imageSmoothingQuality = 'high'; paintPrint(g, image, printOf(i));
      texture.needsUpdate = true; small.add(id);
      if (frames.includes(id)) build({wood: true});
    },
    has: (id: string) => frames.includes(id) && small.has(id),
    // What there is to see: how many boxes, whether pieces lie on the desk, and the titles of what hangs on the wall.
    get drawn() { return {boxes: disposed ? 0 : Object.values(boxes).filter(Boolean).length, table: table && !disposed, hung: disposed ? [] : hung().map(p => p.title)}; },
    dispose() {
      if (disposed) return;
      disposed = true; remove(); texture.dispose(); canvas.width = canvas.height = 0;
    },
  };
}
function paintCard(g: CanvasRenderingContext2D, [x, y, w, h]: readonly number[], from: string, to: string) {
  const wash = g.createLinearGradient(x, y, x + w * .3, y + h);
  wash.addColorStop(0, from); wash.addColorStop(1, to);
  g.fillStyle = wash; g.fillRect(x, y, w, h);
}
function paintTitle(g: CanvasRenderingContext2D, [x, y, w, h]: readonly number[], title: string) {
  paintCard(g, [x, y, w, h], '#f3ebd6', '#eae1c9');
  Object.assign(g, {fillStyle: '#3d3a2c', textBaseline: 'middle', textAlign: 'left', font: '62px Georgia, serif'}); g.fillText(title, x + 46, y + h * .52, w * .66);
  Object.assign(g, {fillStyle: '#6f664b', textAlign: 'right', font: '600 27px system-ui, sans-serif'}); g.fillText(`${COUNT} PIECES`, x + w - 46, y + h * .54);
}

// ——— Keeping it as the visitor left it ———

const whenIdle = () => new Promise<void>(done => {
  if (typeof globalThis.requestIdleCallback === 'function') globalThis.requestIdleCallback(() => done(), {timeout: 1500});
  else setTimeout(done, 60);
});
const loadQuietly = (url: string) => loadPicture(url, {fetchPriority: 'low'});

// Follows what is saved and what is done at the table. `puzzles` are those with a box. Nothing here is asked for until lay() or printLids().
export class StudyDesk {
  desk: ReturnType<typeof createDesk>;
  declare puzzles: readonly DeskPuzzle[];
  declare loadImage: PictureLoader;
  declare memory: JigsawMemory;
  declare idle: () => Promise<void>;
  declare onFailure: (error: unknown) => void;

  #small = new Map<string, Promise<TablePicture | null>>();      // id → its small picture, or the promise of one
  #framed = new Set<string>();     // every puzzle known to have been finished, even if its record can no longer be read
  #lying: {id: string; state: PuzzleState} | null = null;           // {id, state} of the puzzle drawn on the desk
  #request = 0;            // which picture of the desk is the latest wanted
  #printed = false; #disposed = false;
  constructor(inside: DeskHost, {puzzles, memory, size, loadImage = loadQuietly, idle = whenIdle, onFailure = () => {}}: StudyOptions) {
    Object.assign(this, {puzzles, memory, loadImage, idle, onFailure});
    this.desk = createDesk(inside, {puzzles, size});
  }
  // What of it can be seen, for the room's description.
  get shown() { const {boxes, table, hung} = this.desk.drawn; return {boxes, unfinished: table && this.puzzles.find(p => p.id === this.#lying?.id)?.title || null, hung}; }
  // Loads one small picture, once. Null if it will not come; it is asked for again another time.
  #picture(id: string) {
    if (!this.#small.has(id)) this.#small.set(id, this.loadImage(pictureUrl(id, true)).then(image => {
      if (!this.#disposed && !this.desk.has(id)) this.desk.setSmall(id, image);
      return image;
    }, () => { this.#small.delete(id); return null; }));
    return required(this.#small.get(id),'desk picture request');
  }
  // The boxes and frames, from the records. `open` is the puzzle on the table, whose pieces may be newer than its record.
  #arrange(open: TableContents | null = null) {
    for (const id of this.memory.finished()) this.#framed.add(id);
    this.desk.setBoxes(Object.fromEntries(this.puzzles.map(({id}) => [id, boxState(open?.id === id ? open : this.memory.load(id))])));
    this.desk.setFrames(this.puzzles.map(p => p.id).filter(id => this.#framed.has(id)));
  }
  // Everything as it was left. The boxes are there at once, on plain card, and the rest as its pictures come.
  async lay() {
    const request = ++this.#request;
    this.#arrange();
    const id = this.memory.open, puzzle = this.puzzles.find(p => p.id === id), record = puzzle && id ? this.memory.load(id) : null;
    const framed = Promise.all([...this.#framed].filter(id => this.puzzles.some(p => p.id === id)).map(id => this.#picture(id)));
    // A picture finished but never hung has been put away.
    if (!record || !id || !puzzle || isComplete(record.state) && record.done) this.#clear();
    else {
      const image = await this.#picture(id);
      const stale = () => this.#disposed || request !== this.#request;
      if (!image || stale()) return;
      await this.idle(); if (stale()) return;
      const sprites = makeSprites(image, cutEdges(puzzle.seed));
      await this.idle();
      if (!stale()) { this.desk.setTable(sprites, record.state); this.#lying = {id, state: record.state}; }
      for (const [canvas] of sprites.marks) canvas.width = canvas.height = 0;
    }
    await framed;
  }
  #clear() { this.desk.setTable(null, null); this.#lying = null; }
  // The rest of the lids, once the visitor is in the study.
  printLids() {
    if (this.#printed) return;
    this.#printed = true;
    Promise.all(this.puzzles.map(p => this.#picture(p.id))).catch(error => this.onFailure(error));
  }
  // As the flat table has it now: `table` is JigsawTable's onTable. Its own sprites are used, so nothing is made or waited for.
  show(table: TableContents) {
    this.#request++;
    this.#arrange(table);
    if (!table.id || table.whole) { this.#clear(); return; }
    if (this.#lying?.id === table.id && this.#lying.state === table.state) return;
    if (!table.sprites) { this.lay().catch(error => this.onFailure(error)); return; }   // they have been wiped
    this.desk.setTable(table.sprites, table.state); this.#lying = {id: table.id, state: table.state};
  }
  // Frames the picture that has just been finished, from the full one if the small one never came. Returns its place on the wall.
  hang(id: string, image: TablePicture) {
    this.#framed.add(id); this.desk.setFrames(this.puzzles.map(p => p.id).filter(id => this.#framed.has(id)));
    if (!this.desk.has(id)) this.desk.setSmall(id, image);
    return required(this.puzzles.find(p => p.id === id), 'framed puzzle').wall;
  }
  dispose() { this.#disposed = true; this.#request++; this.desk.dispose(); }
}
