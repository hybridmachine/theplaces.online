// The twelve objects as one visitor has them: what has been found and is carried, kept in this browser, which one is in
// reach, and the drawing of each in whatever place it lies in. A place is only a `Shelf` here: how it lights and hides what
// is put on it is its own affair. Loaded after the first view. Whoever owns a visit drops it whole if anything here throws;
// the record is then as it was last saved.
import type * as THREE from 'three';
import {MEMENTOS, type Memento} from '../../../shared/lakeside-mementos.ts';
import {MEMENTO_IDS, leads, pickUp, putBack, readBelongings, setDown, untouched, writeBelongings, type Belongings, type MementoId, type Spot} from '../../../shared/mementos.ts';
import {inReach, lightReach, nearHome, restHeight, restTilt, restingPlace, settle, type Facing} from '../../../shared/resting.ts';
import {KeptRecord} from '../../kept-record.ts';
import type {BrowserStorage} from '../../visit-memory.ts';
import type {Destination} from '../tap-walk.ts';
import type {Travel} from '../travel.ts';
import {finish} from './finish.ts';
import {lookDown, pointsOf, type Page, type Sight, type Turning} from './look-down.ts';
import {bakeMemento, liftMemento, shapeMemento, type Baked} from './models.ts';
import {SPARKS, createSparks, type Sparks} from './sparks.ts';

export const MEMENTOS_KEY = 'a-view:mementos:lakeside-cottage';

/** One for each place: it draws what is added to it and returns what takes that away again. The geometry stays the visit's, to dispose of. */
export interface Shelf {
  add(baked: Baked, spot: Spot, sparks: THREE.Material): () => void;
  /** False while what it would lie on is still to come: until then it is neither drawn nor offered. */
  ready?(spot: Lying): boolean;
  /** The floor as that place draws it, where that isn't just where its walkers stand. */
  seat?(spot: Spot): {height: number; normal: readonly number[]};
  /** How far, from 0 to 1, that place lays patches of sun on what is there by day, as bright as the light round a thing: see `edge` in
   * sparks.ts. Left out where it lays none. It is the same for all twelve. */
  sunlit?(spot: Spot): number;
  dispose?(): void;
}
/** Keeps a visit in step with one place of the view's. */
export interface Tended {
  /** Asked in every frame, of every place: gives the visit its shelf, or takes it away, and says whether any of the place has been built
   * since the last frame. */
  built(): boolean;
  /** Has the programs its things are drawn with made ready, once for each time the place is built. True if this frame does it. Asked only
   * when nothing has been built anywhere, and of one place after another until one has. */
  warm(): boolean;
}
/** What can be done from here. `goTo` is null for an object at home, and for one whose way is closed. */
export interface Offer {id: MementoId; name: string; goTo: string | null}

/** Whoever turns the visitor's view. */
export interface Gaze {
  /** Where they look from now. */
  sight(): Sight;
  /** Turns them in each step until they do anything themselves, or it is over. Null stops it where it is. */
  turn(turning: Turning | null): void;
  /** Whether nothing may be seen to move just now. */
  still(): boolean;
}

type Lying = Memento['home'];
/** `baked` is null for one that could not be drawn. */
interface Drawn {spot: Lying; baked: Baked | null; remove(): void}
interface Rising extends Drawn {baked: Baked; since: number; height: number}

const LIFT = {seconds: .3, height: .35};
// A tap may miss a small thing by this much, and what it lies on may be this much nearer than the thing.
const FINGER = .04, UNDER = .15;
const known = new Map(MEMENTOS.map(m => [m.id, m]));
const the = (id: MementoId): Memento => { const m = known.get(id); if (!m) throw new Error(`No ${id}`); return m; };
const same = (a: Lying, b: Lying | null) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** What leads from place to place. `wanted` is called when something comes to be offered or is picked up, in case it has yet to load. */
export type Ways = Pick<Travel, 'canGo' | 'go' | 'cancel'> & {wanted?(): void};

export class MementoVisit {
  #three: typeof THREE;
  #travel: Ways;
  #motion: () => boolean;
  #clock: () => number;
  #tend: () => boolean;
  #gaze: Gaze | null;
  /** Whether the last frame had no time to draw one. */
  #busy = false;
  #shaped = new Set<MementoId>();
  shape = shapeMemento;
  bake = bakeMemento;
  #record: KeptRecord<Belongings>;
  /** One for all of them, wherever they lie. */
  readonly sparks: Sparks;
  #belongings = untouched;
  #absent = false;
  /** Whether the last change is on the record. */
  #kept = true;
  #shelves = new Map<Spot['place'], {shelf: Shelf; missing: readonly string[]}>();
  #drawn = new Map<MementoId, Drawn>();
  #rising: Rising[] = [];
  #at: Facing | null = null;
  #offer: Offer | null = null;
  #warned = false;
  /** What the last journey was begun from. */
  #going: MementoId | null = null;

  constructor({three, storage, travel, motion = () => true, clock = () => performance.now(), tend = () => false, gaze = null}: {three: typeof THREE; storage?: BrowserStorage | null;
    travel: Ways; motion?: () => boolean; clock?: () => number; gaze?: Gaze | null;
    /** Brings the shelves up to date, first in every frame. True if this one has built part of a place, or has programs to make, and so has
     * no time for an object too. */
    tend?: () => boolean}) {
    this.#three = three; this.#travel = travel; this.#motion = motion; this.#clock = clock; this.#tend = tend; this.#gaze = gaze;
    this.sparks = createSparks(three);
    this.#record = new KeptRecord({storage, key: MEMENTOS_KEY, version: 1, read: readBelongings, write: writeBelongings});
    this.#read();
  }
  get belongings() { return this.#belongings; }
  /** Whether the visitor has found anything: until then nothing on the page speaks of objects. */
  get everFound() { return !this.#absent && this.#belongings.found.length > 0; }
  /** A later version of this code keeps the record: there are no objects in this visit, and nothing is written. */
  get absent() { return this.#absent; }
  get offer() { return this.#offer; }

  /** What draws the objects in a place, with the ids of furniture that isn't there. Null when the place is torn down. */
  shelf(place: Spot['place'], shelf: Shelf | null, missing: readonly string[] = []) {
    const before = this.#shelves.get(place)?.shelf;
    const gone = before === shelf ? [] : [...this.#drawn].filter(([, {spot}]) => spot.place === place).map(([id]) => () => this.#clear(id));
    if (before !== shelf) {
      const rising = this.#rising.filter(({spot}) => spot.place === place);
      this.#rising = this.#rising.filter(({spot}) => spot.place !== place);
      gone.push(...rising.map(thing => () => this.#drop(thing)), () => before?.dispose?.());
    }
    if (shelf) this.#shelves.set(place, {shelf, missing}); else this.#shelves.delete(place);
    finish([...gone, () => this.#tidy(), () => this.#choose()]);
  }
  /** Once a frame: the seconds that all which moves in the picture goes by, and how much sun there is. */
  time(seconds: number, sun = 0) { this.sparks.time(seconds, sun); }
  /** Once a frame, from wherever the visitor stands; null while nothing may be offered. */
  look(at: Facing | null) {
    this.#busy = this.#tend();
    this.#at = at;
    this.#raise();
    // One in a frame: each is made when it is first wanted.
    const next = this.#busy || this.#absent ? undefined : MEMENTO_IDS.find(id => !this.#drawn.has(id) && this.#shelfOf(this.lying(id)));
    if (next) this.#draw(next);
    // What is carried is only made ready, so that there is less to do when it is set down.
    else if (!this.#busy && !this.#absent) this.#prepare();
    this.#choose();
  }

  /** Into the bag, if it is the one offered. False when it wasn't, or another tab has changed something first. */
  take(id: MementoId) {
    this.#gaze?.turn(null);
    if (this.#offer?.id !== id || !this.#keep(pickUp(this.#belongings, id), id)) return false;
    if (this.#going === id) { this.#going = null; this.#travel.cancel(); }   // it has to lie somewhere to be used
    this.#travel.wanted?.();
    return true;
  }
  go(id: MementoId) {
    this.#gaze?.turn(null);
    if (this.#offer?.id === id && this.#offer.goTo && this.#travel.go(the(id).arrive)) this.#going = id;
  }
  /** Where something set down from here would lie, or why it can't be. */
  place(at: Facing): Spot | 'stair' | 'full' {
    if (!this.#open(at)) return 'full';
    // The homes of those that are away are kept free for them.
    return restingPlace(at, MEMENTO_IDS.flatMap(id => [this.lying(id), this.#home(id)].filter(spot => spot !== null)));
  }
  canPutBack(id: MementoId, at: Facing) { return this.#open(at) && this.#belongings.where[id] === 'bag' && nearHome(at, this.#home(id)); }
  /** Out of the bag: back to its own place if that is near, else on the floor. */
  setDown(id: MementoId, at: Facing) {
    if (!this.#open(at) || this.#belongings.where[id] !== 'bag') return false;
    const spot = this.canPutBack(id, at) ? null : this.place(at);
    if (typeof spot === 'string' || !this.#keep(spot ? setDown(this.#belongings, id, spot) : putBack(this.#belongings, id))) return false;
    if (!this.#busy) { this.#draw(id); this.#choose(); }
    return true;
  }
  /** What would be offered with this one in reach. */
  offerOf(id: MementoId): Offer {
    const {name, goTo, arrive} = the(id);
    return {id, name, goTo: leads(this.#belongings, id) && this.#travel.canGo(arrive) ? goTo : null};
  }
  /** Has the visitor look down at what they have just set down or put back, as far as the page leaves it clear. */
  show(id: MementoId, page: Page) {
    const gaze = this.#gaze;
    gaze?.turn(lookDown({page, sight: () => gaze.sight(), still: () => gaze.still(), clock: this.#clock, ahead: this.#belongings.where[id] === 'home', thing: () => {
      if (this.#absent) return null;   // it will never be drawn now
      const drawn = this.#drawn.get(id);
      return drawn ? drawn.baked && pointsOf(drawn.baked) : this.lying(id) && undefined;
    }}));
  }
  /** As if nothing had been found. False if that is only for this visit, since the record couldn't be changed. */
  restart() {
    this.#read();   // so that no other tab's change stands in the way
    return !this.#absent && this.#keep(untouched) && this.#kept;
  }
  /** A null key is the whole of site storage cleared: there is nothing to read, and this visit goes on with what it has. */
  storageChanged(key: string | null) { if (key === MEMENTOS_KEY && !this.#absent) this.#read(); }
  /** What has been found, in that order: what is carried, and what lies about or is back `home`. */
  found() {
    const {found, where} = this.#belongings, all = found.map(id => ({id, name: the(id).name, leadsTo: the(id).goTo, home: where[id] === 'home', at: this.lying(id)}));
    return {bag: all.filter(m => !m.at), left: all.flatMap(({at, ...m}) => at ? [{...m, at}] : [])};
  }
  /** What is drawn here, near and in view, in words. */
  describe() {
    const at = this.#at;
    return [...this.#drawn].filter(([id, {spot, baked}]) => baked && at && inReach(at, [{id, spot}]))
      .map(([id]) => `${id === 'glasses' ? 'A pair of' : 'A'} ${the(id).name} lies here, with sparks ${this.#motion() ? 'drifting ' : ''}round it.`).join(' ');
  }
  /** Where to stand for the thing on furniture that a ray meets, if nothing solid is in the way: `solid` says how far off that is. */
  tapped(ray: THREE.Ray, solid: () => number): Destination | null {
    let nearest = Infinity, found: MementoId | null = null;
    const box = new this.#three.Box3(), point = new this.#three.Vector3();
    for (const [id, {spot, baked}] of this.#drawn) {
      if (!baked || !spot.on || spot.place !== this.#at?.place || (spot.place === 'cabin' && spot.floor !== this.#at.floor)) continue;
      const far = ray.intersectBox(box.copy(baked.box).expandByScalar(FINGER), point)?.distanceTo(ray.origin) ?? Infinity;
      if (far < nearest) { nearest = far; found = id; }
    }
    if (!found || solid() < nearest - UNDER) return null;
    const {stand, arrive, home} = the(found), at = stand ?? arrive;
    // With its height no way is taken that ends over or under it.
    return {point: at.position, surface: at.surface, height: restHeight(at), face: Math.atan2(home.position[0] - at.position[0], home.position[1] - at.position[1])};
  }
  dispose() {
    this.#at = null;
    finish([...[...this.#shelves.keys()].map(place => () => this.shelf(place, null)), () => this.sparks.dispose()]);
  }

  // ── the record ──
  // Takes up what is stored. False when there is nothing there to take up.
  #read() {
    const {state, value} = this.#record.load();
    if (state === 'ahead') { this.#vanish(); return true; }
    if (value) this.#belongings = settle(value);
    else return false;
    this.#tidy(); this.#choose();
    return true;
  }
  // One change of the visitor's. If another tab has made one that this one hasn't seen, that one stands and this isn't made.
  // Without storage it holds for the visit.
  #keep(next: Belongings, lifted?: MementoId) {
    let result = this.#record.save(next);
    if (result === 'newer') {
      if (this.#read()) return false;
      result = this.#record.save(next);   // it had been cleared, or damaged
    }
    if (this.#record.ahead) { this.#vanish(); return false; }
    this.#belongings = next; this.#kept = result === 'saved';
    this.#tidy(lifted); this.#choose();
    return true;
  }

  // A later version has the record now: there are no objects from here on.
  #vanish() { this.#absent = true; finish([() => this.#tidy(), () => this.#choose()]); }

  // ── where things are ──
  // Whether something may be set down from there: only where it would be drawn, and offered again.
  #open(at: Facing) { return !this.#absent && !!this.#at && [...this.#shelves.keys()].some(place => place === (at.place ?? 'yard')); }
  // Its own place, or the floor below when the furniture it lies on isn't there.
  #home(id: MementoId): Lying {
    const {home, below} = the(id);
    if (!home.on || !this.#shelves.get(home.place)?.missing.includes(home.on)) return home;
    return below ?? {...home, on: undefined, height: undefined};
  }
  /** Where one lies: null while it is carried. */
  lying(id: MementoId): Lying | null {
    const where = this.#belongings.where[id];
    return where === 'bag' ? null : where === 'home' ? this.#home(id) : where;
  }
  #shelfOf(spot: Lying | null) {
    const shelf = spot && this.#shelves.get(spot.place)?.shelf;
    return shelf && (shelf.ready?.(spot) ?? true) ? shelf : null;
  }
  #choose() {
    const at = this.#absent ? null : this.#at;
    // Only once its turn to be drawn has come, so that no button is there before what it is for. One whose drawing failed then is
    // offered all the same: it must never be lost.
    const lying = at ? MEMENTO_IDS.flatMap(id => {
      const spot = this.lying(id);
      return spot && this.#shelfOf(spot) && this.#drawn.has(id) ? [{id, spot}] : [];
    }) : [];
    const id = at && inReach(at, lying);
    if (id && id !== this.#offer?.id) this.#travel.wanted?.();
    this.#offer = id ? this.offerOf(id) : null;
  }

  // ── the drawing ──
  // One in a frame, and once each: one that can't be shaped is found out again when it is drawn.
  #prepare() {
    const id = MEMENTO_IDS.find(id => this.#belongings.where[id] === 'bag' && !this.#shaped.has(id));
    if (!id) return;
    this.#shaped.add(id);
    try { this.shape(id); } catch {}
  }
  #draw(id: MementoId) {
    const spot = this.lying(id), shelf = this.#shelfOf(spot);
    if (!spot || !shelf) return;
    this.#clear(id);
    const thing: Drawn = {spot, baked: null, remove() {}};
    this.#drawn.set(id, thing);
    let baked: Baked | null = null;
    try {
      const {height, normal} = spot.on ? {height: restHeight(spot) + (spot.height ?? 0), normal: [0, 0, 1]} : shelf.seat?.(spot) ?? {height: restHeight(spot), normal: restTilt(spot)};
      baked = this.bake(this.#three, id, spot, height, normal, lightReach(spot, SPARKS.radius, SPARKS.ways), shelf.sunlit?.(spot));
      thing.remove = shelf.add(baked, spot, this.sparks.material); thing.baked = baked;
    } catch (error) {
      this.#drop({...thing, baked});
      if (!this.#warned) console.warn('Something that lies here could not be drawn.', error);
      this.#warned = true;
    }
  }
  // Takes away the drawing of whatever no longer lies where it is drawn. The next frames draw what has come.
  #tidy(lifted?: MementoId) {
    finish([...this.#drawn].map(([id, thing]) => () => {
      if (!this.#absent && same(thing.spot, this.lying(id))) return;
      const {baked} = thing;
      if (id !== lifted || !baked || !this.#motion()) { this.#clear(id); return; }
      this.#drawn.delete(id);
      this.#rising.push({...thing, baked, since: this.#clock(), height: 0});
    }));
  }
  #clear(id: MementoId) {
    const thing = this.#drawn.get(id);
    this.#drawn.delete(id);
    if (thing) this.#drop(thing);
  }
  #drop({baked, remove}: Drawn) {
    finish([remove, () => baked?.body.dispose(), () => baked?.glow.dispose()]);
  }
  #raise() {
    const rising = this.#rising;
    this.#rising = [];
    finish(rising.map(thing => () => {
      const t = (this.#clock() - thing.since) / 1000 / LIFT.seconds, height = LIFT.height * t * (2 - t);
      if (!(t < 1)) { this.#drop(thing); return; }
      this.#rising.push(thing);
      liftMemento(thing.baked, height - thing.height, t); thing.height = height;
    }));
  }
}
