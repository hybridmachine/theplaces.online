// What a visitor has of their own in a place with painted-in light, the cabin, the Old Oak or the Celestial: lit, hidden and given up to
// the flat light as what was built there is.
import type {Material, Object3D, Sphere} from 'three';
import type {Attaching, Finish} from './construction.ts';
import type {Materials, SphereVisitor} from './model.ts';
import {warmUp} from '../warming.ts';

/** Materials for things that are attached. They last until this is disposed of, however many things come and go. */
export interface Finishes {
  /** How the place's own brass, copper and iron take the light. */
  readonly metal: Finish;
  /** One of the shell's own by name, or one from light.ts's options. The same options object always gives the same one: the lit one,
   * and once the light is given up the flat one. */
  material(options: Finish | string): Material;
  /** Draws each of them, and any `others` that these things use, once in the next picture, on nothing that can be seen, so that its
   * program is there before a thing needs it. */
  warm(others?: readonly Material[]): void;
  dispose(): void;
}
interface Kept extends Finishes {fallBack(): Map<Material, Material>; rewarm(): void}
interface Attached {object: Object3D; room: string; over: {object: Object3D; sphere: Sphere} | null}
/** The place, and the `Tools` it gives for making a thing in it. */
export interface Host<Tools> {
  scene: Object3D; metal: Finish;
  has(room: string): boolean;
  tools(): Tools;
  /** What makes lit materials, until the light is given up. */
  light(): {material(options: Finish): Material} | null;
  /** The shell's materials as they are now. */
  shell(): Materials;
  flatOf(options: Finish): Material;
  sees(room: string): boolean;
}

export function createAttachments<Tools extends object>(THREE: typeof import('three'), {scene, metal, has, tools, light, shell, flatOf, sees}: Host<Tools>) {
  const attached = new Set<Attached>(), all = new Set<Kept>();
  // What gives light of its own goes in with the lamps' halos and the flames, over the live windows.
  const overlay = new THREE.Group(); overlay.name = 'attached-light';
  let disposed = false;

  const finishes = (): Kept => {
    const own = new Map<Finish, Material>();
    let cool = () => {}, asked: readonly Material[] | null = null;
    const kept: Kept = {
      metal,
      material(want) {
        if (typeof want === 'string') return shell()[want];
        const m = own.get(want) ?? light()?.material(want) ?? flatOf(want);
        own.set(want, m); return m;
      },
      warm(others = []) {
        cool(); if (disposed || !own.size) return;
        asked = others; cool = warmUp(THREE, scene, [...own.values(), ...others]);
      },
      rewarm() { if (asked) kept.warm(asked); },
      fallBack() {
        const swapped = new Map<Material, Material>();
        for (const [want, m] of own) { const flat = flatOf(want); swapped.set(m, flat); own.set(want, flat); }
        return swapped;
      },
      dispose() { cool(); all.delete(kept); for (const m of own.values()) m.dispose(); own.clear(); },
    };
    all.add(kept); return kept;
  };

  const show = ({object, room, over}: Attached) => { object.visible = sees(room); if (over) over.object.visible = object.visible; };
  return {
    overlay,
    /** Passes on a sphere round each light of its own that isn't hidden with its room. */
    eachShown(fn: SphereVisitor) { for (const {over} of attached) if (over?.object.visible) fn(over.sphere); },
    finishes: (): Finishes => finishes(),
    // `make` returns an Object3D, whose meshes may change their geometry later but keep the materials that `material` gave them. Those
    // last as long as the thing does, unless they come from `lasting`. Returns what takes it all away again. Whoever made a texture frees it.
    attach(name: string, room: string, make: (context: Tools & Attaching) => Object3D, lasting?: Finishes) {
      if (disposed || !has(room)) throw new Error(`Nothing can be put in ${room}.`);
      const used = lasting ?? finishes(); let over: Attached['over'] = null;
      const object = make({...tools(), material: used.material, over: (object, sphere) => { over = {object, sphere}; }}), entry: Attached = {room, object, over};
      object.name = name; show(entry);
      attached.add(entry); scene.add(object); if (entry.over) overlay.add(entry.over.object);
      return () => {
        if (!attached.delete(entry)) return;
        for (const part of [object, entry.over?.object]) { part?.removeFromParent(); part?.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }
        if (used !== lasting) used.dispose();
      };
    },
    show() { for (const entry of attached) show(entry); },
    /** Every material of theirs for a flat one, and what they have of the shell's own for `flat`'s. */
    fallBack(was: Materials, flat: Materials) {
      const swapped = new Map(Object.entries(was).map(([key, m]) => [m, flat[key]]));
      const old = [...all].flatMap(kept => { const own = kept.fallBack(); for (const [m, to] of own) swapped.set(m, to); return [...own.keys()]; });
      for (const {object} of attached) object.traverse(o => { if (o instanceof THREE.Mesh) o.material = swapped.get(o.material) ?? o.material; });
      for (const kept of all) kept.rewarm();
      for (const m of old) m.dispose();
    },
    dispose() { disposed = true; for (const kept of all) kept.dispose(); },
  };
}
