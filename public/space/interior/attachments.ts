// What a visitor has of their own in the cabin's rooms, lit, hidden and given up to the flat light as its furniture is.
import type {BufferGeometry, Group, Material, Object3D, Scene} from 'three';
import type {InteriorPlan} from '../../../shared/interior-plan.ts';
import type {Attach, Attachment, Finish} from './construction.ts';
import type {InteriorLight, Materials} from './model.ts';

/** Materials for things that are attached. They last until this is disposed of, however many things come and go. */
export interface Finishes {
  /** How the cabin's own brass, copper and iron take the light. */
  readonly metal: Finish;
  /** One of the shell's own by name, or one from light.ts's options. The same options object always gives the same one: the lit one,
   * and once the light is given up the flat one. */
  material(options: Finish | string): Material;
  /** Draws each of them once in the next picture, on nothing that can be seen, so that its program is there before a thing needs it. */
  warm(): void;
  dispose(): void;
}
interface Kept extends Finishes {fallBack(): Map<Material, Material>; rewarm(): void}
interface Attached {object: Object3D; room: string}
interface Host {
  scene: Scene; interior: InteriorPlan; metal: Finish;
  tools(): Omit<Attachment, 'material'>;
  light(): InteriorLight | null;
  /** The shell's materials as they are now. */
  shell(): Materials;
  flatOf(options: Finish): Material;
  sees(room: string): boolean;
}

export function createAttachments(THREE: typeof import('three'), {scene, interior, metal, tools, light, shell, flatOf, sees}: Host) {
  const attached = new Set<Attached>(), all = new Set<Kept>();
  let disposed = false;
  // One triangle with no size, with the attributes that lit geometry has: three makes a program for a material and those.
  const speck = () => {
    const g = new THREE.BufferGeometry();
    for (const [name, n] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2], ['light', 4], ['spill', 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(3 * n), n));
    return g;
  };

  const finishes = (): Kept => {
    const own = new Map<Finish, Material>();
    let warming: {group: Group; geometry: BufferGeometry} | null = null, asked = false;
    const cool = () => { warming?.group.removeFromParent(); warming?.geometry.dispose(); warming = null; };
    const kept: Kept = {
      metal,
      material(want) {
        if (typeof want === 'string') return shell()[want];
        const m = own.get(want) ?? light()?.material(want) ?? flatOf(want);
        own.set(want, m); return m;
      },
      warm() {
        cool(); if (disposed || !own.size) return;
        asked = true;
        const group = new THREE.Group(), geometry = speck(), left = new Set<Material>(own.values()); group.name = 'warming';
        for (const m of own.values()) {
          const mesh = Object.assign(new THREE.Mesh(geometry, m), {frustumCulled: false, raycast() {}});
          // Only in the visitor's own picture: a target may have another colour space, and so another program.
          mesh.onAfterRender = renderer => { if (!renderer.getRenderTarget() && left.delete(m) && !left.size) cool(); };
          group.add(mesh);
        }
        warming = {group, geometry}; scene.add(group);
      },
      rewarm() { if (asked) kept.warm(); },
      fallBack() {
        const swapped = new Map<Material, Material>();
        for (const [want, m] of own) { const flat = flatOf(want); swapped.set(m, flat); own.set(want, flat); }
        return swapped;
      },
      dispose() { cool(); all.delete(kept); for (const m of own.values()) m.dispose(); own.clear(); },
    };
    all.add(kept); return kept;
  };

  return {
    finishes: (): Finishes => finishes(),
    // `make` returns an Object3D, whose meshes may change their geometry later but keep the materials that `material` gave them. Those
    // last as long as the thing does, unless they come from `lasting`. Returns what takes it all away again. Whoever made a texture frees it.
    attach(name: string, room: string, make: Attach, lasting?: Finishes) {
      if (disposed || !interior.rooms.some(r => r.id === room)) throw new Error(`Nothing can be put in ${room}.`);
      const used = lasting ?? finishes(), object = make({...tools(), material: used.material}), entry: Attached = {room, object};
      object.name = name; object.visible = sees(room);
      attached.add(entry); scene.add(object);
      return () => {
        if (!attached.delete(entry)) return;
        scene.remove(object); object.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
        if (used !== lasting) used.dispose();
      };
    },
    show() { for (const {object, room} of attached) object.visible = sees(room); },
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
