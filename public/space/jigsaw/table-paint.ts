import type {TableScreen, Puzzle, TableLight, TableDrawing, TablePicture, PictureLoader} from './types.ts';
import type {PuzzleState} from '../../../shared/jigsaw.ts';
import type {Mark, Sprites} from './table-draw.ts';
import type {TableCanvas, TableRoot} from './dom.ts';
import {paintImage, tableWindow, context} from './dom.ts';
export interface PaintCut {puzzle: Puzzle; image: TablePicture; sprites: Sprites}

import {cutEdges} from '../../../shared/jigsaw.ts';
import {drawLight, drawTable, intact, lightColour, makeSprites, makeWood} from './table-draw.ts';
import {SettlingLight} from './table-light.ts';

const WOOD_URL = '/assets/lakeside-interior-v1/wood.webp';
const MEND_EVERY = 250, MENDS = 16;                  // ms between tries to repaint wiped canvases, and how many
const WASHES = 16;                                   // steps the window's wash is drawn in, since each draws the whole table again
const discard = (canvases: TableScreen[]) => { for (const canvas of canvases) canvas.width = canvas.height = 0; };   // at once, not whenever they are collected

// Paints the table on `canvas`, in the room's light, and owns everything large that takes: the cut pieces, the wood and the picture of what
// lies still. It knows nothing of hands, moves or saving. Each frame, once mend() finds the canvases sound and due() finds something to
// draw, draw() is told what is where.
export class TablePaint {
  declare loadImage: PictureLoader;
  declare canvas: TableCanvas;
  declare root: TableRoot;
  declare onLost: () => void;

  #cut: PaintCut | null = null;             // {image, puzzle, sprites} for the puzzle on the table. Whoever holds one need not look inside
  #wood: {image?: TablePicture; sheet?: HTMLCanvasElement} | null = null;            // {image, sheet}, empty while it loads. A late one finds this is no longer its own
  #spare: TableCanvas | null = null; #still: TableCanvas | null = null;   // still is `spare` once everything that lies still is on it, before any light
  #light = new SettlingLight; #lit = ''; #wash = 1;   // and the colour and the wash that were last drawn
  #dirty = false;
  #broken: {tries: number; next: number} | null = null; #suspect = false;   // {tries, next} while canvases are wiped, and whether they might have been

  // root is given the light's colour as --light. onLost is called if the canvases stay wiped whatever is done.
  constructor({canvas, root, loadImage, onLost}: {canvas: TableCanvas; root: TableRoot; loadImage: PictureLoader; onLost: () => void}) {
    Object.assign(this, {canvas, root, loadImage, onLost});
    this.#watch(canvas);
  }

  // ——— What there is to paint with ———

  // The puzzle's pieces, cut from its picture and ready to be laid. Throws if they cannot be.
  cut(image: TablePicture, puzzle: Puzzle) { return {image, puzzle, sprites: this.#sprites(image, puzzle)}; }
  // Puts those pieces on the table, or none, and lets go of the last ones. Wiped ones that stay are looked at again.
  lay(cut: PaintCut | null) {
    if (cut !== this.#cut || !cut) { discard(this.#sheets()); this.#spare = null; this.#cut = cut; }
    this.#suspect = !!this.#broken; this.#broken = this.#still = null;
  }
  // Null if they may have been wiped.
  get sprites() { return this.#broken || this.#suspect ? null : this.#cut?.sprites ?? null; }
  async loadWood() {
    if (this.#wood) return;
    const wood = this.#wood = {};
    try {
      const image = await this.loadImage(WOOD_URL);
      if (wood !== this.#wood) return;
      Object.assign(wood, {image, sheet: this.#watch(makeWood(image))});
      this.renew();
    } catch { if (wood === this.#wood) this.#wood = null; }
  }
  // Lets go of everything large, and of the light as it was.
  close() {
    this.lay(null);
    if (this.#wood?.sheet) discard([this.#wood.sheet]);
    this.#wood = null;
    discard([this.canvas]);
    this.#light.reset(); this.#lit = '';
  }
  #sprites(image: TablePicture, puzzle: Puzzle) {
    const sprites = makeSprites(image, cutEdges(puzzle.seed), this.#density() > 1 ? 1.5 : 1);
    for (const [canvas] of sprites.marks) this.#watch(canvas);
    return sprites;
  }
  #density() { return Math.min(tableWindow(this.root.ownerDocument).devicePixelRatio || 1, 2); }

  // ——— When the browser wipes a canvas ———

  // A graphics crash, or a phone short of memory, can empty any canvas, seen or not. Each one says so for itself, if the
  // browser says so at all. Whichever it is, everything is painted again, from the pictures.
  #watch<T extends EventTarget>(source: T) {
    const canvas: EventTarget = source;
    const wiped = () => { if (this.#marks().some(([mine]) => mine === canvas) || canvas === this.canvas || canvas === this.#spare) this.#broken = {tries: 0, ...this.#broken, next: 0}; };
    canvas.addEventListener('contextlost', wiped); canvas.addEventListener('contextrestored', wiped);
    return source;
  }
  #marks(): Mark[] { return [...this.#cut?.sprites.marks ?? [], ...this.#wood?.sheet ? [[this.#wood.sheet, 0, 0] satisfies Mark] : []]; }
  // The canvases that belong to the puzzle on the table.
  #sheets() { return [...this.#cut?.sprites.marks.map(([canvas]) => canvas) ?? [], ...this.#spare ? [this.#spare] : []]; }
  // Not every browser says so. Nothing seen on coming back to the page is trusted until mend() has looked.
  suspect() {
    if (this.#spare) discard([this.#spare]);
    this.#still = this.#spare = null; this.#suspect = this.#dirty = true;
  }
  // True once there is something to draw with, for the pieces as they are in `state`.
  mend(now: number, state: PuzzleState | null) {
    if (this.#suspect) {
      this.#suspect = false;
      let sound = false;
      try { sound = intact(this.#marks()); } catch { /* not even that could be drawn */ }
      if (!sound) this.#broken ??= {tries: 0, next: 0};
    }
    const broken = this.#broken;
    if (!broken) return true;
    if (now < broken.next || broken.tries > MENDS) return false;
    broken.next = now + MEND_EVERY;
    if (++broken.tries > MENDS) { this.onLost(); return false; }
    try {
      if (context(this.canvas, {alpha: false}).isContextLost?.()) return false;
      // The old ones go first. Waiting for them to be collected would hold several sets at once on a phone short of memory.
      discard([...this.#sheets(), ...this.#wood?.sheet ? [this.#wood.sheet] : []]);
      if (this.#cut) {
        this.#cut.sprites = this.#sprites(this.#cut.image, this.#cut.puzzle);
        if (state) this.#cut.sprites.sync(state);
      }
      if (this.#wood?.image) this.#wood.sheet = this.#watch(makeWood(this.#wood.image));
      if (!intact(this.#marks())) return false;
    } catch { return false; }
    this.#broken = this.#spare = null; this.renew();
    return true;
  }

  // ——— Drawing ———

  // Something looks different: only what is in the hand or on its way, or with renew() what lay still as well.
  touch() { this.#dirty = true; }
  renew() { this.#still = null; this.#dirty = true; }
  // Goes on toward the room's light, which is what tableLight() made of it; near and back are SettlingLight's. True if there is anything to draw.
  due(now: number, light: TableLight, near: number, back: boolean) {
    this.#light.follow(light, now, near, back);
    const lit = this.#light.tint.map(v => Math.round(v * 255)).join(), wash = Math.round(this.#light.wash * WASHES) / WASHES;
    // The wash lies under the pieces, so all of them are drawn again; while one is in the hand, not until it is put down.
    if (wash !== this.#wash) { this.#wash = wash; this.#dirty = true; }
    if (lit === this.#lit) return this.#dirty;
    this.#lit = lit; this.root.style.setProperty?.('--light', lightColour(this.#light.tint));
    return true;
  }
  // scene is drawTable's {state, view, screen, held, glide, soft}. `moving` is true if the next frame will differ again.
  draw(scene: TableDrawing, moving: boolean) {
    const moved = this.#dirty, {width, height} = scene.screen, density = this.#density();
    this.#dirty = moving;
    const size = [Math.round(width * density), Math.round(height * density)];
    const fit = (canvas: TableScreen) => { if (canvas.width !== size[0] || canvas.height !== size[1]) [canvas.width, canvas.height] = size; };
    fit(this.canvas);
    const all = {...scene, sprites: this.#cut?.sprites, light: {tint: this.#light.tint, wash: this.#wash}, wood: this.#wood?.sheet}, ctx = context(this.canvas, {alpha: false});
    // Only the light can have changed if nothing moved.
    if (!scene.held && moved) { this.#still = null; ctx.setTransform(density, 0, 0, density, 0, 0); drawTable(ctx, all); return; }
    // Everything that is lying still is drawn once and kept, so a drag costs the held pieces alone, and a change of light nothing but itself.
    if (!this.#still) {
      this.#spare ??= this.#watch(this.root.ownerDocument.createElement('canvas'));
      fit(this.#spare);
      const still = context(this.#spare, {alpha: false});
      still.setTransform(density, 0, 0, density, 0, 0);
      drawTable(still, {...all, only: 'still'});
      this.#still = this.#spare;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); paintImage(ctx, this.#still, 0, 0);
    ctx.setTransform(density, 0, 0, density, 0, 0);
    if (scene.held) drawTable(ctx, {...all, only: 'held'}); else drawLight(ctx, all.light.tint, scene.screen);
  }
}
