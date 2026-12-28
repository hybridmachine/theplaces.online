// Makes a visit's objects for a view: what they lead with, and what draws them in each place it has.
import type * as THREE from 'three';
import type {BrowserStorage} from '../../visit-memory.ts';
import type {Travel} from '../travel.ts';
import {tendCabin, type CabinHost} from './cabin.ts';
import {MementoVisit} from './visit.ts';
import {yardShelf} from './yard.ts';

/** The part of SpaceView it uses. */
export interface MementoHost extends CabinHost {
  readonly storage?: BrowserStorage | null;
  readonly motion: boolean;
  /** Null until it has loaded, and once it has failed: then nothing leads anywhere. */
  readonly travel: Travel | null;
  readonly scene: THREE.Scene;
  readonly yard: {parts: {terrain: THREE.Mesh; cover: THREE.Object3D}} | null;
}

export function openMementos(three: typeof THREE, view: MementoHost): MementoVisit {
  const visit: MementoVisit = new MementoVisit({three, storage: view.storage, motion: () => view.motion, tend: () => cabin(),
    travel: {canGo: to => !!view.travel?.canGo(to), go: to => !!view.travel?.go(to), cancel: () => view.travel?.cancel()}});
  // The yard is there from the start; the cabin is built, and may be again, as the visitor nears it.
  const cabin = tendCabin(three, visit, view);
  if (view.yard) visit.shelf('yard', yardShelf(three, {scene: view.scene, terrain: view.yard.parts.terrain, cover: view.yard.parts.cover}));
  return visit;
}
