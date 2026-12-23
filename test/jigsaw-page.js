// Just enough of a page for the jigsaw table to be tested without a browser.
import { toScreen } from '../public/space/jigsaw/table-view.js';
import { unpack } from '../shared/jigsaw.js';
import { JigsawMemory, JIGSAW_KEY } from '../public/space/jigsaw/memory.js';
import { JigsawTable } from '../public/space/jigsaw/index.js';

export const LAPTOP = {width: 1440, height: 840};
export class StubCanvas extends EventTarget {
  style = {};
  getBoundingClientRect() { return {left: 0, top: 0}; }
  setPointerCapture() {}
  fire(type, x, y, rest = {}) {
    const event = Object.assign(new Event(type, {cancelable: true}), {clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: type === 'pointermove' ? -1 : 0,
      buttons: type === 'pointerup' ? 0 : 1, ctrlKey: false, deltaY: 0, deltaMode: 0, ...rest});
    if (rest.at !== undefined) Object.defineProperty(event, 'timeStamp', {value: rest.at});
    return this.send(event);
  }
  // As a browser does: down through whatever listens on the way (`capture`), and then back up from this one. The window comes first, for
  // both: nothing here listens to it on the way up.
  addEventListener(type, listener, options) { super.addEventListener(options?.capture ? `${type} on the way down` : type, listener, options); }
  send(event) {
    const path = [], again = type => Object.defineProperty(Object.assign(new Event(type), {clientX: event.clientX, clientY: event.clientY, detail: event.detail, pointerId: event.pointerId, key: event.key, ctrlKey: event.ctrlKey, altKey: event.altKey, metaKey: event.metaKey}), 'timeStamp', {value: event.timeStamp});
    for (let node = this; node; node = node.parentNode) path.push(node);
    this.ownerDocument?.defaultView.dispatchEvent(again(event.type));
    for (const node of [...path].reverse()) node.dispatchEvent(again(`${event.type} on the way down`));
    this.dispatchEvent(event);
    for (const node of path.slice(1)) node.dispatchEvent(again(event.type));
    return event;
  }
}
export const store = (initial = {}) => { const m = new Map(Object.entries(initial)); return {writes: 0, getItem: k => m.get(k) ?? null, setItem(k, v) { this.writes++; m.set(k, v); }, removeItem: k => m.delete(k)}; };
export const context = () => { let draws = 0; const values = {};
  const from = [];   // what was drawn, so that reading pixels back finds which had been wiped
  return new Proxy(values, {get: (t, k) => k === 'draws' ? draws : k in t ? t[k] : (...args) => { if (k === 'drawImage') { if (args[0].width === 0) throw new Error('InvalidStateError'); draws++; from.push(args[0]); }
    if (k === 'getImageData') return {data: from.slice(-args[2]).flatMap(canvas => [0, 0, 0, canvas.wiped ? 0 : 255])}; if (k === 'isContextLost') return false; return /^create/.test(k) ? {addColorStop() {}, setTransform() {}} : undefined; }}); };
class StubElement extends StubCanvas {
  style = {setProperty() {}};
  children = []; hidden = false; attributes = {}; size = null;
  constructor(tag, page) { super(); this.tag = tag; this.ownerDocument = page; }
  append(...nodes) { for (const node of nodes) node.parentNode = this; this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  setAttribute(name, value) { this.attributes[name] = value; } removeAttribute(name) { delete this.attributes[name]; }
  // Whether someone could reach it: nothing above it is hidden or inert.
  get reachable() { return !this.hidden && !this.inert && this.style.visibility !== 'hidden' && (this.parentNode?.reachable ?? true); }
  contains(node) { for (; node; node = node.parentNode) if (node === this) return true; return false; }
  focus() { if (this.reachable) this.ownerDocument.activeElement = this; }
  getContext() { return this.context ??= context(); }
  get clientWidth() { return this.size?.width ?? 0; } get clientHeight() { return this.size?.height ?? 0; }
  // A key or a screen reader presses with no detail. A pointer gives 1 or more.
  click(detail = 0) { this.send(Object.assign(new Event('click'), {detail})); }
}
export const PUZZLES = [{id: 'first', title: 'First', seed: 1041}, {id: 'second', title: 'Second', seed: 2087}];
export const picture = {width: 1672, height: 941};
export function page({storage = store(), loadImage = async () => picture, size = LAPTOP, ...options} = {}) {
  const document = Object.assign(new EventTarget(), {hidden: false, elementFromPoint: () => null, defaultView: Object.assign(new EventTarget(), {devicePixelRatio: 1})});
  const made = [];   // every canvas, newest last
  document.createElement = tag => { const node = new StubElement(tag, document); if (tag === 'canvas') made.push(node); return node; };
  let seed = 5; crypto.getRandomValues = list => list.fill(seed++);   // the same tippings out every time
  globalThis.document = document; globalThis.Path2D ??= class { moveTo() {} bezierCurveTo() {} closePath() {} addPath() {} };
  const root = new StubElement('section', document); root.hidden = true; root.size = size;
  const cues = [], left = [], puzzles = options.puzzles ?? PUZZLES, memory = new JigsawMemory({storage, ids: puzzles.map(p => p.id)});
  const table = new JigsawTable({root, memory, puzzles, loadImage, cue: name => cues.push(name), onLeave: why => left.push(why), onHang() {}, reducedMotion: true, ...options});
  const all = test => { const walk = node => [node, ...node.children.flatMap(walk)]; return walk(root).filter(test); }, find = test => all(test)[0];
  const canvas = find(n => n.tag === 'canvas'), button = label => find(n => n.tag === 'button' && (n.textContent === label || n.attributes['aria-label'] === label));
  const line = () => find(n => n.className === 'puzzle-line').textContent;
  const at = index => toScreen(table.view, root.size, [table.state.pieces[index].x, table.state.pieces[index].y]);
  // A piece nothing else overlaps, well inside the screen.
  const clear = () => table.state.pieces.findIndex((p, i) => p.x > 20000 && p.x < 100000 && p.y > 15000 && p.y < 50000 && !table.state.pieces.some((q, j) => j !== i && Math.hypot(q.x - p.x, q.y - p.y) < 4200));
  const record = id => unpack(JSON.parse(storage.getItem(`${JIGSAW_KEY}:${id}`)), id);
  return {all, made, document, root, storage, memory, table, cues, left, canvas, button, line, at, clear, record};
}
