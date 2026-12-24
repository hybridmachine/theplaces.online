import type {Puzzle, TableLight, Glide, BoxState, PictureLoader, PuzzleCue, OpenPuzzle, TableOptions, HeldPiece} from './types.ts';
import type {PuzzleView, PuzzleState} from '../../../shared/jigsaw.ts';
import {required} from '../../../shared/guards.ts';
import type {TableBounds, TableCanvas, TableElement, TableRoot} from './dom.ts';
import {bounds, keyEvent, tableWindow, tableControls} from './dom.ts';
import type {JigsawMemory} from './memory.ts';

import {COUNT, cutEdges, groupOf, isComplete, move, putDown, straighten, tipOut, turn} from '../../../shared/jigsaw.ts';
import {pictureUrl} from '../../../shared/lakeside-puzzles.ts';
import {glideBetween, hitPiece, loadPicture, outlines, slideOn} from './table-draw.ts';
import {BUTTONS, between, ease, sameView, clampView, edgeScroll, finishedView, firstView, fitScale, panBy, toScreen, toTable, turnSpot, wholeTable, zoomAt} from './table-view.ts';
import {TableInput} from './table-input.ts';
import {Speech, TableKeys, WORDS, describePiece, nearestPiece} from './table-keys.ts';
import {Boxes} from './boxes.ts';
import {boxState} from './memory.ts';
import {NEUTRAL, clamp01, tableLight} from './table-light.ts';
import {TablePaint} from './table-paint.ts';

export {boxState, describePiece, loadPicture, nearestPiece, tableLight};

const HINT = {mouse: 'Drag a piece. Double-click to turn it.', touch: 'Drag a piece. Double-tap to turn it.', keys: 'Arrow keys choose a piece. Space lifts it. R turns it.'};
const RISING = 90, SETTLING = 130, TURNING = 190, MOVING_VIEW = 260, NEARING = 320, STEP = 1.45;   // ms, and one press of a zoom button
const STRAIGHTENING = 900, ADMIRED = 1200, SOFT = .62;                                // ms for a finished picture to turn upright, and to be left alone after it; and how much of its seams goes
const UNKEPT = "This browser isn't keeping your puzzle.", SHUT = "This box won't open just now.", OPENING = 'Opening the box…';
const PATIENCE = 400;                                                                // ms a picture may take before anything is said
const LID_ROOM = {width: 600, height: 500};                                          // px: a screen this narrow or this low has the button alone
const TURN_GAP = 10;                                                                 // px between a piece and its Turn button
const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];

// The table seen from above, where the pieces are moved. It builds what it needs inside `root` and draws only when
// render(), called once a frame by whoever owns the frame loop, finds that something has changed.
export class JigsawTable {
  input: TableInput;
  declare canvas: TableCanvas;
  declare tools: TableElement;
  declare line: TableElement;
  declare boxes: Boxes;
  declare memory: JigsawMemory;
  declare observer: ResizeObserver;
  declare root: TableRoot;
  declare loadImage: PictureLoader;
  declare onLeave: (why?: Error) => void;
  declare spoken: TableElement;
  declare turnButton: TableElement;
  declare puzzles: Puzzle[];
  declare lidButton: TableElement;
  declare boxesButton: TableElement;
  declare closer: TableElement;
  declare hangButton: TableElement;
  declare onHang: (id: string) => void;
  declare cue: (name: PuzzleCue) => void;

  #open: OpenPuzzle | null = null;            // {puzzle, state, done, view, image, cut, shapes} while a puzzle is on the table; view is the one it was saved with
  #request = 0;            // which puzzle asked for is the latest
  #wait: {timer: ReturnType<typeof setTimeout>; told: boolean; tell: (text: string) => void} | null = null;            // {timer, tell, told} while a full picture is on its way
  #enter: {node: EventTarget | null; ours: boolean} | null = null;           // {node, ours}: where Enter was last pressed down, and whether that was in here
  #seen = new Map<string, number | undefined>();       // id → the revision its box was last described from
  #refused = false;        // "This box won't open" is still showing
  #view: PuzzleView | null = null;            // null until the table has a size
  #screen = {width: 0, height: 0};
  #held: HeldPiece | null = null;            // {index, press, pointer, grab, moved, since}: grab is the pointer from the piece's centre, on the table. By key, {index, keys: true, moved, since}
  #touched = -1;           // the piece the Turn button is for, or -1
  #glide: Glide | null = null;
  #viewGlide: {from: PuzzleView; to: PuzzleView; since: number; time: number} | null = null;
  #near = 1; #nearing: {from: number; to: number; since: number} | null = null;   // from 0, the whole table as it lies on the desk, to 1, the view the visitor has; and {from, to, since} on the way
  #whole: {from: number; straight: boolean; offered: boolean} | null = null;           // {from, straight, offered} once the picture is finished: when it straightens, and how far that has got
  #unsaved = false; #stale = false;
  #unkept = new Set<string>(); #warned = new Set<string>();   // ids of the puzzles that can't be saved, and of those the visitor has been told of
  #speech: Speech; #keys: TableKeys; #hinted = false;    // and whether the keys have been mentioned, for this puzzle
  #paint: TablePaint; #then = 0;       // what draws it, which is told whenever something looks different
  #still = false;          // reduced motion
  #listening = new AbortController();

  // Of `puzzles`, only those whose pictures are ready have a box. onLeave is told why only if the table has failed. onHang(id) is asked
  // instead of onLeave from the button that hangs a finished picture; both leave it to be hung (see `whole`).
  constructor({root, memory, puzzles, loadImage = loadPicture, cue = () => {}, onLeave = () => {}, onHang = () => {}, reducedMotion = false}: TableOptions) {
    Object.assign(this, {root, memory, puzzles: puzzles.filter(p => p.ready !== false), loadImage, cue, onLeave, onHang}); this.#still = reducedMotion;
    const {speech, paint} = this.#build();
    this.#speech = speech; this.#paint = paint;
    this.input = new TableInput(this.canvas, {
      hit: point => this.#hit(point),
      together: (a, b) => !!this.#open && this.#open.state.pieces[a].group === this.#open.state.pieces[b].group,
      on: {
        pick: (...args) => this.#pick(...args), dragTo: (...args) => this.#dragTo(...args), drop: () => this.#drop(), turn: (...args) => this.#turn(...args),
        bare: () => this.#untouch(), press: () => { this.#keys.point(); if (this.#held?.keys) this.#letGo(); },
        pan: (dx, dy) => this.view && this.#look(panBy(this.#settledView(), this.#screen, dx, dy)),
        zoom: (point, factor) => this.view && this.#look(zoomAt(this.#settledView(), this.#screen, point, factor)),
      },
    });
    this.#keys = new TableKeys(this.canvas, {speech: this.#speech, buttons: [this.tools, this.line], lid: this.boxes.rest, on: {
      look: () => ({state: this.#whole ? null : this.state, view: this.view, screen: this.#screen, shapes: this.#open?.shapes, held: this.#held, top: BUTTONS}),
      used: () => this.#mention(), choose: () => { this.#touched = -1; this.#paint.renew(); },
      lift: index => { this.#glide = null; this.#held = {index, keys: true, moved: false, since: performance.now()}; this.#paint.renew(); },
      put: () => this.#letGo(), nudge: (dx, dy) => this.#nudge(dx, dy), turn: (...args) => this.#turn(...args),
      zoom: way => this.#zoomBy(way), whole: () => this.#showWhole(), see: view => { if (this.view && !sameView(view, this.view)) this.#glideView(view); },
    }});
    const page = root.ownerDocument, {signal} = this.#listening;
    page.addEventListener('visibilitychange', () => { if (page.hidden) this.#keep(); else if (this.#open || this.boxes.shown) this.#paint.suspect(); }, {signal});
    tableWindow(page).addEventListener('pagehide', () => this.#keep(), {signal});
    tableWindow(page).addEventListener('storage', event => { if (this.#open && 'key' in event && typeof event.key === 'string' && this.memory.isKey(event.key, this.#open.puzzle.id)) this.#heard(); }, {signal});
    tableWindow(page).addEventListener('resize', () => this.resize(), {signal});
    for (const type of ['pointerdown', 'keydown', 'wheel']) root.addEventListener(type, event => { if (!('repeat' in event && event.repeat)) this.#stir(); }, {signal, capture: true, passive: true});
    page.addEventListener('keydown', event => this.#holdEnter(event), {signal, capture: true});
    if (typeof ResizeObserver === 'function' && root instanceof Element) { this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(root); }
  }
  get state() { return this.#open?.state ?? null; }
  get puzzle() { return this.#open?.puzzle ?? null; }
  get reducedMotion() { return this.#still; }
  // It may be asked for at any time. Whatever is moving is then where it was going.
  set reducedMotion(still: boolean) {
    if (still === this.#still) return;
    this.#still = this.boxes.reducedMotion = still;
    if (!still) return;
    if (this.#nearing) { this.#near = this.#nearing.to; this.#nearing = null; }
    if (this.#viewGlide) { const {to} = this.#viewGlide; this.#viewGlide = null; this.#look(to); }
    this.#glide = null; this.#paint.renew();
    for (const moving of this.root.getAnimations?.({subtree: true}) ?? []) moving.finish();
  }
  get view() { return this.#open && this.#view ? {...(this.#viewGlide?.to ?? this.#view)} : null; }

  // ——— What stands on the page ———

  #build() {
    const {make,button,canvas,line,spoken,tools,closer} = tableControls(this.root);
    Object.assign(this, {canvas,line,spoken,tools,closer});
    // If it can no longer be painted the visitor is stood up, their pieces saved, rather than left at an empty table.
    const paint = new TablePaint({canvas: this.canvas, root: this.root, loadImage: this.loadImage, onLost: () => { this.#keep(); this.onLeave(new Error('The table can no longer be drawn.')); }});

    const speech = new Speech(this.spoken);
    this.turnButton = button('Turn', () => { if (this.#touched >= 0) this.#turn(this.#touched, 1); }, 'puzzle-turn');
    this.turnButton.hidden = true;
    this.boxes = new Boxes({
      root: this.root, puzzles: this.puzzles, small: id => this.loadImage(pictureUrl(id, true)), signal: this.#listening.signal, reducedMotion: this.reducedMotion, spoken: this.spoken,
      on: {speak: text => this.#speech.say(text), pickUp: (id: string) => this.pickUp(id), open: (id: string) => { this.open(id).catch(() => {}); }, now: id => this.#stateOf(id), again: (id, state) => this.startAgain(id, state), tip: id => { this.#restart(id).catch(() => {}); }, back: () => this.back()},
    });
    this.boxes.rest.addEventListener('click', () => this.lookAtLid());
    this.lidButton = button('Look at the lid', () => this.lookAtLid());
    this.boxesButton = button('Choose another box', () => this.showBoxes());

    closer.append(button('−', () => this.#zoomBy(-1), 'puzzle-icon', 'Zoom out'), button('+', () => this.#zoomBy(1), 'puzzle-icon', 'Zoom in'),
      button('Whole table', () => this.#showWhole()));
    this.hangButton = button('Hang it on the wall', () => { if (this.whole) this.onHang(this.whole); }, 'puzzle-hang');
    tools.append(button('Step back', () => this.onLeave()), this.hangButton, this.boxesButton, this.lidButton, this.line, closer);
    this.root.tabIndex = -1;
    this.root.append(this.canvas, this.boxes.shelf, this.boxes.rest, this.turnButton, tools, this.boxes.sheet, make('p', {id: 'puzzle-keys', className: 'sr-only', textContent: WORDS.keys, hidden: true}), this.spoken);
    return {speech, paint};
  }
  // One quiet line. Nothing here counts, scores or hurries. A hint is not said aloud: the table's own description has more.
  say(text: string, aloud = true) { this.line.textContent = text; if (aloud && text && !Object.values(HINT).includes(text)) this.#speech.say(text); }
  // The keys take the place of the usual hint once someone has used one.
  #mention() {
    if (this.#hinted || !this.#open || this.#whole) return;
    this.#hinted = true;
    if (!this.line.textContent || Object.values(HINT).includes(this.line.textContent ?? '')) this.say(HINT.keys);
  }
  #hintOver() { if (Object.values(HINT).includes(this.line.textContent ?? '')) this.say(''); }
  // While the boxes are out.
  get #invitation() { return this.puzzles.length > 1 ? 'Pick up a box to look at it.' : 'Pick up the box to look at it.'; }
  // Said beside the lid if one is in the hand, since that covers the other line.
  #refuse() { (this.boxes.raised ? this.boxes : this).say(SHUT); this.#refused = true; }
  // It has been read by the time the visitor does something else.
  #stir() {
    if (!this.#refused) return;
    this.#refused = false; this.boxes.say('');
    if (this.line.textContent === SHUT) this.say(this.boxes.shown ? this.#invitation : '', false);
  }

  // Most buttons here move focus to another one, perhaps outside. Enter still held down must not go on to press that.
  // Only the zoom buttons, which keep focus, may be held.
  #holdEnter(event: Event) {
    if (!keyEvent(event) || event.key !== 'Enter') return;
    const node = event.target, inside = this.root.contains(node);
    if (!event.repeat) this.#enter = {node, ours: inside};
    else if ((inside || this.#enter?.ours) && !(node === this.#enter?.node && this.closer.contains(node))) event.preventDefault();
  }
  // Says so once a picture has taken a while. Asking for it again goes on with the same wait.
  #waitFor(tell = (text: string) => this.boxes.say(text)) {
    this.boxes.wait(true);
    this.#wait ??= {tell, told: false, timer: setTimeout(() => { if (this.#wait) { this.#wait.told = true; tell(OPENING); } }, PATIENCE)};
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
  async begin({waiting = (_text: string) => {}, whole = false} = {}) {
    this.#near = whole && !this.reducedMotion ? 0 : 1; this.#nearing = null;
    if (this.memory.open && this.#hung(this.memory.open)) this.memory.open = null;
    const id = this.memory.open, left = this.puzzles.some(p => p.id === id);
    if (left && id) try { return await this.#bring(id, {waiting}); } catch { /* the boxes are still there, and this one stays the one left out */ }
    this.showBoxes(left);
    return true;
  }
  // A picture finished and then left, however the page was closed, is on the wall and not on the table.
  #hung(id: string) { const record = this.memory.load(id); return !!record?.done && isComplete(record.state); }
  // True once this puzzle is on the table; false if something else was asked for, or the table left, in the meantime.
  // Rejects, leaving everything where it was, when the picture will not load.
  open(id: string) { return this.#bring(id); }
  // `fresh` tips the pieces out again, whatever was saved.
  async #bring(id: string, {fresh = false, waiting = undefined}: {fresh?: boolean; waiting?: (text: string) => void} = {}) {
    const request = ++this.#request, here = fresh && this.#open?.puzzle.id === id ? this.#open : null;
    this.#stir();
    this.#paint.loadWood();
    let image, cut, puzzle;
    try {
      puzzle = this.puzzles.find(p => p.id === id);
      if (!puzzle) throw new Error(`There is no puzzle called ${id}`);
      // What a later version keeps cannot be opened here, and fresh pieces in its place could not be kept.
      const readable = () => { if (!here && this.memory.ahead(id)) throw new Error(`${id} was kept by a later version`); };
      readable();
      this.#waitFor(waiting);
      image = here?.image ?? await this.loadImage(pictureUrl(id));
      if (request !== this.#request) return false;
      readable();
      cut = here?.cut ?? this.#paint.cut(image, puzzle);
    } catch (error) {
      if (request !== this.#request) return false;
      this.#waited();
      if (!waiting) this.#refuse();   // on arriving, begin() has the boxes to show first
      throw error;
    }
    this.#waited();
    this.#speech.hush();
    if (here) this.#letGo(); else this.#keep();
    // The table in front of someone is the one they asked to tip back. If another tab is ahead of it, saving finds out.
    const record = here ?? this.memory.load(id);
    // A box restarted from the shelf may have been worked on in another tab since it was described. Those pieces stay.
    const again = fresh && (here || record?.rev === this.#seen.get(id)), state = again || !record ? tipOut(seed()) : record.state;
    this.#paint.lay(cut);
    this.#open = {puzzle, state, done: record?.done ?? null, view: again ? null : record?.view ?? null, image, cut, shapes: here?.shapes ?? outlines(cutEdges(puzzle.seed))};
    this.memory.open = id;
    this.#glide = this.#viewGlide = this.#view = this.#whole = null; this.#touched = -1; this.#stale = false;
    this.#refused = this.#hinted = this.#unsaved = false;
    this.#keys.forget();
    this.root.hidden = false;
    const lid = this.boxes.lower();
    this.boxes.hide();
    this.#arrange();
    if (this.#measure()) this.#firstLook();
    this.#restLid(lid);
    this.#paint.touch();
    // Saved as it is tipped out, so that another window opening the same box has these pieces and not its own.
    if (again || !record) { this.#save(!again); this.cue('tip'); }
    this.say(HINT[globalThis.matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'mouse']);
    this.#finish();   // in another tab, since its box was described
    this.#warn();
    this.focus();
    return true;
  }
  // While it is being laid out or left nothing on it can be pressed, focused or heard. What is said then is said once it can be.
  shut() { this.root.inert = true; this.#speech.hold(); }
  wake() { this.root.inert = false; this.#speech.release(); this.focus(); }
  // Puts focus where it belongs for what is on the table.
  focus() { if (this.boxes.shown) this.boxes.focus(); else if (this.#whole?.offered) this.hangButton.focus({preventScroll: true}); else this.canvas.focus({preventScroll: true}); }
  // Puts away whatever is on the table, exactly as it is, and lays out the boxes. `refused` if they are there because one would not open.
  showBoxes(refused = false) {
    if (this.whole) return;
    this.#changeMind();
    this.boxes.lower();
    const last = this.puzzle?.id;
    if (last) this.#keep();
    if (this.whole) return;   // what was in the hand was the last piece
    if (last) this.memory.open = null;
    this.#clear();
    this.#paint.loadWood();
    this.root.hidden = this.#refused = false;
    if (this.#measure()) this.#firstLook();
    this.boxes.show(Object.fromEntries(this.puzzles.map(({id}) => [id, this.#stateOf(id)])), last);
    this.#arrange();
    if (refused) { this.#refuse(); this.#speech.say(this.#invitation); } else this.say(this.#invitation);
    this.#paint.touch();
  }
  #stateOf(id: string): BoxState {
    if (this.#open?.puzzle.id === id) return boxState(this.#open);
    const record = this.memory.load(id);
    this.#seen.set(id, record?.rev);
    return !record && this.memory.ahead(id) ? 'ahead' : boxState(record);
  }
  pickUp(id: string) {
    const puzzle = this.puzzles.find(p => p.id === id);
    if (puzzle && this.boxes.shown) this.boxes.raise(puzzle, this.#stateOf(id));
  }
  lookAtLid() {
    if (!this.#open || this.whole) return;
    this.#letGo();
    if (this.whole) return;   // that was the last piece
    this.boxes.raise(this.#open.puzzle, 'working', {picture: this.#open.image, opener: this.lidButton});
  }
  // Asks first if the pieces are not all together. A frame already on the wall is not touched by any of this.
  // `state` is how the puzzle was found to be when that was pressed.
  startAgain(id: string, state: BoxState | 'working' = this.#stateOf(id)) {
    if (state !== 'started') { this.#restart(id).catch(() => {}); return; }
    if (this.boxes.raised !== id) { if (this.puzzle?.id === id) this.lookAtLid(); else this.pickUp(id); }
    if (this.boxes.raised === id) { this.#changeMind(); this.boxes.ask(); }
  }
  #restart(id: string) { return this.#bring(id, {fresh: true}); }
  // Whichever puzzle was asked for is off, even if its picture then arrives.
  #changeMind() { this.#request++; this.#waited(); }
  // Closes the topmost thing: a question, a lid, or a held piece. False if there was nothing to close.
  back() {
    this.#stir();
    if (this.boxes.raised) { this.#changeMind(); this.boxes.back(); return true; }
    if (!this.#held) return false;
    this.#letGo();
    return true;
  }
  // The buttons that are about a puzzle go when there is none, or nothing left to do to it.
  #arrange() {
    this.closer.hidden = this.boxesButton.hidden = this.lidButton.hidden = !this.#open || !!this.#whole;
    this.hangButton.hidden = !this.#whole?.offered;
    this.#keys.offer(this.#whole?.offered ? null : this.#open?.puzzle.title ?? null);
  }
  // The lid lies in the top right corner wherever it would leave the table to work on.
  #restLid(from?: TableBounds | null) {
    const {width, height} = this.#screen, room = width > LID_ROOM.width && height > LID_ROOM.height;
    this.boxes.setResting(this.#open && !this.#whole && room ? this.#open.puzzle : null, from);
  }
  // Lets go of the puzzle on the table and everything drawn for it.
  #clear() {
    this.#paint.lay(null);
    this.#stale = false; this.#touched = -1;
    this.#open = this.#whole = this.#view = this.#glide = this.#viewGlide = null;
    this.turnButton.hidden = true; this.#keys.forget(); this.#arrange();
  }
  // Lets go of everything large, since the visitor may now walk about for hours.
  close() {
    this.#changeMind();
    this.boxes.lower();
    this.putDown();
    this.#clear();
    this.boxes.hide(); this.boxes.setResting(null);
    this.#paint.close();
    this.root.hidden = true; this.#refused = false;
    this.say(''); this.#speech.hush();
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
  get whole() { return this.#whole && this.#open ? this.#open.puzzle.id : null; }
  // What lies on the table, for the desk in the room: {id: null} with the boxes out, and null when nobody is at it. No sprites if they
  // may have been wiped.
  get onTable() {
    if (this.root.hidden) return null;
    if (!this.#open) return {id: null};
    const {puzzle, state, image} = this.#open;
    return {id: puzzle.id, state, image, sprites: this.#paint.sprites, whole: !!this.#whole};
  }
  get arrived() { return this.#near === 1 && !this.#nearing; }
  #nearTo(to: number) {
    if ((this.#nearing?.to ?? this.#near) === to) return 0;
    // Then it is simply near. Going back, the table fades as it is.
    if (this.reducedMotion) { if (to) { this.#near = 1; this.#paint.touch(); } return 0; }
    this.#nearing = {from: this.#near, to, since: performance.now()}; this.#paint.touch();
    return NEARING * Math.abs(to - this.#near);
  }
  // The page is let go of first, so that whatever fails after that leaves nothing listening.
  dispose() {
    this.#listening.abort(); this.#keys.dispose(); this.observer?.disconnect();
    try { this.close(); this.input.dispose(); } finally { this.root.replaceChildren(); }
  }

  // ——— Keeping it ———

  // Whatever is in the air counts as put down where it is.
  #keep() {
    this.#letGo();
    // A finished picture is saved in any case, since that finds out whether another window has started it again.
    if (this.#open && (this.#unsaved || this.#whole)) this.#save();
  }
  // A box just `opened` that can't be kept is not yet worth a word: nothing has been done to it.
  #save(opened = false) {
    if (!this.#open) return;
    const {puzzle, state, done} = this.#open, kept = this.memory.save(puzzle.id, {state, view: this.view, done}), lost = kept === 'unavailable';
    this.#unsaved = kept === 'newer' || opened && lost;
    if (kept === 'newer') this.#stale = true;
    if (!lost) this.#unkept.delete(puzzle.id); else if (!opened) this.#unkept.add(puzzle.id);
    this.#adopt();
  }
  // Whose saves fail when this one's does: all of them once the browser keeps nothing, and otherwise its own alone.
  #alike(id: string) { return this.memory.available ? [id] : this.puzzles.map(p => p.id); }
  // Said once, and only to someone who can see it: a save made on the way out leaves it for the next visit.
  #warn() {
    const id = this.puzzle?.id;
    if (!id) return;
    const alike = this.#alike(id);
    if (!alike.some(one => this.#unkept.has(one)) || this.#warned.has(id) || this.root.inert || this.root.ownerDocument.hidden || this.boxes.raised) return;
    for (const one of alike) this.#warned.add(one);
    this.say(UNKEPT);
  }
  // Another window has saved this puzzle. Nothing is done if it has simply gone further: that is found out at the next save. But if both
  // saved at once, the one that was written over takes up the other's pieces now, and one written over by older ones saves again.
  #heard() {
    if (!this.#open) return;
    const how = this.memory.overtaken(this.#open.puzzle.id);
    if (how === 'replaced') { this.#stale = true; this.#adopt(); }
    else if (how) { this.#unsaved = true; if (!this.#held) this.#save(); }
  }
  // Another tab has gone further. Its table replaces this one, but never out of someone's hand.
  #adopt() {
    if (!this.#open || !this.#stale || this.#held) return;
    this.#stale = false;
    const record = this.memory.load(this.#open.puzzle.id);
    if (!record) return;
    const whole = isComplete(record.state);
    // A finished picture that has been put straight stays so.
    this.#open.state = whole && this.#whole?.straight ? straighten(record.state) : record.state; this.#open.done = record.done;
    this.#unsaved = !!this.view && !(record.view && sameView(this.view, record.view));   // it is still seen from here
    this.#glide = null; this.#touched = -1; this.#paint.renew();
    if (!whole) this.#unfinish();
    this.#finish();
  }

  // ——— Hands ———

  #hit(point: readonly number[]) {
    return this.#view && this.#open && !this.#whole ? hitPiece(this.#open.state, this.#open.shapes, toTable(this.#view, this.#screen, point)) : -1;
  }
  // Puts down whatever is in the hand, whichever way it was picked up.
  #letGo() { this.input.cancel(); if (this.#held) this.#drop(); }
  // One step for a piece lifted by key.
  #nudge(dx: number, dy: number) {
    if (!this.#open || !this.#held) return;
    const {index} = this.#held, before = this.#open.state, after = move(before, index, dx, dy);
    if (after.pieces[index].x === before.pieces[index].x && after.pieces[index].y === before.pieces[index].y) return;
    this.#open.state = after; this.#held.moved = this.#unsaved = true;
    this.#glide = this.reducedMotion ? null : slideOn(this.#glide, before, after, index, performance.now()); this.#paint.touch();
  }
  #pick(index: number, point: number[], type: string) {
    this.#view = this.#settledView(); this.#glide = null;
    this.#held = {index, press: point, pointer: point, moved: false, since: performance.now()};
    this.#grab();
    this.#touched = type === 'touch' ? index : -1;
    this.#keys.point(index);
    this.#paint.renew();
  }
  // The Turn button covers what is beside the piece, so touching the table puts it away.
  #untouch() { if (this.#touched >= 0) { this.#touched = -1; this.#paint.touch(); } }
  #grab() {
    if (!this.#open || !this.#held || this.#held.keys || !this.#view) return;
    const {index, pointer} = this.#held, [x, y] = toTable(this.#view, this.#screen, pointer), p = this.#open.state.pieces[index];
    this.#held.grab = [x - p.x, y - p.y];
  }
  #dragTo(index: number, dx: number, dy: number) {
    if (!this.#held || this.#held.keys) return;
    const {press} = this.#held;
    this.#held.pointer = [press[0] + dx, press[1] + dy]; this.#held.moved = true;
    this.#follow();
  }
  // Puts the held piece under the pointer, from where it should be rather than how far it has come, so nothing drifts.
  #follow() {
    if (!this.#open || !this.#view || !this.#held?.moved || this.#held.keys || !this.#held.grab) return;
    const {index, pointer, grab} = this.#held, [x, y] = toTable(this.#view, this.#screen, pointer), p = this.#open.state.pieces[index];
    this.#open.state = move(this.#open.state, index, x - grab[0] - p.x, y - grab[1] - p.y);
    this.#unsaved = true; this.#paint.touch();
  }
  #drop() {
    const held = this.#held;
    if (!held || !this.#open) return;
    const {index, moved} = held, before = this.#open.state, lift = this.#lift(performance.now());
    this.#held = null; this.#paint.renew();
    if (held.keys) this.#hintOver();
    if (!moved) { this.#settle(before, index, SETTLING, lift); if (held.keys) this.#speech.say(WORDS.down); this.#adopt(); return; }
    this.#place(before, index, SETTLING, lift, held.keys && WORDS.down);
  }
  #turn(index: number, direction: number) {
    if (!this.#open) return;
    const before = this.#open.state;
    this.#open.state = turn(before, index, direction);
    this.#hintOver();
    this.#paint.renew();
    this.#place(before, index, TURNING, 0, this.#keys.shown && WORDS.turned);
    // It may have clicked home, a little way from the pointer. It goes on from there.
    if (this.#held?.pointer) this.#grab();
  }
  // The end of every move and turn: join what fits, restack, save, and ease it there from how it looked `before`. `said` is for when nothing joined.
  #place(before: PuzzleState, index: number, time: number, lift: number, said: false | string | undefined) {
    if (!this.#open) return;
    const {state, joined} = putDown(this.#open.state, index);
    this.#open.state = state;
    if (isComplete(state)) this.#open.done ??= Date.now();   // kept with the join itself, so that a page closed now still has its frame
    this.#settle(before, index, time, lift);
    this.#unsaved = true; this.#paint.touch();
    if (joined) this.#speech.say(WORDS.joined);
    else if (said) this.#speech.say(said);
    this.#save();
    this.cue(joined ? 'join' : 'rest');
    this.#finish(time);
  }

  // ——— The last piece ———

  // From here on nothing can be done to it but to hang it, whichever tab it was finished in. `after` lets the last piece land.
  #finish(after = 0) {
    if (!this.#open || this.#whole || !isComplete(this.#open.state)) return;
    if (this.#held) {
      // Joined while it was still in the hand. It goes down where it joined, and the pointer has nothing more to say about it.
      if (this.#glide) Object.assign(this.#glide, {from: this.#lift(performance.now()), landing: new Set(this.#open.state.order)});
      this.#held = null; this.#paint.renew(); this.input.cancel();
      this.#adopt();
      if (this.#whole || !isComplete(this.#open.state)) return;
    }
    this.#whole = {from: performance.now() + (this.reducedMotion ? 0 : after), straight: false, offered: false};
    if (!this.#open.done) { this.#open.done = Date.now(); this.#save(); if (!this.#whole) return; }
    this.#changeMind(); this.boxes.lower();
    const active = this.root.ownerDocument.activeElement, going = [...this.closer.children, this.boxesButton, this.lidButton, this.turnButton, this.boxes.rest];
    if (going.some(node => node === active)) this.focus();   // the button to come takes it from there
    this.#touched = -1; this.#keys.forget(); this.#paint.renew();
    this.#arrange(); this.#restLid();
    this.say(''); this.#speech.say(WORDS.whole);
  }
  // Another window has tipped it out again, so it is an ordinary puzzle here too.
  #unfinish() {
    if (!this.#whole) return;
    this.#whole = this.#viewGlide = null;
    if (this.root.ownerDocument.activeElement === this.hangButton) this.focus();
    this.#arrange(); this.#restLid();
  }
  // It turns upright in the middle of the table and comes near, and its seams soften. After a while there is a button.
  #advanceWhole(now: number) {
    const whole = this.#whole;
    if (!this.#open || !whole || whole.offered || now < whole.from) return;
    if (!whole.straight) {
      const before = this.#open.state;
      whole.straight = true; whole.from = now;
      this.#open.state = straighten(before);
      this.#glide = this.reducedMotion ? null : {moves: glideBetween(before, this.#open.state, COUNT / 2 + 10), landing: new Set, from: 0, since: now, time: STRAIGHTENING};
      this.#unsaved = true; this.#paint.renew();
      this.#glideView(finishedView(this.#screen), STRAIGHTENING);
      this.#save();
      if (this.#whole !== whole) return;
      this.cue('finish');
    }
    if (now < whole.from + (this.reducedMotion ? 0 : STRAIGHTENING) + ADMIRED) return;
    whole.offered = true;
    const waiting = [this.root, this.canvas].some(node => node === this.root.ownerDocument.activeElement);
    this.#arrange();
    if (waiting) this.focus();
  }
  // 0–1 of the way there. It takes as long as the turn.
  #softened(now: number) { return !this.#whole?.straight ? 0 : this.reducedMotion ? 1 : ease(clamp01((now - this.#whole.from) / STRAIGHTENING)); }

  // ——— Time ———

  #lift(now: number) { return !this.#held ? 0 : this.reducedMotion ? 1 : ease(clamp01((now - this.#held.since) / RISING)); }
  #settle(before: PuzzleState, index: number, time: number, lift: number) {
    if (!this.#open) return;
    this.#glide = this.reducedMotion ? null : {moves: glideBetween(before, this.#open.state, index), landing: new Set(lift ? groupOf(before, index) : []), from: lift, since: performance.now(), time};
  }
  // Moving the view by hand takes over from a button's glide at once, from wherever it has got to.
  #settledView() { const view = this.#view; this.#viewGlide = null; return required(view, 'puzzle view'); }
  #look(view: PuzzleView) {
    if (!this.#open || this.#view && sameView(view, this.#view)) return;
    this.#view = view; this.#unsaved = true; this.#paint.renew();
    this.#follow();
  }
  #glideView(to: PuzzleView, time = MOVING_VIEW) {
    if (!this.#open || !this.#view) return;
    if (this.reducedMotion) { this.#look(to); return; }
    this.#viewGlide = {from: this.#view, to, since: performance.now(), time};
  }
  // About the piece the keys have chosen, or else the middle.
  #zoomBy(way: number) {
    if (!this.view) return;
    const {width, height} = this.#screen, view = zoomAt(this.view, this.#screen, this.#keys.at ?? [width / 2, height / 2], STEP ** way);
    if (this.#whole) this.#glideView(view); else this.#keys.keepClear(view);
  }
  #showWhole() { this.#untouch(); this.#glideView(wholeTable(this.#screen)); }
  #advanceNear(now: number) {
    if (!this.#nearing) return;
    const {from, to, since} = this.#nearing, t = clamp01((now - since) / (NEARING * Math.abs(to - from)));
    this.#near = t === 1 ? to : from + (to - from) * t;
    if (t === 1) this.#nearing = null;
    this.#paint.touch();
  }
  #advanceView(now: number) {
    if (this.#viewGlide) {
      const {from, to, since, time} = this.#viewGlide, t = clamp01((now - since) / time), k = ease(t);
      if (t === 1) this.#viewGlide = null;
      this.#look(t === 1 ? to : between(from, to, k));
    }
    if (this.#view && this.#held?.moved && !this.#held.keys) this.#look(edgeScroll(this.#view, this.#screen, this.#held.pointer, this.#held.press, Math.min(now - this.#then, 50) / 1000));
  }

  // ——— Drawing ———

  #measure() {
    this.#screen = {width: this.root.clientWidth, height: this.root.clientHeight};
    return this.#screen.width > 0 && this.#screen.height > 0;
  }
  // Where the table is seen from at first. It needs to know the size of the screen.
  #firstLook() { this.#view = this.#open?.view ? clampView(this.#open.view, this.#screen) : firstView(this.#screen); }
  // A size of nothing is waited out. Someone looking at the whole table goes on doing so. Otherwise the middle and the scale stay.
  resize() {
    if (!this.#open && !this.boxes.shown) return;
    const before = this.#screen, seen = this.view, whole = seen && seen.scale <= fitScale(before);
    if (!this.#measure()) { this.#screen = before; return; }
    this.#viewGlide = null; this.#paint.renew();
    const onLid = this.root.ownerDocument.activeElement === this.boxes.rest;
    this.#restLid();
    if (onLid && this.boxes.rest.hidden) this.focus();
    if (!seen || !this.#view) { this.#firstLook(); return; }
    if (this.#whole?.straight) { this.#view = finishedView(this.#screen); return; }
    this.#view = clampView(whole ? {...this.#view, scale: fitScale(this.#screen)} : this.#view, this.#screen);
    this.#follow();
    if (this.#keys.shown) this.#keys.keepClear();
  }
  // light is what tableLight() made of the room's.
  render(light: TableLight = NEUTRAL) {
    if (!this.#open && !this.boxes.shown) return;
    // It may have been opened before the page had laid it out.
    if (!this.#view) this.resize();
    if (!this.#view) return;
    const now = performance.now();
    this.#warn();
    if (!this.#paint.mend(now, this.state)) return;
    this.#advanceNear(now);
    this.#advanceWhole(now);
    this.#advanceView(now);
    this.#then = now;
    if (!this.#paint.due(now, light, this.#near, this.#nearing?.to === 0)) return;
    const lift = this.#lift(now), glide = this.#glide, t = glide ? clamp01((now - glide.since) / glide.time) : 1;
    if (t === 1) this.#glide = null;
    this.#paint.draw({
      state: this.state, screen: this.#screen, held: this.#held && {index: this.#held.index, lift}, soft: SOFT * this.#softened(now), chosen: this.#keys.mark(),
      view: this.#near === 1 ? this.#view : between(wholeTable(this.#screen), this.#view, this.#near * this.#near * (3 - 2 * this.#near)),
      glide: glide && t < 1 ? {moves: glide.moves, landing: glide.landing, left: 1 - (glide.even ? t : ease(t)), lift: glide.from * (1 - ease(t))} : null,
    }, t < 1 || !!this.#nearing || (!!this.#held && lift < 1));
    this.#placeTurn();
  }
  // Beside the last touched piece, on whichever side has room, and out of the way while anything is held.
  #placeTurn() {
    const {turnButton: button} = this, {width, height} = this.#screen;
    let at = null;
    if (this.#touched >= 0 && !this.#held && this.#open && this.#view) {
      const {x, y} = this.#open.state.pieces[this.#touched], [sx, sy] = toScreen(this.#view, this.#screen, [x, y]);
      if (sx > 0 && sy > 0 && sx < width && sy < height) at = [sx, sy];
    }
    button.hidden = !at;
    if (!at || !this.#view) return;
    // The buttons below take a second row where one is too narrow, so where they begin is measured.
    const {rest} = this.boxes, edge = bounds, {top} = edge(this.root);
    const [x, y] = turnSpot(at, 22 * this.#view.scale + TURN_GAP, this.#screen, {bottom: edge(this.tools).top - top, lid: rest.hidden ? null : edge(rest)});
    button.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }
}
