import type {Puzzle, BoxState, TablePicture} from './types.ts';
import type {TableBounds, TableElement, TableRoot} from './dom.ts';
import {pointerEvent, tableWindow, bounds} from './dom.ts';
import {required} from '../../../shared/guards.ts';

type Action = 'open' | 'tip' | 'back' | 'again';
type Answer = [label: string, action: Action];
export type LidState = BoxState | 'working';
export interface BoxOptions {
  root: TableRoot;
  puzzles: readonly Puzzle[];
  small(id: string): Promise<TablePicture>;
  signal: AbortSignal;
  spoken?: TableElement | null;
  reducedMotion?: boolean;
  on: {
    speak?(text: string): void;
    pickUp(id: string): void;
    open(id: string): void;
    tip(id: string): void;
    back(): void;
    again(id: string, state: LidState): void;
    now(id: string): BoxState;
  };
}

// The puzzle boxes lying on the table, the lid in someone's hands and the lid left out for reference. This holds the
// elements, the question and where focus goes; index.js decides what each answer does to the pieces.
const SAID = {closed: 'Still in its box', started: 'Just as you left it', finished: 'On the wall', ahead: ''};   // what a later version keeps can't be read, so nothing is claimed of it
const AGAIN: Answer = ['Start again', 'again'], DOWN: Answer = ['Put it down', 'back'];
// Start again is always last. Leaving the pieces alone then takes its place, so that no second press there can tip them
// out. The layouts in style.css rely on this order.
const ANSWERS: Record<LidState | 'asking', Answer[]> = {
  closed: [['Open this box', 'open'], DOWN], ahead: [['Open this box', 'open'], DOWN], started: [['Carry on with this one', 'open'], DOWN, AGAIN], finished: [DOWN, AGAIN],
  working: [DOWN, AGAIN], asking: [['Tip them back in', 'tip'], ['Leave them as they are', 'back']],
};
const BEAT = 500;   // ms before new answers can be pressed. The second tap of a double tap may land on one
const REACH = 44, REST = 1500;   // px and ms. Pieces are never tipped out by a press this near the one before, unless it comes this long after
const FLIGHT = {duration: 300, easing: 'cubic-bezier(.2,.75,.3,1)'};

export class Boxes {
  shelf: TableElement;
  rest: TableElement;
  sheet: TableElement;
  side: TableElement;
  question: TableElement;
  line: TableElement;
  actions: TableElement;
  declare root: TableRoot;
  declare small: BoxOptions['small'];
  declare reducedMotion: boolean;
  declare puzzles: readonly Puzzle[];
  declare on: BoxOptions['on'];
  declare spoken: TableElement | null;

  #raised: {id: string; state: LidState; thing: TableElement | null; openers: (TableElement | false | null)[]} | null = null;          // {id, state, thing, openers} while a lid is in the hand; thing is the box or lid it came from
  #boxes = new Map<string, {button: TableElement; said: TableElement}>();      // id → {button, said}, made the first time they are shown
  #small = new Map<string, TablePicture | Promise<TablePicture>>();      // id → its small picture, or the promise of one
  #waiting = new Map<string, Map<string, TableElement>>();    // id → the empty places its picture will go, by which lid they are on: 'box', 'rest' or 'sheet'. A new lid's takes the old one's
  #resting: string | null = null;         // the id of the puzzle whose lid lies at the side
  #last: TableElement | null | undefined = null;            // the box that was put away last, where focus starts
  #began: {at: number; on: EventTarget | null; soon: boolean} | null = null;           // {at, on, soon} of the pointer last going down, until that press is over: when, what was right under it, and whether it came too soon in the same place
  #before: {id: number; x: number; y: number; ended: number; lost?: boolean} | null = null;          // {id, x, y, ended, lost} of the last press, kept for the next: which pointer, where it went down, when it was lifted, and whether the window has changed since

  // `on` is told pickUp(id), open(id), again(id, state), tip(id) and back(), which closes the question or the lid, and is asked now(id), how
  // that puzzle is at the moment. small(id) resolves to a picture. `signal` ends its listening to the page.
  // `spoken` is what speaks for the table, which goes on doing so while a lid is up, and speak(text) has it say something.
  constructor({root, puzzles, small, on, signal, spoken = null, reducedMotion = false}: BoxOptions) {
    Object.assign(this, {root, puzzles, small, on, spoken, reducedMotion});
    this.shelf = this.#make('div', {className: 'puzzle-shelf', hidden: true}, {role: 'group', 'aria-labelledby': 'puzzle-shelf-title'});
    this.rest = this.#make('button', {type: 'button', className: 'puzzle-rest', hidden: true});
    this.sheet = this.#make('div', {className: 'puzzle-sheet', hidden: true}, {role: 'dialog', 'aria-labelledby': 'puzzle-lid-title'});
    this.side = this.#make('div', {className: 'puzzle-side'});
    this.question = this.#make('h3', {id: 'puzzle-question', textContent: 'Tip these pieces back in the box?', hidden: true});
    this.line = this.#make('p', {className: 'puzzle-said'});
    this.actions = this.#make('div', {className: 'puzzle-actions'}, {role: 'group'});
    this.side.append(this.question, this.line, this.actions);
    // Once a button has judged it, a press is over, whatever it was on.
    root.addEventListener('click', () => { this.#began = null; }, {signal});
    root.addEventListener('pointerdown', event => {
      if (!pointerEvent(event)) return;
      const {timeStamp: at, clientX: x, clientY: y, pointerId: id} = event, before = this.#before;
      const soon = !!before && (before.lost || Math.hypot(x - before.x, y - before.y) <= REACH) && !(at - before.ended >= REST);
      this.#began = {at, on: root.ownerDocument.elementFromPoint(x, y), soon};
      this.#before = {id, x, y, ended: NaN};
    }, {signal, capture: true, passive: true});
    // A press may be let go anywhere on the page, or outside it.
    const view = tableWindow(root.ownerDocument);
    for (const type of ['pointerup', 'pointercancel']) view.addEventListener(type, event => { if ('pointerId' in event && this.#before && this.#before.id === event.pointerId) this.#before.ended = event.timeStamp; }, {signal, capture: true, passive: true});
    // Places in a window of another size cannot be compared, so the next press counts as in the same place.
    view.addEventListener('resize', () => { if (this.#before) this.#before.lost = true; }, {signal});
  }
  get shown() { return !this.shelf.hidden; }
  get raised() { return this.#raised?.id ?? null; }
  get asking() { return !this.question.hidden; }

  #make(tag: string, props: object = {}, attributes: Record<string, string> = {}) {
    const node = Object.assign(this.root.ownerDocument.createElement(tag), props);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return node;
  }

  // Takes the press that a click ends. A key or a screen reader has none, only the click, whose detail is 0. What was under
  // the pointer may not be what is pressed: a browser gives a touch to the nearest button within the finger's reach.
  #press(event: Event) { const press = 'detail' in event && event.detail ? this.#began : null; this.#began = null; return press; }

  // ——— A lid and its picture ———

  // The title is there from the start, on plain card, and the picture comes when it can. Only the one in the hand is
  // a heading: the others are inside buttons.
  #lid({id, title}: Puzzle, {on, picture = this.#small.get(id)}: {on: string; picture?: TablePicture | Promise<TablePicture>}) {
    const heading = on === 'sheet';
    const tag = heading ? 'div' : 'span', lid = this.#make(tag, {className: 'puzzle-lid'}), place = this.#make('span', {className: 'puzzle-picture'}), name = this.#make(tag, {className: 'puzzle-name'});
    name.append(this.#make(heading ? 'h2' : 'span', {textContent: title, ...(heading && {id: 'puzzle-lid-title'})}), this.#make('small', {textContent: '200 pieces'}));
    lid.append(place, name);
    if (picture && !(picture instanceof Promise)) this.#print(place, picture, '');
    else this.#waiting.set(id, (this.#waiting.get(id) ?? new Map<string, TableElement>()).set(on, place));
    return lid;
  }
  #print(place: TableElement, {src}: TablePicture, className: string) { place.append(this.#make('img', {src, alt: '', draggable: false, className})); }
  // Asks for whichever of these pictures a lid is waiting for. One that fails is asked for again another time.
  #fetch(ids: Iterable<string>) {
    for (const id of ids) {
      if (this.#small.has(id) || !this.#waiting.has(id)) continue;
      const coming = this.small(id);
      this.#small.set(id, coming);
      coming.then(picture => {
        this.#small.set(id, picture);
        for (const place of this.#waiting.get(id)?.values() ?? []) this.#print(place, picture, 'fresh');
        this.#waiting.delete(id);
      }, () => { this.#small.delete(id); });
    }
  }
  // Moves something from where it was last seen, so that picking up and putting down read as one box or lid.
  #fly(node: TableElement, from: TableBounds | null | undefined) {
    if (this.reducedMotion || !from?.width) return;
    const to = bounds(node);
    if (!to.width) return;
    const [dx, dy] = [from.left + from.width / 2 - to.left - to.width / 2, from.top + (from.height ?? 0) / 2 - to.top - to.height / 2];
    node.animate?.([{transform: `translate(${dx}px,${dy}px) scale(${from.width / to.width})`, zIndex: 1}, {transform: 'none', zIndex: 1}], FLIGHT);
  }

  // ——— On the table ———

  // states is {id: boxState}. `last` is the puzzle just put away, if there is one, whose lid was lying at the side.
  show(states: Record<string, BoxState>, last: string | null = null) {
    const from = this.rest.hidden ? null : this.rest.getBoundingClientRect();
    this.setResting(null);
    if (!this.#boxes.size) this.#lay();
    for (const {id} of this.puzzles) this.#describe(id, states[id]);
    this.shelf.hidden = false;
    this.#fetch(this.#boxes.keys());
    this.#last = last ? this.#boxes.get(last)?.button : null;
    if (this.#last) this.#fly(this.#last, from);
    this.focus();
  }
  #describe(id: string, state: BoxState) {
    const {button, said} = required(this.#boxes.get(id), 'puzzle box'), {title} = required(this.puzzles.find(p => p.id === id), 'puzzle');
    button.className = `puzzle-box ${state}`;
    button.setAttribute('aria-label', [title, SAID[state]].filter(Boolean).map(s => `${s}.`).join(' '));
    said.textContent = SAID[state];
  }
  focus() { (this.#last ?? this.#boxes.values().next().value?.button)?.focus({preventScroll: true}); }
  #lay() {
    this.shelf.style.setProperty?.('--boxes', String(this.puzzles.length));
    this.shelf.append(this.#make('h2', {id: 'puzzle-shelf-title', className: 'sr-only', textContent: 'Choose a box'}));
    for (const puzzle of this.puzzles) {
      const button = this.#make('button', {type: 'button'}), body = this.#make('span', {className: 'puzzle-body'}), said = this.#make('em');
      body.append(this.#make('span', {className: 'puzzle-tray'}), this.#lid(puzzle, {on: 'box'}));
      button.append(body, said);
      button.addEventListener('click', event => { const press = this.#press(event); if (!press || button.contains(press.on)) this.on.pickUp(puzzle.id); });
      this.#boxes.set(puzzle.id, {button, said});
      this.shelf.append(button);
    }
  }
  hide() { this.shelf.hidden = true; }

  // ——— Beside the puzzle ———

  // Leaves this puzzle's lid at the side, coming from `from`, or takes it away for null. Its picture is not asked for
  // until then, so a screen with no room for the lid never does.
  setResting(puzzle: Puzzle | null, from: TableBounds | null = null) {
    if (puzzle && this.#resting !== puzzle.id) {
      this.#resting = puzzle.id;
      this.rest.replaceChildren(this.#lid(puzzle, {on: 'rest'}));
      this.rest.setAttribute('aria-label', `Look at the lid: ${puzzle.title}`);
    }
    const coming = this.rest.hidden;
    this.rest.hidden = !puzzle;
    if (!puzzle) return;
    this.#fetch([puzzle.id]);
    if (coming) this.#fly(this.rest, from);
  }

  // ——— In the hand ———

  // state is what boxState said, or 'working' for the puzzle on the table. `picture` saves waiting for the small one,
  // and focus goes back afterwards to whatever was pressed, which was `opener` if it was not the box or lid itself.
  raise(puzzle: Puzzle, state: LidState, {picture = undefined, opener = null}: {picture?: TablePicture; opener?: TableElement | null} = {}) {
    this.lower();
    const thing = this.shown ? required(this.#boxes.get(puzzle.id), 'puzzle box').button : this.rest.hidden ? null : this.rest, from = (thing ?? opener)?.getBoundingClientRect();
    const itself = this.shown || thing && this.root.ownerDocument.activeElement === thing;
    this.#raised = {id: puzzle.id, state, thing, openers: [itself && thing, opener]};
    const lid = this.#lid(puzzle, {on: 'sheet', ...(picture && {picture})});
    this.sheet.replaceChildren(lid, this.side);
    this.#fetch([puzzle.id]);
    if (thing) thing.style.visibility = 'hidden';
    this.sheet.hidden = false;
    for (const node of this.root.children) node.inert = node !== this.sheet && node !== this.spoken;
    this.#fly(lid, from);
    this.#offer(ANSWERS[state]);
  }
  // Focus goes to the first answer that would not undo anything, unless another is named.
  #offer(answers: Answer[], focus: Action | undefined = answers.find(([, does]) => does !== 'again' && does !== 'tip')?.[1]) {
    const raised = required(this.#raised, 'open box');
    const {id, state} = raised, offered = performance.now(), buttons = answers.map(([textContent, does]) => {
      const button = this.#make('button', {type: 'button', textContent, className: does === 'open' ? 'puzzle-first' : ''});
      // A press counts from when it began. Those that lead to tipping pieces out must land on the button, as must the box
      // before them: then nowhere that presses one of the three can press the next. Those that tip pieces out at once must
      // also be somewhere new, or come after a rest, so that no run of presses in one place does it whatever the layout.
      button.addEventListener('click', event => {
        const press = this.#press(event);
        if ((press?.at ?? performance.now()) - offered < BEAT) return;
        if (press && (does === 'again' || does === 'tip') && !button.contains(press.on)) return;
        // Another window may have moved the puzzle on since its lid was picked up. It is looked at once, for this rule and for the answer.
        const now = does === 'again' ? this.on.now(id) : state;
        if (now !== state && state !== 'working' && now !== 'working') { raised.state = now; this.#describe(id, now); this.#offer(ANSWERS[now]); return; }
        if (press?.soon && (does === 'tip' || does === 'again' && now === 'finished')) return;
        this.on[does](id, now);
      });
      return button;
    });
    this.actions.replaceChildren(...buttons);
    buttons[answers.findIndex(([, does]) => does === focus)].focus({preventScroll: true});
  }
  ask() {
    this.say('');
    this.question.hidden = false;
    this.actions.setAttribute('aria-labelledby', 'puzzle-question');
    this.#offer(ANSWERS.asking);
  }
  #unask() { this.question.hidden = true; this.actions.removeAttribute('aria-labelledby'); }
  say(text: string) { this.line.textContent = text; if (text) this.on.speak?.(text); }
  // While a picture is on its way. The answers still work, so the box can be put down instead. This is not aria-busy,
  // which would keep the line beside the lid from being read out.
  wait(on: boolean) { this.sheet.className = on ? 'puzzle-sheet waiting' : 'puzzle-sheet'; }
  // Closes the question, or else the lid.
  back() {
    if (!this.asking) { this.lower(); return; }
    this.#unask();
    if (this.#raised) this.#offer(ANSWERS[this.#raised.state], 'again');
  }
  // Puts the lid down where it came from. Returns the last it was seen of on the screen.
  lower() {
    if (!this.#raised) return null;
    const {thing, openers} = this.#raised, from = this.sheet.children[0].getBoundingClientRect();
    this.#raised = null; this.#unask(); this.say('');
    this.sheet.hidden = true;
    for (const node of this.root.children) node.inert = false;
    if (thing) { thing.style.visibility = ''; if (!thing.hidden) this.#fly(thing, from); }
    openers.find((node): node is TableElement => !!node && !node.hidden)?.focus({preventScroll: true});
    return from;
  }
}
