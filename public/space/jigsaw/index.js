import {COUNT, cutEdges, groupOf, isComplete, move, putDown, straighten, tipOut, turn} from '../../../shared/jigsaw.js';
import {pictureUrl} from '../../../shared/lakeside-puzzles.js';
import {drawLight, drawTable, glideBetween, hitPiece, intact, lightColour, makeSprites, makeWood, outlines} from './table-draw.js';
import {clampView, edgeScroll, finishedView, firstView, fitScale, panBy, toScreen, toTable, wholeTable, zoomAt} from './table-view.js';
import {TableInput} from './table-input.js';
import {Boxes} from './boxes.js';
import {boxState} from './memory.js';
import {NEUTRAL, SettlingLight, tableLight} from './table-light.js';

export {boxState, tableLight};

const WOOD_URL = '/assets/lakeside-interior-v1/wood.webp';
const HINT = {mouse: 'Drag a piece. Double-click to turn it.', touch: 'Drag a piece. Double-tap to turn it.'};
const RISING = 90, SETTLING = 130, TURNING = 190, MOVING_VIEW = 260, NEARING = 320, STEP = 1.45;   // ms, and one press of a zoom button
const STRAIGHTENING = 900, ADMIRED = 1200, SOFT = .62;                                // ms for a finished picture to turn upright, and to be left alone after it; and how much of its seams goes
const MEND_EVERY = 250, MENDS = 16;                                                  // ms between tries to repaint wiped canvases, and how many
const UNKEPT = "This browser isn't keeping your puzzle.", SHUT = "This box won't open just now.", OPENING = 'Opening the box…';
const PATIENCE = 400;                                                                // ms a picture may take before anything is said
const LID_ROOM = {width: 600, height: 500};                                          // px: a screen this narrow or this low has the button alone
const TURN_GAP = 10;                                                                 // px between a piece and its Turn button
const WASHES = 16;                                                                   // steps the window's wash is drawn in, since each draws the whole table again
const PAGE_BUTTONS = 66;                                                             // px kept at the top for the page's sound, pause and fullscreen
const ease = t => 1 - (1 - t) ** 3;
const clamp01 = v => Math.min(Math.max(v, 0), 1);
const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const discard = canvases => { for (const canvas of canvases) canvas.width = canvas.height = 0; };   // at once, not whenever they are collected
const between = (a, b, k) => ({x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, scale: a.scale * (b.scale / a.scale) ** k});
const sameView = (a, b) => a.x === b.x && a.y === b.y && a.scale === b.scale;

export function loadPicture(url) {
  const image = new Image;
  image.src = url;
  return image.decode().then(() => image);
}

// The table seen from above, where the pieces are moved. It builds what it needs inside `root` and draws only when
// render(), called once a frame by whoever owns the frame loop, finds that something has changed.
export class JigsawTable {
  #open = null;            // {puzzle, state, done, view, image, sprites, shapes} while a puzzle is on the table; view is the one it was saved with
  #request = 0;            // which puzzle asked for is the latest
  #wait = null;            // {timer, tell, told} while a full picture is on its way
  #enter = null;           // {node, ours}: where Enter was last pressed down, and whether that was in here
  #seen = new Map();       // id → the revision its box was last described from
  #refused = false;        // "This box won't open" is still showing
  #view = null;            // null until the table has a size
  #screen = {width: 0, height: 0};
  #held = null;            // {index, press, pointer, grab, moved, since}: grab is the pointer from the piece's centre, on the table
  #touched = -1;           // the piece the Turn button is for, or -1
  #glide = null; #viewGlide = null;
  #near = 1; #nearing = null;   // from 0, the whole table as it lies on the desk, to 1, the view the visitor has; and {from, to, since} on the way
  #whole = null;           // {from, straight, offered} once the picture is finished: when it straightens, and how far that has got
  #dirty = false; #unsaved = false; #stale = false;
  #unkept = false; #warned = false;   // a save has failed, and the visitor has been told
  #broken = null; #suspect = false;   // {tries, next} while canvases are wiped, and whether they might have been
  #wood = null;            // {image, sheet}, empty while it loads. A late one finds this is no longer its own
  #spare = null; #still = null; #then = 0;   // still is `spare` once everything that lies still is on it, before any light
  #light = new SettlingLight; #lit = ''; #wash = 1;   // and the colour and the wash that were last drawn
  #listening = new AbortController();

  // Of `puzzles`, only those whose pictures are ready have a box. onLeave is told why only if the table has failed. onHang(id) is asked
  // instead of onLeave from the button that hangs a finished picture; both leave it to be hung (see `whole`).
  constructor({root, memory, puzzles, loadImage = loadPicture, cue = () => {}, onLeave = () => {}, onHang = () => {}, reducedMotion = false}) {
    Object.assign(this, {root, memory, puzzles: puzzles.filter(p => p.ready !== false), loadImage, cue, onLeave, onHang, reducedMotion});
    this.#build();
    this.input = new TableInput(this.canvas, {
      hit: point => this.#hit(point),
      together: (a, b) => !!this.#open && this.state.pieces[a].group === this.state.pieces[b].group,
      on: {
        pick: (...args) => this.#pick(...args), dragTo: (...args) => this.#dragTo(...args), drop: () => this.#drop(), turn: (...args) => this.#turn(...args),
        bare: () => this.#untouch(),
        pan: (dx, dy) => this.view && this.#look(panBy(this.#settledView(), this.#screen, dx, dy)),
        zoom: (point, factor) => this.view && this.#look(zoomAt(this.#settledView(), this.#screen, point, factor)),
      },
    });
    const page = root.ownerDocument, {signal} = this.#listening;
    page.addEventListener('visibilitychange', () => { if (page.hidden) this.#keep(); else this.#returned(); }, {signal});
    page.defaultView.addEventListener('pagehide', () => this.#keep(), {signal});
    page.defaultView.addEventListener('resize', () => this.resize(), {signal});
    for (const type of ['pointerdown', 'keydown', 'wheel']) root.addEventListener(type, event => { if (!event.repeat) this.#stir(); }, {signal, capture: true, passive: true});
    page.addEventListener('keydown', event => this.#holdEnter(event), {signal, capture: true});
    if (typeof ResizeObserver === 'function') { this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(root); }
  }
  get state() { return this.#open?.state ?? null; }
  get puzzle() { return this.#open?.puzzle ?? null; }
  get view() { return this.#open && this.#view ? {...(this.#viewGlide?.to ?? this.#view)} : null; }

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
    const zoom = factor => { if (this.view) this.#glideView(zoomAt(this.view, this.#screen, middle(), factor)); };
    this.canvas = this.#watch(make('canvas'));
    this.line = make('p', {className: 'puzzle-line'}, {role: 'status'});
    this.turnButton = button('Turn', () => { if (this.#touched >= 0) this.#turn(this.#touched, 1); }, 'puzzle-turn');
    this.turnButton.hidden = true;
    this.boxes = new Boxes({
      root: this.root, puzzles: this.puzzles, small: id => this.loadImage(pictureUrl(id, true)), signal: this.#listening.signal, reducedMotion: this.reducedMotion,
      on: {pickUp: id => this.pickUp(id), open: id => { this.open(id).catch(() => {}); }, now: id => this.#stateOf(id), again: (id, state) => this.startAgain(id, state), tip: id => { this.#restart(id).catch(() => {}); }, back: () => this.back()},
    });
    this.boxes.rest.addEventListener('click', () => this.lookAtLid());
    this.lidButton = button('Look at the lid', () => this.lookAtLid());
    this.boxesButton = button('Choose another box', () => this.showBoxes());
    const tools = make('div', {className: 'puzzle-tools'}), closer = this.closer = make('div', {className: 'puzzle-zoom'}, {role: 'group', 'aria-label': 'View of the table'});
    closer.append(button('−', () => zoom(1 / STEP), 'puzzle-icon', 'Zoom out'), button('+', () => zoom(STEP), 'puzzle-icon', 'Zoom in'),
      button('Whole table', () => { this.#untouch(); this.#glideView(wholeTable(this.#screen)); }));
    this.hangButton = button('Hang it on the wall', () => { if (this.whole) this.onHang(this.whole); }, 'puzzle-hang');
    tools.append(button('Step back', () => this.onLeave()), this.hangButton, this.boxesButton, this.lidButton, this.line, closer);
    this.root.tabIndex = -1;
    this.root.append(this.canvas, this.boxes.shelf, this.boxes.rest, this.turnButton, tools, this.boxes.sheet);
  }
  // One quiet line. Nothing here counts, scores or hurries.
  say(text) { this.line.textContent = text; }
  // The invitation while the boxes are out.
  #invite() { this.say(this.puzzles.length > 1 ? 'Pick up a box to look at it.' : 'Pick up the box to look at it.'); }
  // Said beside the lid if one is in the hand, since that covers the other line.
  #refuse() { (this.boxes.raised ? this.boxes : this).say(SHUT); this.#refused = true; }
  // It has been read by the time the visitor does something else.
  #stir() {
    if (!this.#refused) return;
    this.#refused = false; this.boxes.say('');
    if (this.line.textContent === SHUT) { if (this.boxes.shown) this.#invite(); else this.say(''); }
  }

  // Most buttons here move focus to another one, perhaps outside. Enter still held down must not go on to press that.
  // Only the zoom buttons, which keep focus, may be held.
  #holdEnter(event) {
    if (event.key !== 'Enter') return;
    const node = event.target, inside = this.root.contains(node);
    if (!event.repeat) this.#enter = {node, ours: inside};
    else if ((inside || this.#enter?.ours) && !(node === this.#enter?.node && this.closer.contains(node))) event.preventDefault();
  }
  // Says so once a picture has taken a while. Asking for it again goes on with the same wait.
  #waitFor(tell = text => this.boxes.say(text)) {
    this.boxes.wait(true);
    this.#wait ??= {tell, told: false, timer: setTimeout(() => { this.#wait.told = true; tell(OPENING); }, PATIENCE)};
  }
  #waited() {
    this.boxes.wait(false);
    if (!this.#wait) return;
    const {tell, told, timer} = this.#wait;
    clearTimeout(timer); this.#wait = null;
    if (told) tell('');
  }

  // ——— Opening and putting away ———

  // Arriving at the table: the puzzle that was left out, or else the boxes. False if the visitor left in the meantime.
  // Nothing shows here until the picture comes. If that takes a while, `waiting` is given a line to show, and '' once it is over.
  // `whole` shows all of the table, whatever the view, until approach().
  async begin({waiting = () => {}, whole = false} = {}) {
    this.#near = whole && !this.reducedMotion ? 0 : 1; this.#nearing = null;
    if (this.memory.open && this.#hung(this.memory.open)) this.memory.open = null;
    const id = this.memory.open, left = this.puzzles.some(p => p.id === id);
    if (left) try { return await this.#bring(id, {waiting}); } catch { /* the boxes are still there, and this one stays the one left out */ }
    this.showBoxes();
    if (left) this.#refuse();
    return true;
  }
  // A picture finished and then left, however the page was closed, is on the wall and not on the table.
  #hung(id) { const record = this.memory.load(id); return !!record?.done && isComplete(record.state); }
  // True once this puzzle is on the table; false if something else was asked for, or the table left, in the meantime.
  // Rejects, leaving everything where it was, when the picture will not load.
  open(id) { return this.#bring(id); }
  // `fresh` tips the pieces out again, whatever was saved.
  async #bring(id, {fresh = false, waiting} = {}) {
    const request = ++this.#request, here = fresh && this.#open?.puzzle.id === id ? this.#open : null;
    this.#stir();
    this.#loadWood();
    let image, sprites, puzzle;
    try {
      puzzle = this.puzzles.find(p => p.id === id);
      if (!puzzle) throw new Error(`There is no puzzle called ${id}`);
      this.#waitFor(waiting);
      image = here?.image ?? await this.loadImage(pictureUrl(id));
      if (request !== this.#request) return false;
      sprites = here?.sprites ?? this.#sprites(image, puzzle);
    } catch (error) {
      if (request !== this.#request) return false;
      this.#waited();
      this.#refuse();
      throw error;
    }
    this.#waited();
    if (here) this.input.cancel(); else this.#keep();
    // The table in front of someone is the one they asked to tip back. If another tab is ahead of it, saving finds out.
    const record = here ?? this.memory.load(id);
    // A box restarted from the shelf may have been worked on in another tab since it was described. Those pieces stay.
    const again = fresh && (here || record?.rev === this.#seen.get(id)), state = again || !record ? tipOut(seed()) : record.state;
    if (!here) discard(this.#sheets());
    this.#open = {puzzle, state, done: record?.done ?? null, view: again ? null : record?.view ?? null, image, sprites, shapes: here?.shapes ?? outlines(cutEdges(puzzle.seed))};
    this.memory.open = id;
    this.#glide = this.#viewGlide = this.#still = this.#view = this.#whole = null; this.#touched = -1; this.#stale = false;
    this.#suspect = !!this.#broken; this.#broken = null; this.#refused = false; this.#unsaved = !record;
    this.root.hidden = false;
    const lid = this.boxes.lower();
    this.boxes.hide();
    this.#arrange();
    if (this.#measure()) this.#firstLook();
    this.#restLid(lid);
    this.#dirty = true;
    if (again) this.#save();
    if (again || !record) this.cue('tip');
    this.say(HINT[globalThis.matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'mouse']);
    this.#finish();   // in another tab, since its box was described
    this.#warn();
    this.focus();
    return true;
  }
  // Puts focus where it belongs for what is on the table.
  focus() { if (this.boxes.shown) this.boxes.focus(); else this.root.focus({preventScroll: true}); }
  // Puts away whatever is on the table, exactly as it is, and lays out the boxes.
  showBoxes() {
    if (this.whole) return;
    this.#changeMind();
    this.boxes.lower();
    const last = this.puzzle?.id;
    if (last) { this.#keep(); this.memory.open = null; }
    this.#clear();
    this.#loadWood();
    this.root.hidden = this.#refused = false;
    if (this.#measure()) this.#firstLook();
    this.boxes.show(Object.fromEntries(this.puzzles.map(({id}) => [id, this.#stateOf(id)])), last);
    this.#arrange();
    this.#invite();
    this.#dirty = true;
  }
  #stateOf(id) {
    if (this.#open?.puzzle.id === id) return boxState(this.#open);
    const record = this.memory.load(id);
    this.#seen.set(id, record?.rev);
    return boxState(record);
  }
  pickUp(id) {
    const puzzle = this.puzzles.find(p => p.id === id);
    if (puzzle && this.boxes.shown) this.boxes.raise(puzzle, this.#stateOf(id));
  }
  lookAtLid() {
    if (!this.#open || this.whole) return;
    this.input.cancel();
    this.boxes.raise(this.#open.puzzle, 'working', {picture: this.#open.image, opener: this.lidButton});
  }
  // Asks first if the pieces are not all together. A frame already on the wall is not touched by any of this.
  // `state` is how the puzzle was found to be when that was pressed.
  startAgain(id, state = this.#stateOf(id)) {
    if (state !== 'started') { this.#restart(id).catch(() => {}); return; }
    if (this.boxes.raised !== id) { if (this.puzzle?.id === id) this.lookAtLid(); else this.pickUp(id); }
    if (this.boxes.raised === id) { this.#changeMind(); this.boxes.ask(); }
  }
  #restart(id) { return this.#bring(id, {fresh: true}); }
  // Whichever puzzle was asked for is off, even if its picture then arrives.
  #changeMind() { this.#request++; this.#waited(); }
  // Closes the topmost thing: a question, a lid, or a held piece. False if there was nothing to close.
  back() {
    this.#stir();
    if (this.boxes.raised) { this.#changeMind(); this.boxes.back(); return true; }
    if (!this.#held) return false;
    this.input.cancel();
    return true;
  }
  // The buttons that are about a puzzle go when there is none, or nothing left to do to it.
  #arrange() {
    this.closer.hidden = this.boxesButton.hidden = this.lidButton.hidden = !this.#open || !!this.#whole;
    this.hangButton.hidden = !this.#whole?.offered;
  }
  // The lid lies in the top right corner wherever it would leave the table to work on.
  #restLid(from) {
    const {width, height} = this.#screen, room = width > LID_ROOM.width && height > LID_ROOM.height;
    this.boxes.setResting(this.#open && !this.#whole && room ? this.#open.puzzle : null, from);
  }
  // Lets go of the puzzle on the table and everything drawn for it.
  #clear() {
    discard(this.#sheets());
    this.#suspect = !!this.#broken; this.#stale = false; this.#touched = -1;
    this.#open = this.#whole = this.#view = this.#spare = this.#still = this.#glide = this.#viewGlide = this.#broken = null;
    this.turnButton.hidden = true;
  }
  // Lets go of everything large, since the visitor may now walk about for hours.
  close() {
    this.#changeMind();
    this.boxes.lower();
    this.putDown();
    this.#clear();
    this.boxes.hide(); this.boxes.setResting(null);
    if (this.#wood?.sheet) discard([this.#wood.sheet]);
    this.#wood = null;
    discard([this.canvas]);
    this.root.hidden = true; this.#refused = false;
    this.#light.reset(); this.#lit = '';
    this.say('');
  }
  // Comes nearer, from the whole table to the view the visitor has, or goes back. Only what is drawn changes, never the
  // view that is kept. Going back also puts down and saves. Returns the ms it will take.
  approach() { return this.#nearTo(1); }
  withdraw() { this.putDown(); return this.#nearTo(0); }
  // Whatever is in the hand goes down where it is, and is saved. A finished picture is no longer the one left out.
  putDown() {
    this.#untouch();
    this.#keep();
    if (this.whole && this.memory.open === this.whole) this.memory.open = null;
  }
  // The id of the picture on the table once it is finished, and so has only the wall to go to. Null otherwise.
  get whole() { return this.#whole ? this.#open.puzzle.id : null; }
  // What lies on the table, for the desk in the room: {id: null} with the boxes out, and null when nobody is at it. No sprites if they
  // may have been wiped.
  get onTable() {
    if (this.root.hidden) return null;
    if (!this.#open) return {id: null};
    const {puzzle, state, image, sprites} = this.#open;
    return {id: puzzle.id, state, image, sprites: this.#broken || this.#suspect ? null : sprites, whole: !!this.#whole};
  }
  get arrived() { return this.#near === 1 && !this.#nearing; }
  #nearTo(to) {
    if (this.reducedMotion || (this.#nearing?.to ?? this.#near) === to) return 0;
    this.#nearing = {from: this.#near, to, since: performance.now()}; this.#dirty = true;
    return NEARING * Math.abs(to - this.#near);
  }
  dispose() {
    this.close();
    this.input.dispose(); this.observer?.disconnect(); this.#listening.abort();
    this.root.replaceChildren();
  }
  async #loadWood() {
    if (this.#wood) return;
    const wood = this.#wood = {};
    try {
      const image = await this.loadImage(WOOD_URL);
      if (wood !== this.#wood) return;
      Object.assign(wood, {image, sheet: this.#watch(makeWood(image))});
      this.#still = null; this.#dirty = true;
    } catch { if (wood === this.#wood) this.#wood = null; }
  }
  #sprites(image, puzzle) {
    const sprites = makeSprites(image, cutEdges(puzzle.seed), this.#density() > 1 ? 1.5 : 1);
    for (const [canvas] of sprites.marks) this.#watch(canvas);
    return sprites;
  }

  // ——— When the browser wipes a canvas ———

  // A graphics crash, or a phone short of memory, can empty any canvas, seen or not. Each one says so for itself, if the
  // browser says so at all. Whichever it is, everything is painted again, from the pictures.
  #watch(canvas) {
    const wiped = () => { if (this.#marks().some(([mine]) => mine === canvas) || canvas === this.canvas || canvas === this.#spare) this.#broken = {tries: 0, ...this.#broken, next: 0}; };
    canvas.addEventListener('contextlost', wiped); canvas.addEventListener('contextrestored', wiped);
    return canvas;
  }
  #marks() { return [...this.#open?.sprites.marks ?? [], ...this.#wood?.sheet ? [[this.#wood.sheet, 0, 0]] : []]; }
  // The canvases that belong to the puzzle on the table.
  #sheets() { return [...this.#open?.sprites.marks.map(([canvas]) => canvas) ?? [], ...this.#spare ? [this.#spare] : []]; }
  // Not every browser says so. Nothing seen on coming back to the page is trusted until render() has looked.
  #returned() {
    if (!this.#open && !this.boxes.shown) return;
    if (this.#spare) discard([this.#spare]);
    this.#still = this.#spare = null; this.#suspect = this.#dirty = true;
  }
  // True once there is something to draw with. The pieces, the view and whatever is held are not touched. If it goes on
  // failing the visitor is stood up, their pieces saved, rather than left at an empty table.
  #mend(now) {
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
    if (++broken.tries > MENDS) { this.#keep(); this.onLeave(new Error('The table can no longer be drawn.')); return false; }
    try {
      if (this.canvas.getContext('2d', {alpha: false}).isContextLost?.()) return false;
      // The old ones go first. Waiting for them to be collected would hold several sets at once on a phone short of memory.
      discard([...this.#sheets(), ...this.#wood?.sheet ? [this.#wood.sheet] : []]);
      if (this.#open) {
        this.#open.sprites = this.#sprites(this.#open.image, this.#open.puzzle);
        this.#open.sprites.sync(this.state);
      }
      if (this.#wood?.image) this.#wood.sheet = this.#watch(makeWood(this.#wood.image));
      if (!intact(this.#marks())) return false;
    } catch { return false; }
    this.#broken = this.#still = this.#spare = null; this.#dirty = true;
    return true;
  }

  // ——— Keeping it ———

  // Whatever is in the air counts as put down where it is.
  #keep() {
    this.input.cancel();
    // A finished picture is saved in any case, since that finds out whether another window has started it again.
    if (this.#open && (this.#unsaved || this.#whole)) this.#save();
  }
  #save() {
    const {puzzle, state, done} = this.#open, kept = this.memory.save(puzzle.id, {state, view: this.view, done});
    this.#unsaved = kept === 'newer';
    if (kept === 'newer') this.#stale = true;
    if (kept === 'unavailable') this.#unkept = true;
    this.#adopt();
  }
  // Said once, and only on a table that is staying: a save made on the way out leaves it for the next one.
  #warn() {
    if (this.#open && !this.boxes.raised && this.#unkept && !this.#warned) { this.#warned = true; this.say(UNKEPT); }
  }
  // Another tab has gone further. Its table replaces this one, but never out of someone's hand.
  #adopt() {
    if (!this.#stale || this.#held) return;
    this.#stale = false;
    const record = this.memory.load(this.#open.puzzle.id);
    if (!record) return;
    const whole = isComplete(record.state);
    // A finished picture that has been put straight stays so.
    this.#open.state = whole && this.#whole?.straight ? straighten(record.state) : record.state; this.#open.done = record.done;
    this.#unsaved = false; this.#glide = this.#still = null; this.#touched = -1; this.#dirty = true;
    if (!whole) this.#unfinish();
    this.#finish();
  }

  // ——— Hands ———

  #hit(point) {
    return this.view && !this.#whole ? hitPiece(this.state, this.#open.shapes, toTable(this.#view, this.#screen, point)) : -1;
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
    if (this.#held) this.#grab();
  }
  // The end of every move and turn: join what fits, restack, save, and ease it there from how it looked `before`.
  #place(before, index, time, lift) {
    const {state, joined} = putDown(this.state, index);
    this.#open.state = state;
    if (isComplete(state)) this.#open.done ??= Date.now();   // kept with the join itself, so that a page closed now still has its frame
    this.#settle(before, index, time, lift);
    this.#unsaved = this.#dirty = true;
    this.#save();
    this.cue(joined ? 'join' : 'rest');
    this.#finish(time);
  }

  // ——— The last piece ———

  // From here on nothing can be done to it but to hang it, whichever tab it was finished in. `after` lets the last piece land.
  #finish(after = 0) {
    if (!this.#open || this.#whole || !isComplete(this.state)) return;
    if (this.#held) {
      // Joined while it was still in the hand. It goes down where it joined, and the pointer has nothing more to say about it.
      if (this.#glide) Object.assign(this.#glide, {from: this.#lift(performance.now()), landing: new Set(this.state.order)});
      this.#held = this.#still = null; this.input.cancel();
      this.#adopt();
      if (this.#whole || !isComplete(this.state)) return;
    }
    this.#whole = {from: performance.now() + (this.reducedMotion ? 0 : after), straight: false, offered: false};
    if (!this.#open.done) { this.#open.done = Date.now(); this.#save(); if (!this.#whole) return; }
    this.#changeMind(); this.boxes.lower();
    const active = this.root.ownerDocument.activeElement, going = [...this.closer.children, this.boxesButton, this.lidButton, this.turnButton, this.boxes.rest];
    if (going.includes(active)) this.focus();   // the button to come takes it from there
    this.#touched = -1; this.#dirty = true;
    this.#arrange(); this.#restLid();
    this.say('');
  }
  // Another window has tipped it out again, so it is an ordinary puzzle here too.
  #unfinish() {
    if (!this.#whole) return;
    this.#whole = this.#viewGlide = null;
    if (this.root.ownerDocument.activeElement === this.hangButton) this.focus();
    this.#arrange(); this.#restLid();
  }
  // It turns upright in the middle of the table and comes near, and its seams soften. After a while there is a button.
  #advanceWhole(now) {
    const whole = this.#whole;
    if (!whole || whole.offered || now < whole.from) return;
    if (!whole.straight) {
      const before = this.state;
      whole.straight = true; whole.from = now;
      this.#open.state = straighten(before);
      this.#glide = this.reducedMotion ? null : {moves: glideBetween(before, this.state, COUNT / 2 + 10), landing: new Set, from: 0, since: now, time: STRAIGHTENING};
      this.#still = null; this.#unsaved = this.#dirty = true;
      this.#glideView(finishedView(this.#screen), STRAIGHTENING);
      this.#save();
      if (this.#whole !== whole) return;
      this.cue('finish');
    }
    if (now < whole.from + (this.reducedMotion ? 0 : STRAIGHTENING) + ADMIRED) return;
    whole.offered = true;
    this.#arrange();
    if (this.root.ownerDocument.activeElement === this.root) this.hangButton.focus({preventScroll: true});
  }
  // 0–1 of the way there. It takes as long as the turn.
  #softened(now) { return !this.#whole?.straight ? 0 : this.reducedMotion ? 1 : ease(clamp01((now - this.#whole.from) / STRAIGHTENING)); }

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
  #glideView(to, time = MOVING_VIEW) {
    if (!this.view) return;
    if (this.reducedMotion) { this.#look(to); return; }
    this.#viewGlide = {from: this.#view, to, since: performance.now(), time};
  }
  #advanceNear(now) {
    if (!this.#nearing) return;
    const {from, to, since} = this.#nearing, t = clamp01((now - since) / (NEARING * Math.abs(to - from)));
    this.#near = t === 1 ? to : from + (to - from) * t;
    if (t === 1) this.#nearing = null;
    this.#dirty = true;
  }
  #advanceView(now) {
    if (this.#viewGlide) {
      const {from, to, since, time} = this.#viewGlide, t = clamp01((now - since) / time), k = ease(t);
      if (t === 1) this.#viewGlide = null;
      this.#look(t === 1 ? to : between(from, to, k));
    }
    if (this.#held?.moved) this.#look(edgeScroll(this.#view, this.#screen, this.#held.pointer, this.#held.press, Math.min(now - this.#then, 50) / 1000));
  }

  // ——— Drawing ———

  #density() { return Math.min(this.root.ownerDocument.defaultView.devicePixelRatio || 1, 2); }
  #measure() {
    this.#screen = {width: this.root.clientWidth, height: this.root.clientHeight};
    return this.#screen.width > 0 && this.#screen.height > 0;
  }
  // Where the table is seen from at first. It needs to know the size of the screen.
  #firstLook() { this.#view = this.#open?.view ? clampView(this.#open.view, this.#screen) : firstView(this.#screen); }
  // A size of nothing is waited out. Someone looking at the whole table goes on doing so. Otherwise the middle and the scale stay.
  resize() {
    if (!this.#open && !this.boxes.shown) return;
    const before = this.#screen, seen = this.view, whole = seen?.scale <= fitScale(before);
    if (!this.#measure()) { this.#screen = before; return; }
    this.#viewGlide = null; this.#still = null; this.#dirty = true;
    this.#restLid();
    if (!seen) { this.#firstLook(); return; }
    if (this.#whole?.straight) { this.#view = finishedView(this.#screen); return; }
    this.#view = clampView(whole ? {...this.#view, scale: fitScale(this.#screen)} : this.#view, this.#screen);
    this.#follow();
  }
  // light is what tableLight() made of the room's.
  render(light = NEUTRAL) {
    if (!this.#open && !this.boxes.shown) return;
    // It may have been opened before the page had laid it out.
    if (!this.#view) this.resize();
    if (!this.#view) return;
    const now = performance.now();
    this.#warn();
    if (!this.#mend(now)) return;
    this.#advanceNear(now);
    this.#advanceWhole(now);
    this.#advanceView(now);
    this.#then = now;
    const relit = this.#relight(light, now);
    const lift = this.#lift(now), glide = this.#glide, t = glide ? clamp01((now - glide.since) / glide.time) : 1;
    if (!this.#dirty && !relit) return;
    const moved = this.#dirty;
    this.#dirty = t < 1 || !!this.#nearing || (!!this.#held && lift < 1);
    if (t === 1) this.#glide = null;
    this.#paint(moved, lift, t < 1 ? {moves: glide.moves, landing: glide.landing, left: 1 - ease(t), lift: glide.from * (1 - ease(t))} : null, SOFT * this.#softened(now));
    this.#placeTurn();
  }
  // Goes on toward the room's light. True once that would show.
  #relight(light, now) {
    this.#light.follow(light, now, this.#near, this.#nearing?.to === 0);
    const lit = this.#light.tint.map(v => Math.round(v * 255)).join(), wash = Math.round(this.#light.wash * WASHES) / WASHES;
    // The wash lies under the pieces, so all of them are drawn again; while one is in the hand, not until it is put down.
    if (wash !== this.#wash) { this.#wash = wash; this.#dirty = true; }
    if (lit === this.#lit) return false;
    this.#lit = lit; this.root.style.setProperty('--light', lightColour(this.#light.tint));
    return true;
  }
  // `moved` is false if only the light has changed.
  #paint(moved, lift, glide, soft) {
    const {width, height} = this.#screen, density = this.#density();
    const size = [Math.round(width * density), Math.round(height * density)];
    const fit = canvas => { if (canvas.width !== size[0] || canvas.height !== size[1]) [canvas.width, canvas.height] = size; };
    fit(this.canvas);
    const {state, sprites} = this.#open ?? {state: null}, held = this.#held && {index: this.#held.index, lift};
    const view = this.#near === 1 ? this.#view : between(wholeTable(this.#screen), this.#view, this.#near * this.#near * (3 - 2 * this.#near));
    const scene = {state, sprites, view, screen: this.#screen, held, light: {tint: this.#light.tint, wash: this.#wash}, wood: this.#wood?.sheet, glide, soft};
    const ctx = this.canvas.getContext('2d', {alpha: false});
    if (!held && moved) { this.#still = null; ctx.setTransform(density, 0, 0, density, 0, 0); drawTable(ctx, scene); return; }
    // Everything that is lying still is drawn once and kept, so a drag costs the held pieces alone, and a change of light nothing but itself.
    if (!this.#still) {
      this.#spare ??= this.#watch(this.root.ownerDocument.createElement('canvas'));
      fit(this.#spare);
      const still = this.#spare.getContext('2d', {alpha: false});
      still.setTransform(density, 0, 0, density, 0, 0);
      drawTable(still, {...scene, only: 'still'});
      this.#still = this.#spare;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(this.#still, 0, 0);
    ctx.setTransform(density, 0, 0, density, 0, 0);
    if (held) drawTable(ctx, {...scene, only: 'held'}); else drawLight(ctx, this.#light.tint, this.#screen);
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
    const x = at[0] + reach + w < width - 8 ? at[0] + reach : at[0] - reach - w, y = Math.min(Math.max(at[1] - h / 2, PAGE_BUTTONS), height - h - 8);
    button.style.transform = `translate(${Math.round(Math.max(x, 8))}px, ${Math.round(y)}px)`;
  }
}
