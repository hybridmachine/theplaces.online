import type {PictureLoader} from '../public/space/jigsaw/types.ts';
// Just enough of a page for the jigsaw table to be tested without a browser.
import {isRecord, required} from '../shared/guards.ts';
import { toScreen } from '../public/space/jigsaw/table-view.ts';
import { unpack } from '../shared/jigsaw.ts';
import { JigsawMemory, JIGSAW_KEY } from '../public/space/jigsaw/memory.ts';
import { JigsawTable } from '../public/space/jigsaw/index.ts';

// Read through the table after an async action that may have replaced these fields.
export const openPuzzle = (table: JigsawTable) => required(table.puzzle, 'open puzzle');
export const openView = (table: JigsawTable) => required(table.view, 'open view');
export const openState = (table: JigsawTable) => required(table.state, 'open state');

export const LAPTOP = {width: 1440, height: 840};
type CanvasEvent = Event & Partial<Pick<PointerEvent, 'clientX' | 'clientY' | 'detail' | 'pointerId' | 'ctrlKey' | 'altKey' | 'metaKey'> & Pick<KeyboardEvent, 'key'>>;
interface PageDocument extends EventTarget {
  hidden: boolean;
  activeElement: StubElement | null;
  createElement(tag: string): StubElement;
  elementFromPoint(): StubElement | null;
  defaultView: EventTarget & {devicePixelRatio: number};
}

export class StubCanvas extends EventTarget {
  declare ownerDocument: PageDocument;
  declare parentNode: StubElement;

  style: Partial<CSSStyleDeclaration> = {};
  getBoundingClientRect() { return {left: 0, top: 0}; }
  setPointerCapture() {}
  fire(type: string, x: number, y: number, rest: {at?: number; [key: string]: unknown} = {}) {
    const event = Object.assign(new Event(type, {cancelable: true}), {clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: type === 'pointermove' ? -1 : 0,
      buttons: type === 'pointerup' ? 0 : 1, ctrlKey: false, deltaY: 0, deltaMode: 0, ...rest});
    if (rest.at !== undefined) Object.defineProperty(event, 'timeStamp', {value: rest.at});
    return this.send(event);
  }
  // As a browser does: down through whatever listens on the way (`capture`), and then back up from this one. The window comes first, for
  // both: nothing here listens to it on the way up.
  addEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions) {
    const capture = typeof options === 'boolean' ? options : options?.capture;
    super.addEventListener(capture ? `${type} on the way down` : type, listener, options);
  }
  send<T extends CanvasEvent>(event: T): T {
    const path: StubCanvas[] = [], again = (type: string) => Object.defineProperty(Object.assign(new Event(type), {clientX: event.clientX, clientY: event.clientY, detail: event.detail, pointerId: event.pointerId, key: event.key, ctrlKey: event.ctrlKey, altKey: event.altKey, metaKey: event.metaKey}), 'timeStamp', {value: event.timeStamp});
    for (let node: StubCanvas = this; node; node = node.parentNode) path.push(node);
    this.ownerDocument?.defaultView.dispatchEvent(again(event.type));
    for (const node of [...path].reverse()) node.dispatchEvent(again(`${event.type} on the way down`));
    this.dispatchEvent(event);
    for (const node of path.slice(1)) node.dispatchEvent(again(event.type));
    return event;
  }
}
export const store = (initial: Record<string,string> = {}) => { const m = new Map(Object.entries(initial)); return {writes: 0, getItem: (k: string) => m.get(k) ?? null, setItem(k: string, v: string) { this.writes++; m.set(k, v); }, removeItem: (k: string) => m.delete(k)}; };
export const context = () => { let draws = 0; const values = {} as CanvasRenderingContext2D & {draws: number};
  const from: {wiped?:boolean}[] = [];   // what was drawn, so that reading pixels back finds which had been wiped
  return new Proxy(values, {
    get(t, k) {
      if (k === 'draws') return draws;
      if (k in t) return Reflect.get(t, k);
      return (...args: unknown[]) => {
        if (k === 'drawImage') {
          const image = args[0];
          if (!isRecord(image) || image.width === 0) throw new Error('InvalidStateError');
          draws++;
          from.push({get wiped() { return Boolean(image.wiped); }});
        }
        if (k === 'getImageData') return {data: from.slice(-Number(args[2])).flatMap(canvas => [0, 0, 0, canvas.wiped ? 0 : 255])};
        if (k === 'isContextLost') return false;
        return /^create/.test(String(k)) ? {addColorStop() {}, setTransform() {}} : undefined;
      };
    },
  });
};
export class StubElement extends StubCanvas {
  declare tag: string;
  declare textContent: string;
  declare wiped: boolean;
  declare className: string;
  declare tabIndex: number;
  declare id: string;
  declare inert: boolean;
  declare width: number;
  declare height: number;

  declare context: ReturnType<typeof context>;

  style = {setProperty() {}} as Partial<CSSStyleDeclaration>;
  children: StubElement[] = [];
  hidden = false;
  attributes: Record<string,string> = {};
  size: typeof LAPTOP | null = null;
  constructor(tag: string, page: PageDocument) { super(); this.tag = tag; this.ownerDocument = page; }
  append(...nodes: StubElement[]) { for (const node of nodes) node.parentNode = this; this.children.push(...nodes); }
  replaceChildren(...nodes: StubElement[]) { this.children = []; this.append(...nodes); }
  setAttribute(name: string, value: string) { this.attributes[name] = value; } removeAttribute(name: string) { delete this.attributes[name]; }
  // Whether someone could reach it: nothing above it is hidden or inert.
  get reachable(): boolean { return !this.hidden && !this.inert && this.style.visibility !== 'hidden' && (this.parentNode?.reachable ?? true); }
  contains(node: StubCanvas) { for (; node; node = node.parentNode) if (node === this) return true; return false; }
  focus() { if (this.reachable) this.ownerDocument.activeElement = this; }
  getContext(_type?: string) { return this.context ??= context(); }
  get clientWidth() { return this.size?.width ?? 0; } get clientHeight() { return this.size?.height ?? 0; }
  // A key or a screen reader presses with no detail. A pointer gives 1 or more.
  click(detail = 0) { this.send(Object.assign(new Event('click'), {detail})); }
}
export const PUZZLES = [{id: 'first', title: 'First', seed: 1041}, {id: 'second', title: 'Second', seed: 2087}];
export const picture = {width: 1672, height: 941};
export interface PageOptions {
  storage?: Omit<ReturnType<typeof store>, 'writes'> & {writes?: number} | null;
  loadImage?: PictureLoader;
  size?: typeof LAPTOP;
  puzzles?: (typeof PUZZLES[number] & {ready?: boolean})[];
  onHang?: (id: string) => void;
  reducedMotion?: boolean;
}

export function page({storage = store(), loadImage = async () => picture, size = LAPTOP, ...options}: PageOptions = {}) {
  const made: StubElement[] = [];   // every canvas, newest last
  const document: PageDocument = Object.assign(new EventTarget(), {
    hidden: false, activeElement: null,
    createElement(tag: string) {
      const node = new StubElement(tag, document);
      if (tag === 'canvas') made.push(node);
      return node;
    },
    elementFromPoint: () => null, defaultView: Object.assign(new EventTarget(), {devicePixelRatio: 1}),
  });
  let seed = 5;
  crypto.getRandomValues = list => {
    if (!(list instanceof Uint32Array)) throw new TypeError('expected a puzzle seed');
    list.fill(seed++);
    return list;
  };
  Object.assign(globalThis, {document});
  if (!globalThis.Path2D) Object.assign(globalThis, {Path2D: class { moveTo() {} bezierCurveTo() {} closePath() {} addPath() {} }});
  const root = new StubElement('section', document); root.hidden = true; root.size = size;
  const cues: string[] = [], left: (Error | undefined)[] = [], puzzles = options.puzzles ?? PUZZLES, memory = new JigsawMemory({storage, ids: puzzles.map(p => p.id)});
  const table = new JigsawTable({root, memory, puzzles, loadImage, cue: (name: string) => cues.push(name), onLeave: (why?: Error) => left.push(why), onHang() {}, reducedMotion: true, ...options});
  const walk = (node: StubElement): StubElement[] => [node, ...node.children.flatMap(walk)];
  const all = (test: (node: StubElement) => boolean) => walk(root).filter(test);
  const find = (test: (node: StubElement) => boolean) => all(test)[0];
  const canvas = find(n => n.tag === 'canvas'), button = (label: string) => find(n => n.tag === 'button' && (n.textContent === label || n.attributes['aria-label'] === label));
  const line = () => find(n => n.className === 'puzzle-line').textContent;
  const at = (index: number): [number, number] => {
    const piece = required(table.state, 'puzzle state').pieces[index];
    const [x, y] = toScreen(required(table.view, 'puzzle view'), required(root.size, 'root size'), [piece.x, piece.y]);
    return [x, y];
  };
  // A piece nothing else overlaps, well inside the screen.
  const clear = () => {
    const {pieces} = required(table.state, 'puzzle state');
    return pieces.findIndex((p, i) => p.x > 20000 && p.x < 100000 && p.y > 15000 && p.y < 50000 &&
      !pieces.some((q, j) => j !== i && Math.hypot(q.x - p.x, q.y - p.y) < 4200));
  };
  const record = (id: string) => unpack(JSON.parse(storage?.getItem(`${JIGSAW_KEY}:${id}`) ?? 'null'), id);
  return {all, made, document, root, storage, memory, table, cues, left, canvas, button, line, at, clear, record};
}
