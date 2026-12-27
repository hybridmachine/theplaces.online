// Where this visitor has stood, kept in their browser. The visit always has its map; keeping it is optional.
import {explore, joinExplored, nothingExplored, readExplored, writeExplored, type Explored, type Standing} from '../../../shared/explored.ts';
import {KeptRecord} from '../../kept-record.ts';
import type {BrowserStorage} from '../../visit-memory.ts';

export const EXPLORED_KEY = 'a-view:explored:lakeside-cottage';

export class Explorer {
  #record: KeptRecord<Explored>;
  #explored = nothingExplored;
  #unsaved = false;   // the last save failed, or the stored map is from a later version

  constructor({storage}: {storage?: BrowserStorage | null}) {
    this.#record = new KeptRecord({storage, key: EXPLORED_KEY, version: 1, read: readExplored, write: writeExplored});
    this.#take();
  }
  get explored() { return this.#explored; }
  get kept() { return this.#record.available && !this.#unsaved; }

  // Joins what is stored with what this visit holds, so that nothing seen in either is lost.
  #take() {
    const loaded = this.#record.load();
    if (loaded.state === 'kept') this.#explored = joinExplored(this.#explored, loaded.value);
    else if (loaded.state === 'ahead') this.#unsaved = true;
  }
  // Another tab may have written since this one last read. Joining can bring in its clearing of the map,
  // which drops the room stood in here, so that room goes back on.
  #save(at: Standing) {
    let result = this.#record.save(this.#explored);
    if (result === 'newer') {
      this.#take();
      this.#explored = explore(this.#explored, at);
      result = this.#record.save(this.#explored);
    }
    this.#unsaved = result !== 'saved';
  }
  // Called every frame: storage is touched only when the area is new.
  note(at: Standing) {
    const next = explore(this.#explored, at);
    if (next === this.#explored) return;
    this.#explored = next;
    this.#save(at);
  }
  // Reads first, so that the new reset number is above the other tabs' and they cannot bring the old map back.
  clear(at: Standing) {
    this.#take();
    this.#explored = explore({reset: this.#explored.reset + 1, areas: nothingExplored.areas}, at);
    this.#save(at);
  }
  // A null key is the whole of site storage cleared: nothing to read, and nothing is written for it.
  storageChanged(key: string | null) { if (key === EXPLORED_KEY) this.#take(); }
}
