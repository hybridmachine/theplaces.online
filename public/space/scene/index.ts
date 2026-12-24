import {disposeMeshes} from './dispose.ts';
import type {SceneOptions, CloudUniforms, Ripple, SkyColours} from './types.ts';
import {buildTreehouse, clearLanding, gradeApproach} from './treehouse.ts';
import {buildCabin} from './cabin.ts';
import {buildCover} from './cover.ts';
import {buildGarden} from './garden.ts';
import {buildGround} from './ground.ts';
import {buildHills} from './hills.ts';
import {buildPathLights} from './lights.ts';
import {buildOak, buildWoods} from './trees.ts';
import {buildWheelbarrow} from './wheelbarrow.ts';

// The painted yard as named parts: terrain, lake, wall, cabin, oak, woods, cover, garden, wheelbarrow, lights, hills. `art` is the loaded bundle
// (art-loader.js); the scene uses its textures but leaves them to the bundle's own dispose.
export function buildScene(THREE: typeof import('three'), {space, dressing, art, treehouse = false, cloudUniforms = undefined}: SceneOptions & {treehouse?: boolean; cloudUniforms?: CloudUniforms}) {
  const hills = buildHills(THREE, {space, art}), cover = buildCover(THREE, {space, dressing, art});
  const ground = buildGround(THREE, {space, dressing, art, profile: hills.profile, cloudUniforms, reeds: cover.reeds});
  const cabin = buildCabin(THREE, {space, dressing, art});
  const lights = buildPathLights(THREE, {space, dressing, art}), garden = buildGarden(THREE, {space, dressing, art});
  const fixedParts = {terrain: ground.terrain, lake: ground.lake, wall: ground.wall, cabin: cabin.object, oak: buildOak(THREE, {space, dressing, art}).object,
    woods: buildWoods(THREE, {space, dressing, art}).object, cover: cover.object, garden: garden.object, wheelbarrow: buildWheelbarrow(THREE, {space, art, terrain: ground.terrain}),
    lights: lights.object, hills: hills.object};
  const parts: typeof fixedParts & {treehouse?: ReturnType<typeof buildTreehouse>['object']} = fixedParts;
  const group = new THREE.Group(); group.name = 'yard';
  let exterior: ReturnType<typeof buildTreehouse> | null = null;
  let restore: (() => void) | undefined, restoreCanopy: (() => void) | undefined;
  if (treehouse) {
    try {
      exterior = buildTreehouse(THREE, {art});
      restore = gradeApproach(parts.terrain);
      restoreCanopy = clearLanding(THREE, parts.oak);
      parts.treehouse = exterior.object;
    } catch {
      restore?.();
      exterior?.dispose();
      exterior = null;
    }
  }
  group.add(...Object.values(parts));
  function removeTreehouse() {
    if (!exterior) return;
    restore?.();
    restoreCanopy?.();
    group.remove(exterior.object);
    exterior.dispose();
    exterior = null;
    delete parts.treehouse;
  }
  // What setSky last received, for the things that take the lake's colours (the puddle).
  const sky = {zenith: [.83, .83, .75], horizon: [.83, .83, .75]};
  // What setCottage last received, so a view of the yard from indoors can follow the casement.
  let cottage = {main: 0, second: 0, open: 0};
  return {group, parts, sky,
    get cottage() { return cottage; },
    // Display-space sky colours, 0–1, as the sky dome draws them this frame.
    setSky({zenith, horizon}: SkyColours) { sky.zenith = [...zenith]; sky.horizon = [...horizon]; ground.setSky({zenith, horizon}); },
    // How wet the path and the shore stones are, 0–1 each (ground.js).
    setWet(wet: {path?: number; stone?: number}) { ground.setWet(wet); },
    // The ring a rising fish leaves on the lake, {center: [x, y], radius, age, variation}, or null (ground.js).
    setRipple(r: Ripple | null) { ground.setRipple(r); },
    // Each cottage room's light and the casement's opening, 0–1 (cabin.js).
    setCottage(pose: {main?: number; second?: number; open?: number}) { const {main = 0, second = 0, open = 0} = pose ?? {}; cottage = {main, second, open}; cabin.setCottage(pose); },
    // Whether the cabin's building (walls, roof, chimney, panels, door, doorway and casement) is drawn; the shrubs at its foot, the
    // smoke and the path lights are not part of it.
    setCabinShown(shown: boolean) {
      const previous = cabin.building.visible;
      cabin.building.visible = !!shown;
      return previous;
    },
    setTreehouseShown(shown: boolean) {
      if (!exterior) return false;
      const previous = exterior.object.visible;
      exterior.object.visible = !!shown;
      return previous;
    },
    setOakDoor(open: number) { exterior?.setDoor(open); },
    removeTreehouse,
    // How far the cabin's front door stands open, 0 shut to 1 open (cabin.js).
    setDoor(open: number) { cabin.setDoor(open); },
    // How warm the open doorway shows with the hall's lamp, 0 dark (as without the interior) to 1 lit (cabin.js).
    setDoorway(level: number | undefined) { cabin.setDoorway(level); },
    // How brightly the path lights burn, 0–1 (lights.js).
    setPathLights(level: number) { lights.setLevel(level); },
    // The world day the garden stands at, whole days since the world began; true if it was redrawn (garden.js).
    setGarden(day: unknown) { return garden.setDay(day); },
    dispose() {
      removeTreehouse();
      disposeMeshes(THREE, group);
    }};
}
