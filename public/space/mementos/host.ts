// Makes a visit's objects for a view: what they lead with, and what draws them in each place it has.
import type * as THREE from 'three';
import {isRecord} from '../../../shared/guards.ts';
import type {BrowserStorage} from '../../visit-memory.ts';
import type {Travel} from '../travel.ts';
import {mementoFault} from '../view-settings.ts';
import {tendShip, type AboardHost} from './aboard.ts';
import {tendCabin, type CabinHost} from './cabin.ts';
import type {Turning} from './look-down.ts';
import {tendOak, type OakHost} from './oak.ts';
import {MementoVisit, type Tended} from './visit.ts';
import {tendYard, yardShelf} from './yard.ts';

/** The part of SpaceView it uses. */
export interface MementoHost extends CabinHost, OakHost, AboardHost {
  readonly storage?: BrowserStorage | null;
  readonly motion: boolean;
  /** Null until it has loaded, and once it has failed: then nothing leads anywhere. */
  readonly travel: Travel | null;
  /** Asks for it again if it failed to come. */
  loadTravel?(): void;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  /** Aboard, the ship is seen through a camera of its own. */
  readonly shipPreview?: NonNullable<AboardHost['shipPreview']> & {readonly camera: THREE.PerspectiveCamera} | null;
  /** True while the visitor has paused their view. */
  readonly shipPaused?: boolean;
  turning: Turning | null;
  readonly renderer: THREE.WebGLRenderer | null;
  readonly yard: {parts: {terrain: THREE.Mesh; cover: THREE.Object3D}} | null;
}

// three draws nothing with a program that could not be made, and says so only there. What it was for would still be offered and told of,
// so all of them go.
function checkPrograms(renderer: THREE.WebGLRenderer | null) {
  for (const p of renderer?.info?.programs ?? []) {
    if ('diagnostics' in p && isRecord(p.diagnostics) && p.diagnostics.runnable === false && String(p.cacheKey).includes('memento-')) throw new Error(`${p.name} cannot be drawn`);
  }
}

const warm = (place: Tended) => place.warm();

// What ?mementoFail= asks for: see mementoFault.
function fail(visit: MementoVisit, part: string | null) {
  if (part === 'draw') visit.sparks.material.onBeforeCompile = shader => { shader.fragmentShader = 'asked to fail'; };
  if (part !== 'model') return;
  const {bake} = visit;
  visit.bake = (three, id, ...rest) => { if (id === 'stone') throw new Error('Asked to fail.'); return bake(three, id, ...rest); };
}

export function openMementos(three: typeof THREE, view: MementoHost): MementoVisit {
  const fault = mementoFault();
  if (fault === 'load') throw new Error('Asked to fail.');
  const visit: MementoVisit = new MementoVisit({three, storage: view.storage, motion: () => view.motion, tend: () => {
    checkPrograms(view.renderer);
    let built = false;
    for (const place of places) built = place.built() || built;
    return built || places.some(warm);
  },
    gaze: {turn(turning) { view.turning = turning; }, still: () => !view.motion || !!view.shipPaused,
      sight() { const {position, fov} = (view.shipPreview ?? view).camera; return {eye: position.toArray(), fov}; }},
    travel: {canGo: to => !!view.travel?.canGo(to), go: to => !!view.travel?.go(to), cancel: () => view.travel?.cancel(), wanted: () => view.loadTravel?.()}});
  fail(visit, fault);
  // The yard is there from the start; the cabin and the oak are built, and may be again, as the visitor nears them, and the ship on every boarding.
  const shelf = view.yard && yardShelf(three, {scene: view.scene, terrain: view.yard.parts.terrain, cover: view.yard.parts.cover});
  const places: readonly Tended[] = [tendCabin(three, visit, view), tendOak(three, visit, view), tendShip(three, visit, view), tendYard(shelf, visit.sparks.material, view)];
  if (shelf) visit.shelf('yard', shelf);
  return visit;
}
