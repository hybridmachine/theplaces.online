// The page's Map button: there while the visitor is at large in a view that keeps a map. Its panel loads at the first press.
// This module itself is loaded once the view has its map, so nothing of the map is asked for before that.
import {required} from '../shared/guards.ts';
import type {MapPage, MapSource} from './map-page.ts';
import type {SpaceView} from './space/space-view.ts';
import type {Travel} from './space/travel.ts';
import {mementoFault} from './space/view-settings.ts';

/** The part of the view it uses. The painting has none of it. */
export type MapView = Partial<Pick<SpaceView, 'explorer' | 'state' | 'atLarge' | 'tellExplorer' | 'tellMementos'>> & {travel?: Pick<Travel, 'cancel'> | null};

export class MapButton {
  #root: Document;
  #view: () => MapView;
  #toast: (text: string) => void;
  #open: (id: string) => void;
  #button: HTMLElement;
  #page: MapPage | null = null;
  #opening = false;
  #fault = mementoFault() === 'map';

  constructor({root = document, view, toast, open}: {root?: Document; view: () => MapView; toast: (text: string) => void; open: (id: string) => void}) {
    this.#root = root; this.#view = view; this.#toast = toast; this.#open = open;
    this.#button = this.#$('map-button');
    this.#button.addEventListener('click', () => this.#press());
  }
  #$<T extends HTMLElement = HTMLElement>(id: string) { return required(this.#root.querySelector<T>(`#${id}`), id); }

  get #shown() { const {explorer, atLarge} = this.#view(); return !!explorer && !!atLarge; }
  #source(): MapSource | null {
    const view = this.#view(), {explorer, state} = view;
    if (!explorer || !state || !this.#shown) return null;
    let bag: MapSource['bag'] = null, left: MapSource['left'] = null;
    view.tellMementos?.(visit => { if (!visit.absent) ({bag, left} = visit.found()); });
    return {explorer, at: state, bag, left, restart: () => {
      view.travel?.cancel();   // by something that is about to go home
      let kept = true;
      view.tellExplorer?.(map => { map.clear(state); ({kept} = map); });
      view.tellMementos?.(visit => { const back = visit.restart(); if (!visit.absent) kept &&= back; });
      return kept;
    }};
  }

  /** Once a frame, after it is drawn. */
  sync() {
    const shown = this.#shown;
    if (this.#button.hidden === shown) {
      if (!shown && this.#root.activeElement === this.#button) {
        const help = this.#$('walk-help-button');
        (help.hidden ? this.#$('about-button') : help).focus({preventScroll: true});
      }
      this.#button.hidden = !shown;
    }
    try { this.#page?.sync(shown); } catch (error) { this.#fail(error); }
  }
  async #press() {
    if (this.#opening) return;
    this.#opening = true;
    try {
      if (this.#fault) { this.#fault = false; throw new Error('Asked to fail.'); }   // the first time only
      this.#page ??= new (await import('./map-page.ts')).MapPage({root: this.#root, source: () => this.#source(), open: this.#open});
      await this.#page.show();
    } catch (error) { this.#fail(error); }   // the next press tries again
    finally { this.#opening = false; }
  }
  #fail(error: unknown) {
    console.warn('The map could not be shown.', error);
    this.#$<HTMLDialogElement>('map-dialog').close();
    this.#toast("The map won't open just now.");
  }
}
