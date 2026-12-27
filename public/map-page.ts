// The panel that shows the visitor's map: a tab for each floor they have been on, the page drawn and in words, and the one way
// to clear it. Loaded at the first press of Map.
import {required} from '../shared/guards.ts';
import {PAGES, pageAt, type Explored, type PageId, type Standing} from '../shared/explored.ts';
import {mapPlan, onPage, pagesReached} from '../shared/map-plan.ts';
import {pageSvg, pageWords, standingWords, turnWords, widthWithin, type Marker} from './space/map/drawing.ts';
import type {Explorer} from './space/map/explorer.ts';

/** `left` and `bag` are null in a visit without objects. */
export interface MapSource {
  explorer: Explorer;
  at: Standing & {yaw: number};
  left(): {id: string; name: string; leadsTo: string; at: Standing}[] | null;
  bag(): {name: string; leadsTo: string}[] | null;
  restart(): void;
}

// The least height a page is drawn in, however low the window, and what the rest of the panel takes of a taller one.
const LOWEST = 340, AROUND = 350;

export class MapPage {
  #root: Document;
  #source: () => MapSource | null;
  #open: (id: string) => void;
  #page: PageId = 'yard';
  #drawn: Explored | null = null;   // what the panel shows, so that a change made elsewhere is noticed
  #dialog: HTMLDialogElement;

  constructor({root = document, source, open}: {root?: Document; source: () => MapSource | null; open: (id: string) => void}) {
    this.#root = root; this.#source = source; this.#open = open;
    this.#dialog = this.#$<HTMLDialogElement>('dialog');
    this.#dialog.addEventListener('close', () => this.#closed());
    this.#$('tabs').addEventListener('keydown', event => this.#key(event));
    this.#$('restart').addEventListener('click', () => this.#ask(true));
    this.#$('keep').addEventListener('click', () => this.#ask(false));
    this.#$('clear').addEventListener('click', () => this.#restart());
    root.defaultView?.addEventListener('resize', () => { if (this.#dialog.open) this.#draw(); });
  }
  #$<T extends HTMLElement = HTMLElement>(id: string) { return required(this.#root.querySelector<T>(`#map-${id}`), id); }

  /** Called every frame. The page behind can stop having a map while it is being looked at, and another tab can change it. */
  sync(shown: boolean) {
    if (!this.#dialog.open) return;
    if (!shown) this.#dialog.close();
    else if (this.#source()?.explorer.explored !== this.#drawn) this.#draw();
  }

  async show() {
    const source = this.#source();
    if (!source || this.#dialog.open) return;
    this.#page = pageAt(source.at);
    this.#ask(false, false);
    this.#open('#map-dialog');
    this.#draw();   // once it is open and has a width
    this.#find();
    this.#tab()?.focus({preventScroll: true});
  }

  #tab() { return this.#root.querySelector<HTMLElement>('#map-tabs [aria-selected=true]'); }

  #draw() {
    const source = this.#source();
    if (!source) return;
    const {explorer, at} = source, {explored} = explorer, pages = pagesReached(explored, at);
    if (!pages.includes(this.#page)) this.#page = pageAt(at);
    const plan = mapPlan(this.#page, explored), here = onPage(this.#page, at), left = source.left() ?? [];
    const markers: Marker[] = left.flatMap(({id, name, at}) => { const p = onPage(this.#page, at); return p ? [{at: p, kind: 'left' as const, id, label: name}] : []; });
    if (here) markers.push({at: here, kind: 'you', yaw: at.yaw, label: standingWords(at), note: turnWords(at)});

    this.#drawTabs(pages, page => !!onPage(page, at));
    const picture = this.#$('picture'), room = (this.#root.defaultView?.innerHeight ?? 0) - AROUND;
    // Where there is room every page takes the same height, so the tabs stay put as the pages are turned.
    const height = Math.max(0, Math.min(room, picture.clientWidth));
    picture.style.minHeight = `${height}px`;
    picture.innerHTML = pageSvg(plan, markers, Math.floor(Math.min(picture.clientWidth, widthWithin(plan, Math.max(LOWEST, height)))));
    this.#$('words').textContent = pageWords(plan, markers);
    this.#$('where').textContent = here ? `You are ${standingWords(at)}.` : '';
    this.#$('kept').hidden = explorer.kept;
    this.#drawn = explored;
  }

  #drawTabs(pages: readonly PageId[], here: (page: PageId) => boolean) {
    const tabs = this.#$('tabs'), focused = tabs.contains(this.#root.activeElement);
    const make = (tag: string, className: string, text = '') => Object.assign(this.#root.createElement(tag), {className, textContent: text});
    const groups = new Map<string, HTMLElement>();
    for (const {id, group, name} of PAGES) if (pages.includes(id)) {
      let box = groups.get(group);
      if (!box) {
        groups.set(group, box = make('div', 'map-group'));
        box.setAttribute('role', 'presentation');
        // Each tab says its group for itself, so the label is only for the eye.
        if (group !== name) { const label = make('span', 'map-label', group); label.setAttribute('aria-hidden', 'true'); box.append(label); }
      }
      const tab = make('button', 'map-tab', name), selected = id === this.#page;
      tab.id = `map-tab-${id}`;
      tab.setAttribute('role', 'tab'); tab.setAttribute('aria-controls', 'map-sheet');
      tab.setAttribute('aria-selected', String(selected)); tab.tabIndex = selected ? 0 : -1;
      if (group !== name) tab.append(make('span', 'sr-only', `, ${group}`));
      if (here(id)) tab.append(make('span', 'map-here'), make('span', 'sr-only', ', you are here'));
      tab.addEventListener('click', () => this.#turn(id));
      box.append(tab);
    }
    tabs.replaceChildren(...groups.values());
    this.#$('sheet').setAttribute('aria-labelledby', `map-tab-${this.#page}`);
    if (focused) this.#tab()?.focus({preventScroll: true});
    // On a phone the tabs scroll. Only they should, so this is not left to scrollIntoView, which moves the panel too.
    const tab = this.#tab();
    if (tab) tabs.scrollLeft += tab.getBoundingClientRect().left - tabs.getBoundingClientRect().left - (tabs.clientWidth - tab.offsetWidth) / 2;
  }

  // In a low window the page scrolls under the tabs. It opens where the visitor is.
  #find() {
    const body = this.#$('picture').closest<HTMLElement>('.map-body'), you = this.#root.querySelector('#map-picture [data-kind=you]');
    if (!body) return;
    body.scrollTop = 0;
    const below = (you?.getBoundingClientRect().bottom ?? 0) + 24 - body.getBoundingClientRect().bottom;
    if (below > 0) body.scrollTop = below + body.clientHeight / 4;
  }
  #turn(page: PageId) {
    this.#page = page;
    this.#draw();
    this.#find();
    this.#tab()?.focus({preventScroll: true});
  }
  #key(event: KeyboardEvent) {
    const tabs = [...this.#root.querySelectorAll<HTMLElement>('#map-tabs [role=tab]')], at = tabs.findIndex(t => t === event.target);
    const to = {ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1}[event.key];
    if (to === undefined || at < 0 || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    tabs[(to + tabs.length) % tabs.length].click();
  }

  // The question takes the link's place, with Keep it where the link was, so that a second press there clears nothing.
  #ask(asking: boolean, focus = true) {
    this.#$('ask').hidden = !asking; this.#$('restart').hidden = asking;
    if (focus) this.#$(asking ? 'keep' : 'restart').focus();
  }
  #restart() {
    const source = this.#source();
    source?.restart();
    if (source) this.#page = pageAt(source.at);
    this.#draw();
    this.#ask(false);
  }

  // Back to the button, or to whatever stands in for it if the map has gone.
  #closed() {
    const next = ['#map-button', '#walk-help-button', '#about-button'].map(id => this.#root.querySelector<HTMLElement>(id)).find(node => node && !node.hidden);
    next?.focus({preventScroll: true});
  }
}
