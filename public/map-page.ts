// The panel that shows the visitor's map: a tab for each floor they have been on, the page drawn and in words, and the one way
// to clear it. Loaded at the first press of Map.
import {required} from '../shared/guards.ts';
import {PAGES, pageAt, type Explored, type PageId, type Standing} from '../shared/explored.ts';
import {mapPlan, onPage, pagesReached} from '../shared/map-plan.ts';
import {leftWords, pageSvg, pageWords, sheet, standingWords, turnWords, type Marker} from './space/map/drawing.ts';
import type {Explorer} from './space/map/explorer.ts';

/** Both lists are null in a visit without objects. */
export interface MapSource {
  explorer: Explorer;
  at: Standing & {yaw: number};
  left: readonly {id: string; name: string; leadsTo: string; home: boolean; at: Standing}[] | null;
  bag: readonly {name: string; leadsTo: string}[] | null;
  /** False if the browser would not keep it. */
  restart(): boolean;
}

/** Whether anything has been found. Until then the map doesn't speak of objects. */
const found = (source: MapSource | null) => !!source?.left?.length || !!source?.bag?.length;

export class MapPage {
  #root: Document;
  #source: () => MapSource | null;
  #open: (id: string) => void;
  #page: PageId = 'yard';
  #ringed: string | null = null;    // the object chosen from the list
  // What the panel shows, so that a change made elsewhere is noticed.
  #drawn: Explored | null = null;
  #things = '';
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
    else {
      const source = this.#source();
      if (source?.explorer.explored !== this.#drawn || JSON.stringify([source?.left, source?.bag]) !== this.#things) this.#draw();
    }
  }

  async show() {
    const source = this.#source();
    // Another panel may have been opened while this one was loading.
    if (!source || this.#root.querySelector('dialog[open]')) return;
    this.#page = pageAt(source.at); this.#ringed = null; this.#$('said').textContent = '';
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
    const {explorer, at, bag} = source, {explored} = explorer, pages = pagesReached(explored, at);
    if (!pages.includes(this.#page)) this.#page = pageAt(at);
    const plan = mapPlan(this.#page, explored), here = onPage(this.#page, at);
    // Something may lie where this map has not been, if the two records were kept apart. It has no place on it then.
    const things = (source.left ?? []).map(thing => ({...thing, where: leftWords(thing.at, explored)})), left = things.filter(t => !t.home), mapped = things.filter(t => t.where);
    const markers: Marker[] = mapped.flatMap(({id, name, home, at}) => { const p = onPage(this.#page, at); return p ? [{at: p, kind: 'left' as const, id, label: name, home, ringed: id === this.#ringed}] : []; });
    if (here) markers.push({at: here, kind: 'you', yaw: at.yaw, label: standingWords(at), note: turnWords(at)});

    this.#drawTabs(pages, page => !!onPage(page, at), page => mapped.some(t => !t.home && pageAt(t.at) === page));
    const picture = this.#$('picture'), {width, height} = sheet(plan, picture.clientWidth, this.#root.defaultView?.innerHeight ?? 0);
    picture.style.minHeight = `${height}px`;
    picture.innerHTML = pageSvg(plan, markers, width);
    this.#$('words').textContent = pageWords(plan, markers);
    this.#$('where').textContent = here ? `You are ${standingWords(at)}.` : '';
    this.#$('kept').hidden = explorer.kept;
    this.#drawLists(left, bag ?? []);
    this.#$('question').textContent = found(source) ? 'Clear your map and put everything back where you found it?' : 'Clear your map?';
    this.#drawn = explored; this.#things = JSON.stringify([source.left, bag]);
  }

  // A list with nothing in it isn't there.
  #drawLists(left: readonly {id: string; name: string; leadsTo: string; where: string | null; at: Standing}[], bag: NonNullable<MapSource['bag']>) {
    const line = (name: string, where: string | null, leadsTo: string) => `${name.charAt(0).toUpperCase()}${name.slice(1)}${where ? `, ${where}` : ''}. Goes to ${leadsTo}.`;
    const fill = (id: string, items: HTMLElement[]) => {
      const list = this.#$(id), box = required(list.parentElement, id), focused = list.contains(this.#root.activeElement) ? this.#root.activeElement?.id : null;
      list.replaceChildren(...items); box.hidden = !items.length;
      if (focused) (this.#root.querySelector<HTMLElement>(`#${focused}`) ?? this.#tab())?.focus({preventScroll: true});
    };
    const item = () => this.#root.createElement('li');
    fill('bag', bag.map(({name, leadsTo}) => Object.assign(item(), {textContent: line(name, null, leadsTo)})));
    fill('left', left.map(({id, name, where, leadsTo, at}) => {
      const li = item(), text = line(name, where, leadsTo);
      if (!where) { li.textContent = text; return li; }
      const button = Object.assign(this.#root.createElement('button'), {id: `map-left-${id}`, className: 'map-line', textContent: text});
      button.addEventListener('click', () => this.#turn(pageAt(at), id));
      li.append(button);
      return li;
    }));
  }

  #drawTabs(pages: readonly PageId[], here: (page: PageId) => boolean, holds: (page: PageId) => boolean) {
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
      if (holds(id)) tab.append(make('span', 'map-gold'), make('span', 'sr-only', ', something left here'));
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

  // In a low window the page scrolls under the tabs. It opens where the visitor is, or what they have chosen.
  #find() {
    const body = this.#$('picture').closest<HTMLElement>('.map-body'), you = this.#root.querySelector(`#map-picture ${this.#ringed ? '[data-ringed]' : '[data-kind=you]'}`);
    if (!body) return;
    body.scrollTop = 0;
    const below = (you?.getBoundingClientRect().bottom ?? 0) + 24 - body.getBoundingClientRect().bottom;
    if (below > 0) body.scrollTop = below + body.clientHeight / 4;
  }
  #turn(page: PageId, ringed: string | null = null) {
    this.#page = page; this.#ringed = ringed;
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
    if (asking) this.#$('said').textContent = '';
    if (focus) this.#$(asking ? 'keep' : 'restart').focus();
  }
  #restart() {
    const before = this.#source(), had = found(before), kept = before?.restart(), source = this.#source();
    if (source) this.#page = pageAt(source.at);
    this.#ringed = null;
    this.#draw();
    this.#ask(false);
    const back = had && source?.left && !found(source);
    if (source) this.#$('said').textContent = `Your map is clear${back ? ', and everything is back where you found it' : ''}.${kept ? '' : ' This browser isn\'t keeping that. It lasts for this visit.'}`;
  }

  // Back to the button, or to whatever stands in for it if the map has gone.
  #closed() {
    const next = ['#map-button', '#walk-help-button', '#about-button'].map(id => this.#root.querySelector<HTMLElement>(id)).find(node => node && !node.hidden);
    next?.focus({preventScroll: true});
  }
}
