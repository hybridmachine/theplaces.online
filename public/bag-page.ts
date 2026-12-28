// What a visitor does with the objects on the page: the buttons for the one in reach, the bag, and what is said of a journey.
// Loaded once the view has them. If anything here throws it all goes, and what is saved is left alone.
import {required} from '../shared/guards.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import type {MementoId} from '../shared/mementos.ts';
import {smallDrawing} from './bag-drawings.ts';
import {PressGuard} from './press-guard.ts';
import type {Box, Page} from './space/mementos/look-down.ts';
import type {MementoVisit, Offer} from './space/mementos/visit.ts';
import type {SpaceView} from './space/space-view.ts';
import type {Travel} from './space/travel.ts';

/** The part of the view it uses. The painting has none of it. */
export type BagView = Partial<Pick<SpaceView, 'state' | 'atLarge' | 'bottleAt'>> & {
  travel?: Pick<Travel, 'state' | 'cancel' | 'takeFailure'> | null;
  mementos?: MementoVisit | null;
  tellMementos?(tell: (visit: MementoVisit) => void): void;
};
interface Row {id: MementoId; name: string; leadsTo: string; does: string; why: string}

const NO_ROOM = {full: 'There\'s no room to set anything down here.', stair: 'Find level ground first.'};
const the = (id: MementoId) => required(MEMENTOS.find(m => m.id === id), id);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const ARRIVED = 1;   // metres: they may already have taken a step

export class BagPage {
  #root: Document;
  #view: () => BagView;
  #toast: (text: string) => void;
  #open: (id: string) => void;
  #cue: (name: 'take' | 'set') => void;
  #wake: () => void;
  #guard: PressGuard;
  #go: HTMLElement;
  #take: HTMLElement;
  #button: HTMLElement;
  #dialog: HTMLDialogElement;
  #offer: Offer | null = null;
  #rows = new Map<MementoId, HTMLElement>();
  #drawn = '';
  /** The journey begun here: where from, and whether they have been seen to leave. */
  #going: {id: MementoId; from: {place?: string; position: readonly number[]}; left: boolean} | null = null;
  /** Said once no panel is open, since a screen reader hears nothing from behind one. */
  #toSay: string | null = null;
  #failed = false;

  constructor({root = document, view, toast, open, cue = () => {}, wake = () => {}, clock = () => performance.now()}: {root?: Document; view: () => BagView;
    toast: (text: string) => void; open: (id: string) => void; cue?: (name: 'take' | 'set') => void; wake?: () => void; clock?: () => number}) {
    this.#root = root; this.#view = view; this.#toast = toast; this.#open = open; this.#cue = cue; this.#wake = wake;
    this.#go = this.#$('offer-go'); this.#take = this.#$('offer-take'); this.#button = this.#$('bag-button');
    this.#dialog = this.#$<HTMLDialogElement>('bag-dialog');
    this.#guard = new PressGuard(root, clock);
    const press = (button: HTMLElement, act: () => void) => button.addEventListener('click', () => this.#try(act));
    press(this.#go, () => this.#pressGo()); press(this.#take, () => this.#pressTake()); press(this.#button, () => this.#look());
    this.#dialog.addEventListener('close', () => this.#lose(null));
  }
  #$<T extends HTMLElement = HTMLElement>(id: string) { return required(this.#root.querySelector<T>(`#${id}`), id); }

  /** Once a frame, after it is drawn. */
  sync() { this.#try(() => this.#sync()); }

  #try(act: () => void) {
    if (this.#failed) return;
    try { act(); } catch (error) {
      this.#failed = true;
      console.warn('The bag is unavailable.', error);
      for (const button of [this.#go, this.#take, this.#button]) this.#show(button, false);
      this.#dialog.close();
    }
  }
  /** One question or act of the visit. A visit that throws is dropped by the view, and then the answer is `otherwise`. */
  #ask<T>(ask: (visit: MementoVisit) => T, otherwise: T): T {
    let answer = otherwise;
    this.#view().tellMementos?.(visit => { if (!visit.absent) answer = ask(visit); });
    return answer;
  }
  get #preparing() { const {travel, atLarge = false} = this.#view(); return atLarge && travel?.state === 'preparing'; }
  get #panelOpen() { return !!this.#root.querySelector('dialog[open]'); }

  #sync() {
    const {atLarge = false} = this.#view(), found = this.#ask(visit => visit.everFound, false);
    this.#offer = atLarge ? this.#ask(visit => visit.offer, null) : null;
    this.#tend();
    this.#put(this.#offer, this.#preparing);
    // It keeps its room while it is out of sight, so that no other tool moves at every doorway.
    this.#show(this.#button, found, atLarge);
    if (this.#dialog.open) { if (found && atLarge) this.#draw(); else this.#dialog.close(); }
    this.#watch();
  }
  #watch() {
    // Any button of the row that comes, goes or changes moves the rest.
    this.#guard.watch(this.#$('offer'), [...this.#$('offer').parentNode?.querySelectorAll('button') ?? []].map(b => b.hidden ? '' : b.textContent).join('|'));
    this.#guard.watch(this.#button, String(this.#inSight(this.#button)));
    this.#guard.watch(this.#$('bag-list'), this.#dialog.open ? this.#drawn : '');
  }

  // ——— Buttons ———
  #put(offer: Offer | null, preparing = false) {
    this.#label(this.#go, preparing ? 'Cancel' : offer?.goTo ? `Go to ${offer.goTo}` : '');
    this.#label(this.#take, offer ? `Pick up the ${offer.name}` : '');
  }
  #label(button: HTMLElement, text: string) {
    if (text && button.textContent !== text) button.textContent = text;
    if (text && button.hidden) this.#wake();
    this.#show(button, !!text);
  }
  #inSight(button: HTMLElement) { return !button.hidden && !button.classList.contains('away'); }
  #show(button: HTMLElement, there: boolean, here = true) {
    const focused = this.#root.activeElement === button;
    button.hidden = !there; button.classList.toggle('away', !here);
    if (focused && !this.#inSight(button)) this.#lose(button);
  }
  // Focus goes to what is still in sight. After a panel that is the bag's button, unless that has gone too.
  #lose(from: HTMLElement | null) {
    const next = [from ? null : this.#button, this.#$('walk-help-button'), this.#$('about-button')].find(node => node && this.#inSight(node));
    next?.focus({preventScroll: true});
  }

  #pressGo() {
    const {travel, state} = this.#view(), offer = this.#offer;
    if (travel?.state === 'preparing') { this.#going = null; travel.cancel(); return; }
    if (!offer?.goTo || !state) return;
    this.#$('visit-said').textContent = ''; this.#toSay = null;
    this.#ask(visit => visit.go(offer.id), undefined);
    // Its words change with the next frame. Where the way is already open the view fades then, and Cancel is never seen.
    if (travel?.state) this.#going = {id: offer.id, from: {place: state.place ?? 'yard', position: [...state.position]}, left: false};
  }
  #pressTake() {
    const offer = this.#offer;
    if (!offer || !this.#ask(visit => visit.take(offer.id), false)) return;
    this.#cue('take');
    this.#toast(`The ${offer.name} ${offer.id === 'glasses' ? 'are' : 'is'} in your bag.`);
  }

  // ——— Journeys ———
  #tend() {
    const {travel, state} = this.#view(), going = this.#going;
    if (going && (travel?.state === 'leaving' || travel?.state === 'boarding')) going.left = true;
    if (this.#panelOpen) return;
    if (travel?.takeFailure()) { this.#going = null; this.#toast('The way there is closed just now.'); }
    else if (going && !travel?.state) {
      this.#going = null;
      const {arrive, at} = the(going.id), far = (p: readonly number[] = []) => Math.hypot(p[0] - arrive.position[0], p[1] - arrive.position[1]);
      const there = (state?.place ?? 'yard') === arrive.place && state?.floor === arrive.floor && state?.surface === arrive.surface && far(state?.position) < ARRIVED;
      // Without a fade they are there within a frame, and nobody walks as far in one.
      if (there && (going.left || going.from.place !== arrive.place || far(going.from.position) > ARRIVED)) this.#toSay = `${at}.`;
    }
    if (this.#toSay !== null) { this.#$('visit-said').textContent = this.#toSay; this.#toSay = null; }
  }

  // ——— The bag ———
  #look() {
    if (this.#panelOpen || !this.#view().atLarge || !this.#ask(visit => visit.everFound, false)) return;
    this.#draw();
    this.#open('#bag-dialog');
    this.#$('bag-heading').focus();   // where a second press of Enter does nothing
    this.#$('bag-list').parentElement?.scrollTo?.(0, 0);
    this.#watch();
  }
  #carried(): Row[] {
    const {state} = this.#view();
    return state ? this.#ask(visit => {
      const {found, where} = visit.belongings, carried = found.filter(id => where[id] === 'bag'), spot = carried.length ? visit.place(state) : 'full';
      return carried.map(id => {
        const {name, goTo} = the(id), back = visit.canPutBack(id, state);
        return {id, name: capital(name), leadsTo: `Goes to ${goTo}.`, does: back ? 'Put it back' : 'Set it down here', why: !back && typeof spot === 'string' ? NO_ROOM[spot] : ''};
      });
    }, []) : [];
  }
  #draw() {
    const rows = this.#carried(), drawn = JSON.stringify(rows), list = this.#$('bag-list');
    if (drawn === this.#drawn) return;
    this.#drawn = drawn;
    // Each keeps its own element for as long as it is carried, and with it whatever focus it has.
    const focused = list.contains(this.#root.activeElement) ? this.#root.activeElement : null, nodes = rows.map(row => this.#row(row));
    if (nodes.length !== list.children.length || nodes.some((node, i) => node !== list.children[i])) list.replaceChildren(...nodes);
    this.#$('bag-empty').hidden = rows.length > 0;
    if (focused instanceof HTMLElement) (focused.isConnected ? focused : this.#$('bag-heading')).focus({preventScroll: true});
  }
  #row({id, name, leadsTo, does, why}: Row) {
    const row = this.#rows.get(id) ?? this.#newRow(id, name, leadsTo), [button, reason] = [`#bag-${id}-does`, `#bag-${id}-why`].map(q => required(row.querySelector<HTMLElement>(q), q));
    this.#rows.set(id, row);
    button.textContent = does; reason.textContent = why; reason.hidden = !why;
    // Not `disabled`, which would keep a keyboard from ever reaching it to hear why.
    if (why) { button.setAttribute('aria-disabled', 'true'); button.setAttribute('aria-describedby', reason.id); }
    else { button.removeAttribute('aria-disabled'); button.removeAttribute('aria-describedby'); }
    return row;
  }
  #newRow(id: MementoId, name: string, leadsTo: string) {
    const make = (tag: string, part: string, text = '') => Object.assign(this.#root.createElement(tag), {id: `bag-${id}-${part}`, textContent: text});
    const row = this.#root.createElement('li'), drawing = make('span', 'drawing'), words = this.#root.createElement('div'), button = make('button', 'does');
    drawing.className = 'bag-drawing'; drawing.innerHTML = smallDrawing(id); words.className = 'bag-words';
    words.append(make('h3', 'name', name), make('p', 'leads', leadsTo), make('p', 'why'));
    button.setAttribute('aria-labelledby', `bag-${id}-does bag-${id}-name`);
    button.addEventListener('click', () => this.#try(() => this.#setDown(id)));
    row.append(drawing, words, button);
    return row;
  }
  #setDown(id: MementoId) {
    const {state} = this.#view();
    if (!state) return;
    const back = this.#ask(visit => visit.canPutBack(id, state), false);
    if (!this.#ask(visit => visit.setDown(id, state), false)) { this.#draw(); return; }
    this.#cue('set');
    this.#toSay = back ? `You put the ${the(id).name} back.` : `You set the ${the(id).name} down.`;
    this.#$('visit-said').textContent = '';
    this.#dialog.close();
    this.#lookAt(id);
  }
  // It lies below what they see looking straight ahead. If this fails it is there all the same.
  #lookAt(id: MementoId) {
    try { const page = this.#page(id); this.#ask(visit => visit.show(id, page), undefined); } catch (error) { console.warn('The view stays where it is.', error); }
  }
  // What of the page lies over the view, as it will be once this one's buttons are up. They are put up only to be measured, and are never
  // seen. By the bottle Step aboard comes and goes with where they look, and moves the rest, so it is measured both ways. Aboard, the ship's
  // own buttons are away while the bag is open, and stand on the footer, but follow it only once it has been drawn.
  #page(id: MementoId): Page {
    const {innerWidth: width, innerHeight: height} = required(this.#root.defaultView, 'window'), {bottleAt: seeing} = this.#view(), ship = this.#$('ship-button'), {hidden} = ship, aboard = this.#$('ship-actions'), away = aboard.hidden;
    const footer = required(this.#root.querySelector('.scene-footer'), 'footer'), stands = footer.getBoundingClientRect().height;
    const covered = (without: typeof hidden) => { ship.hidden = without; return this.#laidOut(height, footer.getBoundingClientRect().height - stands); };
    this.#put(this.#ask(visit => visit.offerOf(id), null)); aboard.hidden = false;
    try { return {width, height, covered: covered(seeing ? true : hidden), instead: seeing ? {seeing, covered: covered(false)} : null}; }
    finally { ship.hidden = hidden; aboard.hidden = away; this.#put(this.#offer, this.#preparing); }
  }
  // Between a part of the caption and the foot of the page, or the top bar and its head, nothing counts as clear.
  #laidOut(height: number, rise: number): Box[] {
    const range = this.#root.createRange(), all = (query: string) => [...this.#root.querySelectorAll<HTMLElement>(query)], boxes = (query: string) => all(query).map(node => node.getBoundingClientRect());
    const words = (node: HTMLElement) => { range.selectNodeContents(node); return [...range.getClientRects()]; }, seen = ({width, height}: DOMRect) => width > 0 && height > 0;
    const foot = [...boxes('.scene-footer button'), ...all('.eyebrow, .scene-footer h1, .conditions, .scene-footer [role=status]').flatMap(words)], head = boxes('.topbar button, .live-status'), aboard = boxes('#ship-actions button, #ship-actions [role=status]');
    return [...foot.filter(seen).map(({left, top, right}) => ({left, top, right, bottom: height})), ...aboard.filter(seen).map(({left, top, right}) => ({left, top: top - rise, right, bottom: height})),
      ...head.filter(seen).map(({left, right, bottom}) => ({left, top: 0, right, bottom}))];
  }
}
