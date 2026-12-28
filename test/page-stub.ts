// The page's own markup, read from index.html, with as much of a browser about it as its panels and buttons need: presses that go
// down and up through the page and can be stopped, focus that only what is in sight can have, and dialogs.
import {readFileSync} from 'node:fs';
import {required} from '../shared/guards.ts';

type Listener = (event: Event) => unknown;
interface Heard {type: string; capture: boolean; run: Listener}
export interface Press {at?: number; detail?: number; x?: number; y?: number; key?: string; repeat?: boolean; pointer?: number}

const VOID = new Set(['meta', 'link', 'img', 'input', 'br', 'hr']);
const plain = (text: string) => text.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&');

let made = 0;
export class StubNode {
  tagName: string;
  ownerDocument: StubDocument;
  parentNode: StubNode | null = null;
  childNodes: (StubNode | string)[] = [];
  attributes = new Map<string, string>();
  heard: Heard[] = [];
  /** Where it lies on the page: apart from everything else, unless a test puts it somewhere. */
  box = {left: 100 * made++, top: 0, width: 0, height: 0};
  scrollTop = 0;
  scrollLeft = 0;
  style: Record<string, string> = {};
  before: StubNode | null = null;   // what had focus when it was opened as a dialog

  constructor(tag: string, page: StubDocument) { this.tagName = tag.toUpperCase(); this.ownerDocument = page; }
  getAttribute(name: string) { return this.attributes.get(name) ?? null; }
  setAttribute(name: string, value: string) { this.attributes.set(name, String(value)); }
  removeAttribute(name: string) { this.attributes.delete(name); }
  hasAttribute(name: string) { return this.attributes.has(name); }
  #flag(name: string, on: boolean) { if (on) this.attributes.set(name, ''); else this.attributes.delete(name); }
  get id() { return this.getAttribute('id') ?? ''; } set id(value) { this.setAttribute('id', value); }
  get className() { return this.getAttribute('class') ?? ''; } set className(value) { this.setAttribute('class', value); }
  get hidden() { return this.hasAttribute('hidden'); } set hidden(on) { this.#flag('hidden', on); }
  get disabled() { return this.hasAttribute('disabled'); } set disabled(on) { this.#flag('disabled', on); }
  get open() { return this.hasAttribute('open'); } set open(on) { this.#flag('open', on); }
  get tabIndex() { return Number(this.getAttribute('tabindex') ?? (/^(BUTTON|A)$/.test(this.tagName) ? 0 : -1)); } set tabIndex(n) { this.setAttribute('tabindex', String(n)); }
  get classList() {
    const all = () => new Set(this.className.split(/\s+/).filter(Boolean)), keep = (set: Set<string>) => { this.className = [...set].join(' '); };
    return {contains: (name: string) => all().has(name), add: (name: string) => keep(all().add(name)), remove: (name: string) => { const set = all(); set.delete(name); keep(set); },
      toggle: (name: string, on = !all().has(name)) => { const set = all(); if (on) set.add(name); else set.delete(name); keep(set); return on; }};
  }
  get parentElement() { return this.parentNode; }
  get children() { return this.childNodes.filter(n => n instanceof StubNode); }
  get textContent(): string { return this.childNodes.map(n => typeof n === 'string' ? n : n.textContent).join(''); }
  set textContent(text: string) { this.replaceChildren(text); }
  set innerHTML(html: string) { this.replaceChildren(); parse(html, this); }
  append(...nodes: (StubNode | string)[]) { for (const n of nodes) { if (n instanceof StubNode) { n.remove(); n.parentNode = this; } this.childNodes.push(n); } }
  remove() { const from = this.parentNode; if (from) from.childNodes = from.childNodes.filter(n => n !== this); this.parentNode = null; }
  replaceChildren(...nodes: (StubNode | string)[]) { for (const n of this.children) n.remove(); this.childNodes = []; this.append(...nodes); }
  get isConnected(): boolean { return this === this.ownerDocument.html || !!this.parentNode?.isConnected; }
  contains(node: unknown) { for (let n = node; n instanceof StubNode; n = n.parentNode) if (n === this) return true; return false; }

  matches(selector: string): boolean {
    return selector.split(',').some(one => {
      const steps = one.trim().split(/\s+/), last = steps.pop() ?? '';
      if (!this.#is(last)) return false;
      let from = this.parentNode;
      while (steps.length) { while (from && !from.#is(steps[steps.length - 1])) from = from.parentNode; if (!from) return false; steps.pop(); from = from.parentNode; }
      return true;
    });
  }
  #is(compound: string): boolean {
    return [...compound.matchAll(/:not\(([^)]*)\)|#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:=["']?([^\]"']*)["']?)?\]|([\w]+)/g)].every(([, not, id, name, key, value, tag]) =>
      not ? !this.#is(not) : id ? this.id === id : name ? this.classList.contains(name) : key ? value === undefined ? this.hasAttribute(key) : this.getAttribute(key) === value : this.tagName === tag.toUpperCase());
  }
  closest(selector: string) { for (let node: StubNode | null = this; node; node = node.parentNode) if (node.matches(selector)) return node; return null; }
  get #under(): StubNode[] { return this.children.flatMap(n => [n, ...n.#under]); }
  querySelectorAll(selector: string) { return this.#under.filter(n => n.matches(selector)); }
  querySelector(selector: string) { return this.querySelectorAll(selector)[0] ?? null; }

  get #laidOut(): boolean { return !this.hidden && (this.parentNode ? this.parentNode.#laidOut : true); }
  getBoundingClientRect() { const {left, top, width, height} = this.#laidOut ? this.box : {left: 0, top: 0, width: 0, height: 0}; return {left, top, width, height, right: left + width, bottom: top + height}; }
  get clientWidth() { return this.box.width; } get offsetWidth() { return this.box.width; } get clientHeight() { return this.box.height; }

  /** Whether someone could reach it: nothing above it is hidden, and no dialog lies over it. */
  get reachable(): boolean {
    if (!this.isConnected || this.disabled) return false;
    for (let node: StubNode | null = this; node; node = node.parentNode) if (node.hidden || node.classList.contains('away') || node.tagName === 'DIALOG' && !node.open) return false;
    const over = this.ownerDocument.html.querySelector('dialog[open]');
    return !over || over.contains(this);
  }
  focus() { if (this.reachable && this.tabIndex >= -1 && (this.hasAttribute('tabindex') || /^(BUTTON|A)$/.test(this.tagName))) this.ownerDocument.focused = this; }
  showModal() {
    if (this.open) throw new Error('InvalidStateError');
    this.before = this.ownerDocument.activeElement; this.open = true;
    (this.querySelector('[autofocus]') ?? this.querySelectorAll('button').find(n => n.reachable))?.focus();
  }
  close() { if (!this.open) return; this.open = false; this.before?.focus(); queueMicrotask(() => this.fire('close')); }

  addEventListener(type: string, run: Listener, options?: boolean | {capture?: boolean}) { this.heard.push({type, run, capture: typeof options === 'boolean' ? options : !!options?.capture}); }
  /** As a browser does: down to it through whatever listens on the way, and back up. */
  fire(type: string, {at = this.ownerDocument.time, detail = 0, x = this.box.left, y = this.box.top, key = '', repeat = false, pointer = 1}: Press = {}) {
    const path: {heard: Heard[]}[] = []; let stopped = false, ended = false;
    const event = Object.assign(new Event(type, {cancelable: true}), {detail, pointerId: pointer, clientX: x, clientY: y, key, repeat, ctrlKey: false, metaKey: false, altKey: false,
      stopPropagation() { ended = true; }, stopImmediatePropagation() { stopped = ended = true; }});
    Object.defineProperties(event, {target: {value: this}, timeStamp: {value: at}});
    for (let node: StubNode | null = this; node; node = node.parentNode) path.push(node);
    path.push(this.ownerDocument);
    const run = (node: {heard: Heard[]}, capture: boolean) => { for (const h of node.heard) if (h.type === type && h.capture === capture && !stopped) h.run(event); };
    for (const node of [...path].reverse()) if (!ended) run(node, true);
    for (const node of type === 'close' ? [this] : path) if (!ended) run(node, false);
    return event;
  }
  /** Pressed by a finger or a mouse, by a key, or (`click`) by something that reads the page out. */
  press(how: Press = {}) { this.fire('pointerdown', how); this.fire('pointerup', how); return this.click({detail: 1, ...how}); }
  /** As a browser does: Enter presses on the way down, Space on the way up. */
  key(key: string, how: Press = {}) {
    const down = this.fire('keydown', {...how, key}), presses = this.tagName === 'BUTTON' && !down.defaultPrevented;
    if (key === 'Enter' && presses) this.click(how);
    const up = this.fire('keyup', {...how, key});
    if (key === ' ' && presses && !up.defaultPrevented) this.click(how);
  }
  click(how: Press = {}) { return this.disabled ? null : this.fire('click', how); }
}

export class StubDocument {
  html = new StubNode('html', this);
  heard: Heard[] = [];
  focused: StubNode | null = null;
  /** ms on the page's clock, for whatever is pressed without a time of its own. */
  time = 0;
  defaultView = {innerHeight: 800, innerWidth: 1280, addEventListener() {}};
  get body() { return required(this.html.querySelector('body'), 'body'); }
  get activeElement() { return this.focused?.reachable ? this.focused : this.body; }
  createElement(tag: string) { return new StubNode(tag, this); }
  /** The words of one element, which lie where it does. */
  createRange() { let on: StubNode | null = null; return {selectNodeContents(node: StubNode) { on = node; }, getClientRects: () => on?.textContent ? [on.getBoundingClientRect()] : []}; }
  querySelector(selector: string) { return this.html.querySelector(selector); }
  querySelectorAll(selector: string) { return this.html.querySelectorAll(selector); }
  addEventListener(type: string, run: Listener, options?: boolean | {capture?: boolean}) { this.heard.push({type, run, capture: typeof options === 'boolean' ? options : !!options?.capture}); }
}

function parse(html: string, into: StubNode) {
  let at = into;
  for (const [, shut, tag, attributes, text] of html.replace(/<!--.*?-->|<!doctype[^>]*>/gis, '').matchAll(/<(\/?)([\w-]+)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*\/?>|([^<]+)/g)) {
    if (text !== undefined) { at.append(plain(text)); continue; }
    if (shut) { while (at !== into && at.tagName !== tag.toUpperCase()) at = at.parentNode ?? into; if (at !== into) at = at.parentNode ?? into; continue; }
    const node = tag === 'html' ? into : new StubNode(tag, into.ownerDocument);
    for (const [, name, value = ''] of attributes.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) node.setAttribute(name, plain(value));
    if (node === into) continue;
    at.append(node);
    if (!VOID.has(tag) && !/^(path|circle|ellipse|line|rect)$/.test(tag)) at = node;
  }
}

/** The page as it is served. `$` finds an element by its id, and `root` is what a module takes for the document. */
export function page() {
  // `root` is only as much of a Document as is used, which no type could say.
  const document = new StubDocument(), root: ReturnType<typeof JSON.parse> = document;
  parse(readFileSync(new URL('../public/index.html', import.meta.url), 'utf8'), document.html);
  Object.assign(globalThis, {Element: StubNode, HTMLElement: StubNode, Node: StubNode});
  const $ = (id: string) => required(document.querySelector(`#${id}`), id);
  return {document, root, $};
}
/** Past whatever was waiting to be told: a dialog closing, or a module being loaded. */
export const settled = async () => { for (let i = 0; i < 3; i++) await new Promise(done => setImmediate(done)); };
