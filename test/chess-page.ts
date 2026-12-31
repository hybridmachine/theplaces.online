// The panel beside the board, on a page made up for it.
import type {Kept} from '../shared/chess/record.ts';
import {chessPanel} from '../public/space/chess/panel.ts';
import {required} from '../shared/guards.ts';
import {StubElement} from './jigsaw-page.ts';
import {browser, table} from './chess-table.ts';

type Page = Omit<StubElement['ownerDocument'], 'createElement'> & {createElement(tag: string): PanelElement};
/** As in a browser, what is taken out of the page loses the focus, even to be put straight back, and so does what is disabled. What isn't in the page can't be scrolled. */
class PanelElement extends StubElement {
  declare ownerDocument: Page;
  #disabled = false; #scrolled = 0;
  #blur() { const {activeElement} = this.ownerDocument; if (activeElement && this.contains(activeElement)) this.ownerDocument.activeElement = null; }
  get disabled() { return this.#disabled; } set disabled(disabled: boolean) { this.#disabled = disabled; if (disabled) this.#blur(); }
  get #high() { const inPage = (node: StubElement): boolean => node.id === 'chess-panel' || !!node.parentNode && inPage(node.parentNode); return inPage(this) ? this.children.length * 27 : 0; }
  get scrollHeight() { return this.#high; } get scrollTop() { return this.#scrolled; } set scrollTop(top: number) { this.#scrolled = Math.max(0, Math.min(top, this.#high - 135)); }
  remove() { this.#blur(); this.#scrolled = 0; const from = this.parentNode?.children; from?.splice(from.indexOf(this), 1); Reflect.deleteProperty(this, 'parentNode'); }
  append(...nodes: StubElement[]) { for (const node of nodes) if (node instanceof PanelElement && node.parentNode) node.remove(); super.append(...nodes); }
  before(...nodes: StubElement[]) { for (const node of nodes) { if (node instanceof PanelElement && node.parentNode) node.remove(); const {children} = this.parentNode; node.parentNode = this.parentNode; children.splice(children.indexOf(this), 0, node); } }
  replaceChildren(...nodes: StubElement[]) { for (const child of [...this.children]) if (child instanceof PanelElement) child.remove(); super.replaceChildren(...nodes); }
}
/** Everything that is in the page, as text. */
export const markup = (node: StubElement): string => [node.className ?? '', node.textContent ?? '', ...Object.values(node.attributes), ...node.children.map(markup)].join(' ');
export function open(game?: Kept, replies = '') {
  const page: Page = Object.assign(new EventTarget(), {hidden: false, activeElement: null, createElement: (tag: string) => new PanelElement(tag, page), elementFromPoint: () => null, defaultView: Object.assign(new EventTarget(), {devicePixelRatio: 1})});
  const root = new PanelElement('section', page), surface = new PanelElement('div', page), acts: string[] = []; root.hidden = true; root.id = 'chess-panel';
  let dived: 'above' | 'choosing' | 'beside' = 'above', changed = false;
  const it = table({slow: true, replies, storage: browser(game), changed: () => panel.update()});
  const act = (name: string) => () => { acts.push(name); };
  const panel = chessPanel(root, it.play, {leave: act('leave'), dive: act('dive'), rise: act('rise'), whole: act('whole'), get changed() { return changed; }, board() { surface.focus(); acts.push('board'); }, get dived() { return dived; }});
  const walk = (node: StubElement): StubElement[] => [node, ...node.children.flatMap(walk)], all = (test: (node: StubElement) => boolean) => walk(root).filter(test);
  const buttons = () => all(node => node.tag === 'button').map(node => node.textContent).filter(name => name !== 'Moves so far');
  const find = (name: string) => required(all(node => node.tag === 'button' && node.textContent === name)[0], name);
  return {it, play: it.play, panel, root, page, surface, acts, all, buttons, find, press: (name: string, detail = 1) => find(name).click(detail), text: () => markup(root),
    title: () => all(node => node.tag === 'h2')[0]?.textContent, dive(to: typeof dived) { dived = to; panel.update(); }, turn(on: boolean) { changed = on; panel.update(); }};
}
