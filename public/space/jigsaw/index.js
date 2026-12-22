import {cutEdges, groupOf, move, putDown, tipOut, turn} from '../../../shared/jigsaw.js';
import {pictureUrl} from '../../../shared/lakeside-puzzles.js';
import {drawTable, glideBetween, hitPiece, makeSprites, makeWood, outlines} from './table-draw.js';
import {clampView, edgeScroll, firstView, fitScale, panBy, toScreen, toTable, wholeTable, zoomAt} from './table-view.js';
import {TableInput} from './table-input.js';

const WOOD_URL = '/assets/lakeside-interior-v1/wood.webp';
const HINT = {mouse: 'Drag a piece. Double-click to turn it.', touch: 'Drag a piece. Double-tap to turn it.'};
const RISING = 90, SETTLING = 130, TURNING = 190, MOVING_VIEW = 260, STEP = 1.45;   // ms, and one press of a zoom button
const TURN_GAP = 10;                                                                 // px between a piece and its Turn button
const ease = t => 1 - (1 - t) ** 3;
const clamp01 = v => Math.min(Math.max(v, 0), 1);
const sameView = (a, b) => a.x === b.x && a.y === b.y && a.scale === b.scale;

export function loadPicture(url) {
  const image = new Image;
  image.src = url;
  return image.decode().then(() => image);
}

// The table seen from above, where the pieces are moved. It builds what it needs inside `root` and draws only when
// render(), called once a frame by whoever owns the frame loop, finds that something has changed.
export class JigsawTable {
  #open = null;            // {puzzle, state, done, sprites, shapes} while a puzzle is on the table
  #request = 0;            // which open() is the latest
  #view = null; #screen = {width: 0, height: 0};
  #held = null;            // {index, press, pointer, grab, moved, since}: grab is the pointer from the piece's centre, on the table
  #touched = -1;           // the piece the Turn button is for, or -1
  #glide = null; #viewGlide = null;
  #dirty = false; #unsaved = false; #stale = false; #warned = false;
  #wood = null; #woodAsked = false; #spare = null; #still = null; #then = 0;
  #listening = new AbortController();

  constructor({root, memory, puzzles, loadImage = loadPicture, cue = () => {}, onLeave = () => {}, onHang = () => {}, reducedMotion = false}) {
    Object.assign(this, {root, memory, puzzles, loadImage, cue, onLeave, onHang, reducedMotion});
    this.#build();
    this.input = new TableInput(this.canvas, {
      hit: point => this.#hit(point),
      together: (a, b) => !!this.#open && this.state.pieces[a].group === this.state.pieces[b].group,
      on: {
        pick: (...args) => this.#pick(...args), dragTo: (...args) => this.#dragTo(...args), drop: () => this.#drop(), turn: (...args) => this.#turn(...args),
        bare: () => this.#untouch(),
        pan: (dx, dy) => this.#look(panBy(this.#settledView(), this.#screen, dx, dy)),
        zoom: (point, factor) => this.#look(zoomAt(this.#settledView(), this.#screen, point, factor)),
      },
    });
    const page = root.ownerDocument, {signal} = this.#listening;
    page.addEventListener('visibilitychange', () => { if (page.hidden) this.#keep(); }, {signal});
    page.defaultView.addEventListener('pagehide', () => this.#keep(), {signal});
    page.defaultView.addEventListener('resize', () => this.resize(), {signal});
    if (typeof ResizeObserver === 'function') { this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(root); }
  }
  get state() { return this.#open?.state ?? null; }
  get puzzle() { return this.#open?.puzzle ?? null; }
  get view() { return this.#open ? {...(this.#viewGlide?.to ?? this.#view)} : null; }

  // ——— What stands on the page ———

  #build() {
    const page = this.root.ownerDocument, make = (tag, props = {}, attributes = {}) => {
      const node = Object.assign(page.createElement(tag), props);
      for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
      return node;
    };
    const button = (textContent, press, className = '', label) => {
      const node = make('button', {type: 'button', textContent, className}, label ? {'aria-label': label} : {});
      node.addEventListener('click', press);
      return node;
    };
    const middle = () => [this.#screen.width / 2, this.#screen.height / 2];
    const zoom = factor => this.#glideView(zoomAt(this.view, this.#screen, middle(), factor));
    this.canvas = make('canvas');
    this.line = make('p', {className: 'puzzle-line'}, {role: 'status'});
    this.turnButton = button('Turn', () => { if (this.#touched >= 0) this.#turn(this.#touched, 1); }, 'puzzle-turn');
    this.turnButton.hidden = true;
    const tools = make('div', {className: 'puzzle-tools'}), closer = make('div', {className: 'puzzle-zoom'}, {role: 'group', 'aria-label': 'View of the table'});
    closer.append(button('−', () => zoom(1 / STEP), 'puzzle-icon', 'Zoom out'), button('+', () => zoom(STEP), 'puzzle-icon', 'Zoom in'),
      button('Whole table', () => { this.#untouch(); this.#glideView(wholeTable(this.#screen)); }));
    tools.append(button('Step back', () => this.onLeave()), this.line, closer);
    this.root.append(this.canvas, this.turnButton, tools);
  }
  // One quiet line. Nothing here counts, scores or hurries.
  say(text) { this.line.textContent = text; }

  // ——— Opening and putting away ———

  // True once this puzzle is on the table; false if something else was asked for, or the table left, in the meantime.
  // Rejects, leaving the last puzzle where it was, when the picture will not load.
  async open(id) {
    const request = ++this.#request;
    this.#loadWood();
    let sprites, puzzle;
    try {
      puzzle = this.puzzles.find(p => p.id === id);
      if (!puzzle) throw new Error(`There is no puzzle called ${id}`);
      const image = await this.loadImage(pictureUrl(id));
      if (request !== this.#request) return false;
      sprites = makeSprites(image, cutEdges(puzzle.seed), this.#density() > 1 ? 1.5 : 1);
    } catch (error) {
      if (request !== this.#request) return false;
      this.say("This box won't open just now.");
      throw error;
    }
    this.#keep();
    const record = this.memory.load(id), state = record?.state ?? tipOut(crypto.getRandomValues(new Uint32Array(1))[0]);
    this.#open = {puzzle, state, done: record?.done ?? null, sprites, shapes: outlines(cutEdges(puzzle.seed))};
    this.memory.open = id;
    this.#glide = this.#viewGlide = this.#still = null; this.#touched = -1; this.#stale = false;
    this.#unsaved = !record;
    this.root.hidden = false;
    this.#measure();
    this.#view = record?.view ? clampView(record.view, this.#screen) : firstView(this.#screen);
    this.#dirty = true;
    if (!record) this.cue('tip');
    this.say(this.#warned ? '' : HINT[globalThis.matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'mouse']);
    return true;
  }
  close() {
    this.#request++;
    this.#keep();
    this.#open = this.#spare = this.#still = this.#glide = this.#viewGlide = null; this.#touched = -1;
    this.turnButton.hidden = this.root.hidden = true;
    this.say('');
  }
  dispose() {
    this.close();
    this.input.dispose(); this.observer?.disconnect(); this.#listening.abort();
    this.#wood = null;
    this.root.replaceChildren();
  }
  async #loadWood() {
    if (this.#woodAsked) return;
    this.#woodAsked = true;
    try { this.#wood = makeWood(await this.loadImage(WOOD_URL)); this.#dirty = true; } catch { this.#woodAsked = false; }
  }

  // ——— Keeping it ———

  // Whatever is in the air counts as put down where it is.
  #keep() {
    this.input.cancel();
    if (this.#open && this.#unsaved) this.#save();
  }
  #save() {
    const {puzzle, state, done} = this.#open, kept = this.memory.save(puzzle.id, {state, view: this.view, done});
    this.#unsaved = kept === 'newer';
    if (kept === 'newer') this.#stale = true;
    if (kept === 'unavailable' && !this.#warned) { this.#warned = true; this.say("This browser isn't keeping your puzzle."); }
    this.#adopt();
  }
  // Another tab has gone further. Its table replaces this one, but never out of someone's hand.
  #adopt() {
    if (!this.#stale || this.#held) return;
    this.#stale = false;
    const record = this.memory.load(this.#open.puzzle.id);
    if (!record) return;
    this.#open.state = record.state; this.#open.done = record.done;
    this.#unsaved = false; this.#glide = null; this.#touched = -1; this.#dirty = true;
  }

  // ——— Hands ———

  #hit(point) {
    return this.#open ? hitPiece(this.state, this.#open.shapes, toTable(this.#view, this.#screen, point)) : -1;
  }
  #pick(index, point, type) {
    this.#view = this.#settledView(); this.#glide = null; this.#still = null;
    this.#held = {index, press: point, pointer: point, moved: false, since: performance.now()};
    this.#grab();
    this.#touched = type === 'touch' ? index : -1;
    this.#dirty = true;
  }
  // The Turn button covers what is beside the piece, so touching the table puts it away.
  #untouch() { if (this.#touched >= 0) { this.#touched = -1; this.#dirty = true; } }
  #grab() {
    const {index, pointer} = this.#held, [x, y] = toTable(this.#view, this.#screen, pointer), p = this.state.pieces[index];
    this.#held.grab = [x - p.x, y - p.y];
  }
  #dragTo(index, dx, dy) {
    const {press} = this.#held;
    this.#held.pointer = [press[0] + dx, press[1] + dy]; this.#held.moved = true;
    this.#follow();
  }
  // Puts the held piece under the pointer, from where it should be rather than how far it has come, so nothing drifts.
  #follow() {
    if (!this.#held?.moved) return;
    const {index, pointer, grab} = this.#held, [x, y] = toTable(this.#view, this.#screen, pointer), p = this.state.pieces[index];
    this.#open.state = move(this.state, index, x - grab[0] - p.x, y - grab[1] - p.y);
    this.#unsaved = this.#dirty = true;
  }
  #drop() {
    const held = this.#held;
    if (!held) return;
    const {index, moved} = held, before = this.state, lift = this.#lift(performance.now());
    this.#held = this.#still = null; this.#dirty = true;
    if (!moved) { this.#settle(before, index, SETTLING, lift); this.#adopt(); return; }
    this.#place(before, index, SETTLING, lift);
  }
  #turn(index, direction) {
    if (!this.#open) return;
    const before = this.state, held = this.#held;
    this.#open.state = turn(before, index, direction);
    if (this.line.textContent === HINT.mouse || this.line.textContent === HINT.touch) this.say('');
    this.#still = null;
    this.#place(before, index, TURNING, 0);
    // It may have clicked home, a little way from the pointer. It goes on from there.
    if (held) this.#grab();
  }
  // The end of every move and turn: join what fits, restack, save, and ease it there from how it looked `before`.
  #place(before, index, time, lift) {
    const {state, joined} = putDown(this.state, index);
    this.#open.state = state;
    this.#settle(before, index, time, lift);
    this.#unsaved = this.#dirty = true;
    this.#save();
    this.cue(joined ? 'join' : 'rest');
  }

  // ——— Time ———

  #lift(now) { return !this.#held ? 0 : this.reducedMotion ? 1 : ease(clamp01((now - this.#held.since) / RISING)); }
  #settle(before, index, time, lift) {
    this.#glide = this.reducedMotion ? null : {moves: glideBetween(before, this.state, index), landing: new Set(lift ? groupOf(before, index) : []), from: lift, since: performance.now(), time};
  }
  // Moving the view by hand takes over from a button's glide at once, from wherever it has got to.
  #settledView() { const view = this.#view; this.#viewGlide = null; return view; }
  #look(view) {
    if (!this.#open || sameView(view, this.#view)) return;
    this.#view = view; this.#still = null; this.#unsaved = this.#dirty = true;
    this.#follow();
  }
  #glideView(to) {
    if (!this.#open) return;
    if (this.reducedMotion) { this.#look(to); return; }
    this.#viewGlide = {from: this.#view, to, since: performance.now()};
  }
  #advanceView(now) {
    if (this.#viewGlide) {
      const {from, to, since} = this.#viewGlide, t = clamp01((now - since) / MOVING_VIEW), k = ease(t);
      if (t === 1) this.#viewGlide = null;
      this.#look(t === 1 ? to : {x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, scale: from.scale * (to.scale / from.scale) ** k});
    }
    if (this.#held?.moved) this.#look(edgeScroll(this.#view, this.#screen, this.#held.pointer, this.#held.press, Math.min(now - this.#then, 50) / 1000));
  }

  // ——— Drawing ———

  #density() { return Math.min(this.root.ownerDocument.defaultView.devicePixelRatio || 1, 2); }
  #measure() {
    this.#screen = {width: this.root.clientWidth, height: this.root.clientHeight};
    return this.#screen.width > 0 && this.#screen.height > 0;
  }
  // Someone looking at the whole table goes on doing so. Otherwise the middle and the scale stay.
  resize() {
    if (!this.#open) return;
    const before = this.#screen, whole = this.view.scale <= fitScale(before);
    if (!this.#measure()) { this.#screen = before; return; }
    this.#viewGlide = null; this.#still = null; this.#dirty = true;
    this.#view = clampView(whole ? {...this.#view, scale: fitScale(this.#screen)} : this.#view, this.#screen);
    this.#follow();
  }
  render(light = null) {
    if (!this.#open) return;
    const now = performance.now();
    this.#advanceView(now);
    this.#then = now;
    const lift = this.#lift(now), glide = this.#glide, t = glide ? clamp01((now - glide.since) / glide.time) : 1;
    if (!this.#dirty) return;
    this.#dirty = t < 1 || (!!this.#held && lift < 1);
    if (t === 1) this.#glide = null;
    this.#paint(light, lift, t < 1 ? {moves: glide.moves, landing: glide.landing, left: 1 - ease(t), lift: glide.from * (1 - ease(t))} : null);
    this.#placeTurn();
  }
  #paint(light, lift, glide) {
    const {width, height} = this.#screen, density = this.#density();
    const size = [Math.round(width * density), Math.round(height * density)];
    const fit = canvas => { if (canvas.width !== size[0] || canvas.height !== size[1]) [canvas.width, canvas.height] = size; };
    fit(this.canvas);
    const {state, sprites} = this.#open, held = this.#held && {index: this.#held.index, lift};
    const scene = {state, sprites, view: this.#view, screen: this.#screen, held, light, wood: this.#wood, glide};
    const ctx = this.canvas.getContext('2d', {alpha: false});
    if (!held) { ctx.setTransform(density, 0, 0, density, 0, 0); drawTable(ctx, scene); return; }
    // Everything that is lying still is drawn once and kept, so a drag costs the held pieces alone.
    if (!this.#still) {
      this.#spare ??= this.root.ownerDocument.createElement('canvas');
      fit(this.#spare);
      const still = this.#spare.getContext('2d', {alpha: false});
      still.setTransform(density, 0, 0, density, 0, 0);
      drawTable(still, {...scene, only: 'still'});
      this.#still = this.#spare;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(this.#still, 0, 0);
    ctx.setTransform(density, 0, 0, density, 0, 0); drawTable(ctx, {...scene, only: 'held'});
  }
  // Beside the last touched piece, on whichever side has room, and out of the way while anything is held.
  #placeTurn() {
    const {turnButton: button} = this, {width, height} = this.#screen;
    let at = null;
    if (this.#touched >= 0 && !this.#held) {
      const {x, y} = this.state.pieces[this.#touched], [sx, sy] = toScreen(this.#view, this.#screen, [x, y]);
      if (sx > 0 && sy > 0 && sx < width && sy < height) at = [sx, sy];
    }
    button.hidden = !at;
    if (!at) return;
    const reach = 22 * this.#view.scale + TURN_GAP, [w, h] = [72, 44];
    const x = at[0] + reach + w < width - 8 ? at[0] + reach : at[0] - reach - w, y = Math.min(Math.max(at[1] - h / 2, 8), height - h - 8);
    button.style.transform = `translate(${Math.round(Math.max(x, 8))}px, ${Math.round(y)}px)`;
  }
}
