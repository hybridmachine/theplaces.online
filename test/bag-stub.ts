// A visitor with the objects, for the page's part of them: a real visit in a yard that draws nothing, and a way between places that
// goes only as far as a test says.
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {MementoVisit} from '../public/space/mementos/visit.ts';
import type {BagPage, BagView} from '../public/bag-page.ts';
import {required} from '../shared/guards.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import type {Journey} from '../public/space/travel.ts';
import {restingPlace} from '../shared/resting.ts';
import {store} from './jigsaw-page.ts';
import {page} from './page-stub.ts';

export const memento = (id: string) => required(MEMENTOS.find(m => m.id === id), id);
export const STONE = memento('stone');
const turned = (position: readonly number[], to: readonly number[]) => ({place: 'yard', position: [...position], yaw: Math.atan2(to[0] - position[0], to[1] - position[1]), pitch: 0});
/** Where the stone's own arrival is, turned to it. */
export const BY_STONE = turned(STONE.arrive.position, STONE.home.position);
/** Out on the open grass, a good way from any object's home. */
export const OPEN = {place: 'yard', position: [6, 3], yaw: 0, pitch: 0};
export const at = (id: string) => { const {arrive, home} = memento(id); return turned(arrive.position, home.position); };

type Open<T> = {-readonly [K in keyof T]: T[K]};
export function visitor({storage = store(), state = BY_STONE}: {storage?: ReturnType<typeof store>; state?: typeof BY_STONE} = {}) {
  const it = page(), told: string[] = [], heard: string[] = [], asked: string[] = [];
  const travel = {state: null as Journey | null, closed: false, failed: false,
    canGo: () => !travel.closed, go() { asked.push('go'); if (travel.state) return false; travel.state = 'preparing'; return true; },
    cancel() { asked.push('cancel'); travel.state = null; }, takeFailure() { const {failed} = travel; travel.failed = false; return failed; }};
  const visit = new MementoVisit({three: THREE, storage, travel, atlas: new THREE.Texture(), motion: () => false});
  visit.shelf('yard', {add: () => () => {}});
  const view: Open<Omit<Required<BagView>, 'state' | 'travel'>> & {state: typeof BY_STONE; travel: typeof travel | null} = {state, atLarge: true, travel, mementos: visit,
    tellMementos(tell) { try { if (view.mementos) tell(view.mementos); } catch { view.mementos = null; } }};
  it.$('walk-help-button').hidden = false;
  let bag: BagPage | null = null;
  /** Frames for that long, each the view first and then the page. */
  const frame = (ms = 33) => {
    for (let left = ms; left > 0; left -= 33) { it.document.time += Math.min(left, 33); view.tellMementos(v => v.look(view.atLarge ? view.state : null)); bag?.sync(); }
  };
  const start = (make: typeof BagPage) => {
    bag = new make({root: it.root, view: () => view, toast: text => told.push(text), open: id => it.$(id.slice(1)).showModal(), cue: name => heard.push(name), clock: () => it.document.time});
    frame(); frame(500); return bag;
  };
  const rows = () => it.$('bag-list').children.map(row => {
    const button = required(row.querySelector('button'), 'button'), why = (button.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map(id => it.$(id).textContent).join(' ');
    return {text: row.querySelectorAll('h3, p').filter(n => !n.hidden).map(n => n.textContent), does: button.textContent, off: button.getAttribute('aria-disabled') === 'true', why, button};
  });
  const shown = () => ['offer-go', 'offer-take', 'bag-button'].map(it.$).filter(b => b.reachable).map(b => b.textContent.trim());
  return {...it, view, visit, travel, storage, told, heard, asked, frame, start, rows, shown, go: it.$('offer-go'), take: it.$('offer-take'), button: it.$('bag-button'), dialog: it.$('bag-dialog'),
    said: () => it.$('visit-said').textContent, focus: () => it.document.activeElement.id};
}
/** Another tab with the same storage, as far as the objects go. */
export function otherTab(storage: ReturnType<typeof store>) {
  const visit = new MementoVisit({three: THREE, storage, travel: {canGo: () => true, go: () => true, cancel() {}}, atlas: new THREE.Texture()});
  visit.shelf('yard', {add: () => () => {}});
  const standing = (state: typeof BY_STONE) => { visit.look(state); return visit; };
  return {visit, standing};
}
/** Somewhere to stand in the yard with room to set a thing down, and somewhere without. */
export const roomy = (state: typeof BY_STONE) => typeof restingPlace(state, MEMENTOS.map(m => m.home)) === 'object';
