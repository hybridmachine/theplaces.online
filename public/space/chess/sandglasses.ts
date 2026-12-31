// The pair of sandglasses of a timed game, one for each side. How much sand is left above is how much of that side's time is, by volume, and only
// the side whose clock is running has any falling. They stand beyond the far edge of the box, and go round to another when the view is turned.
import type {BufferGeometry, Material} from 'three';
import type {Side} from '../../../shared/chess/board.ts';
import {BOX_COLOURS} from '../../../shared/lakeside-chess.ts';
import {GLASS, SIDES, farEdge, farness, type Eye} from './camera.ts';
import {Carver, type Paint} from './finish.ts';
import {toTheEnd} from './steps.ts';

type Three = typeof import('three');
export type Profile = [radius: number, height: number][];
/** What is left to each side of what it had at first, in ms, and whose clock is running. */
export interface Time {readonly left: readonly [number, number]; readonly whole: number; readonly running: Side | null}
export interface GlassFrame {
  eye: Eye; now: number; reduced: boolean;
  /** The motion clock, which is held while the view is paused. */
  seconds: number;
  /** From 0 to 1 as the box is opened. */
  risen: number;
}

const TAU = Math.PI * 2, HIGH = GLASS.top - GLASS.foot, CAP = .09, BULB = HIGH / 2 - CAP, ROUND = 16, SAND_ROUND = 14;
// A bulb from its neck to its cap: how far along, and how wide.
const SHAPE = [[0, .04], [.08, .058], [.18, .125], [.32, .215], [.48, .28], [.66, .312], [.8, .3], [.92, .256], [1, .205]] as const;
const FULL = .88, WALL = 6, HEAP = .13, HOLLOW = .08, INSIDE = .95, SPREADS = 2.2;
const wide = (along: number) => {
  for (let i = 1; i < SHAPE.length; i++) { const [a, r] = SHAPE[i - 1], [b, s] = SHAPE[i]; if (along <= b) return r + (s - r) * Math.max(0, along - a) / (b - a); }
  return SHAPE[SHAPE.length - 1][1];
};
const volume = (profile: Profile) => profile.reduce((sum, [r, y], i) => { if (!i) return 0; const [s, x] = profile[i - 1]; return sum + (y - x) * (r * r + r * s + s * s); }, 0);

/** The sand in one bulb as an outline to be turned: up along the glass and in over the top. `level` is how high that is, in the shares of a bulb. */
const outline = (bulb: 'upper' | 'lower', level: number): Profile => {
  const upper = bulb === 'upper', heap = upper ? -Math.min(HOLLOW, level * BULB * .4) : Math.min(level * BULB, HEAP), top = upper ? level : Math.max(0, level - HEAP / BULB), profile: Profile = [];
  // It runs down to a hollow in the middle above, and is heaped up there below, where the first of it doesn't reach the glass.
  for (let i = 0; i <= WALL; i++) { const at = top * i / WALL; profile.push([Math.min(wide(upper ? at : 1 - at) * INSIDE, upper ? 1 : heap * SPREADS), at * BULB]); }
  const [edge, high] = profile[WALL]; profile.push([edge, high], [edge * .45, high + heap * .6], [0, high + heap]); return profile;
};
const WHOLE = volume(outline('upper', FULL));
/** The outline of so large a share of all the sand, from 0 to 1. Heights are from the neck in the upper bulb, and from the floor in the lower. */
export function sandIn(bulb: 'upper' | 'lower', share: number): Profile {
  const want = Math.min(1, Math.max(0, share)) * WHOLE; let low = 0, high = 1;
  if (want > 0) for (let i = 0; i < 22; i++) { const middle = (low + high) / 2; if (volume(outline(bulb, middle)) < want) low = middle; else high = middle; }
  return outline(bulb, low);
}

const BRASS: Paint = {colour: BOX_COLOURS.brass, metal: .75, rough: .32}, SAND: Paint = {colour: 0xe08a1e, rough: 1}, PANE: Paint = {colour: 0xeaf7f2, rough: .3}, GLINT: Paint = {colour: 0xffffff, rough: .2};
// Light's is of honey-coloured wood and brass, and dark's of indigo and copper, as their pieces are.
const FRAMES: readonly {wood: Paint; trim: Paint}[] = [{wood: {colour: 0xd99a4e, grain: .8, rough: .46}, trim: {colour: 0xe8b04a, metal: .85, rough: .27}}, {wood: {colour: 0x3b4384, grain: .85, rough: .42}, trim: {colour: 0xdb8558, metal: .85, rough: .28}}];

function* frameOf(THREE: Three, side: Side): Generator<void, BufferGeometry> {
  const carver = new Carver(THREE), {wood, trim} = FRAMES[side], turned = (profile: readonly (readonly [number, number])[], paint: Paint, round = ROUND) => { carver.add(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), round), paint); }, r = GLASS.wide;
  turned([[r - .02, 0], [r, .03], [r - .01, .06], [r - .06, CAP], [0, CAP]], wood); turned([[0, HIGH - CAP], [r - .06, HIGH - CAP], [r - .01, HIGH - .06], [r, HIGH - .03], [r - .03, HIGH], [0, HIGH + .01]], wood);
  // One post stands behind the glass, and the others to either side of the sand.
  for (const a of [Math.PI, Math.PI / 3, -Math.PI / 3]) carver.add(new THREE.CylinderGeometry(.02, .02, HIGH - CAP * 2, 5, 1, true).translate(Math.sin(a) * (r - .05), HIGH / 2, Math.cos(a) * (r - .05)), trim);
  turned([[.046, HIGH / 2 - .03], [.072, HIGH / 2], [.046, HIGH / 2 + .03]], trim, 10); yield;
  // Of the glass only the far wall is drawn, from within, so that the sand can be seen in it and nothing has to be see-through.
  const far = [...[...SHAPE].reverse().map(([along, wide]) => [wide, HIGH / 2 - along * BULB] as const), ...SHAPE.slice(1).map(([along, wide]) => [wide, HIGH / 2 + along * BULB] as const)]; turned(far.reverse(), PANE);
  // And where it catches the light, on the shoulder of each bulb.
  for (const way of [-1, 1]) carver.add(new THREE.LatheGeometry([.5, .66, .8].map(along => new THREE.Vector2(wide(along) + .006, HIGH / 2 + way * along * BULB)).sort((a, b) => a.y - b.y), 1, -.62, .2), GLINT);
  // A shelf on the side of the box.
  carver.add(new THREE.BoxGeometry(.5, .05, GLASS.out + .26).translate(0, -.025, GLASS.out / 2 - .13), BRASS); carver.add(new THREE.BoxGeometry(.07, .22, .16).translate(0, -.15, GLASS.out - .08), BRASS); yield;
  return yield* carver.steps();
}

const ROWS = WALL + 4;
/** The sand of one glass, whose shape is changed as it runs. It has the same corners whatever the time. */
function sandOf(THREE: Three): BufferGeometry {
  const blank = () => new THREE.LatheGeometry(Array.from({length: ROWS}, (_, i) => new THREE.Vector2(.1, i)), SAND_ROUND);
  return new Carver(THREE).add(blank(), SAND, {shade: i => i % ROWS > WALL ? 1.12 : .92}).add(blank(), SAND, {shade: i => i % ROWS > WALL ? 1.12 : .92}).build();
}
function pour(sand: BufferGeometry, share: number) {
  const position = sand.getAttribute('position'), normal = sand.getAttribute('normal'); let at = 0;
  for (const [bulb, foot, held] of [['upper', HIGH / 2, share], ['lower', CAP, 1 - share]] as const) {
    const profile = sandIn(bulb, held), facing = profile.map((_, i) => {
      // The top has an edge of its own, so the two meet in a crease.
      const first = i <= WALL ? 0 : WALL + 1, last = i <= WALL ? WALL : ROWS - 1, [r, y] = profile[Math.max(first, i - 1)], [s, x] = profile[Math.min(last, i + 1)], along = Math.hypot(s - r, x - y);
      return along ? [(x - y) / along, (r - s) / along] : [0, 1];
    });
    for (let i = 0; i <= SAND_ROUND; i++) { const sin = Math.sin(i / SAND_ROUND * TAU), cos = Math.cos(i / SAND_ROUND * TAU); for (const [j, [r, y]] of profile.entries()) { const [out, up] = facing[j]; position.setXYZ(at, r * sin, foot + y, r * cos); normal.setXYZ(at++, out * sin, up, out * cos); } }
  }
  position.needsUpdate = normal.needsUpdate = true;
}
// The falling sand is a thread with grains in it. It goes down by one of them and begins again. Both of its ends are out of sight, in the neck and in the wood.
const GRAIN = .07, GRAINS = 9, FALLS = .55;
const thread = (THREE: Three) => new Carver(THREE).add(new THREE.LatheGeometry(Array.from({length: GRAINS * 2 + 1}, (_, i) => new THREE.Vector2(i % 2 ? .03 : .016, i * GRAIN / 2)), 5), SAND).build();

// In ms, and how nearly level with the eye an edge may come before whatever is there must be gone at once.
const GROW = 240, SHRINK = 160, LEAST = .3;
const ease = (t: number) => t * t * (3 - 2 * t);

export const createSandglasses = (THREE: Three, options: {material: Material}) => toTheEnd(sandglassesInSteps(THREE, options));
/** `material` is what the box wears. It stays its owner's. */
export function* sandglassesInSteps(THREE: Three, {material}: {material: Material}) {
  const made: BufferGeometry[] = []; let whole = false;
  try { for (const side of [0, 1] as const) { made.push(yield* frameOf(THREE, side), sandOf(THREE)); yield; } made.push(thread(THREE)); whole = true; } finally { if (!whole) for (const geometry of made) geometry.dispose(); }
  const group = Object.assign(new THREE.Group(), {name: 'sandglasses', visible: false});
  // The sand moves within the glass, whose bounds serve for both. A tap goes through them.
  const mesh = (geometry: BufferGeometry, name: string) => { const found = Object.assign(new THREE.Mesh(geometry, material), {name, receiveShadow: true, raycast() {}}); geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, HIGH / 2, 0), HIGH); return found; };
  const stands = ([0, 1] as const).map(side => { const stand = Object.assign(new THREE.Group(), {name: `${side ? 'dark' : 'light'}-glass`}); stand.position.x = side ? GLASS.aside : -GLASS.aside; stand.add(mesh(made[side * 2], 'frame'), mesh(made[side * 2 + 1], 'sand')); group.add(stand); return stand; });
  const trickle = mesh(made[4], 'trickle'), poured = [-1, -1]; group.add(trickle);
  let edge: number | null = null, size = 0, before = 0, last: Time | null = null;
  return {
    group,
    /** Points up the middle of each of the two, or none while they aren't there. */
    get at(): (readonly [number, number, number])[][] {
      if (!group.visible || !group.parent || size < 1) return [];
      const {position: {x, y, z}, rotation: {y: turn}} = group; return stands.map(({position: {x: aside}}) => [.25, .5, .75].map(k => [x + aside * Math.cos(turn), y + HIGH * k, z - aside * Math.sin(turn)] as const));
    },
    get triangles() { return made.reduce((sum, geometry) => sum + (geometry.index?.count ?? 0) / 3, 0); },
    /** Shows them as they are at this moment, or sees them off when there is no `time`. */
    frame(time: Time | null, {eye: {position: [x, , z], target: [a, , b]}, now, seconds, reduced, risen}: GlassFrame) {
      const heading = Math.atan2(x - a, z - b), want = farEdge(heading, edge), passed = Math.min(50, Math.max(0, now - before)); before = now; last = time ?? last;
      if (edge === null || reduced) { edge = want; size = time ? 1 : 0; } else if (want !== edge && (!size || farness(edge, heading) < LEAST)) { edge = want; size = 0; }
      size = time && want === edge ? Math.min(1, size + passed / GROW) : Math.max(0, size - passed / SHRINK);
      const {out: [ox, oz], far} = SIDES[edge], shown = ease(size) * ease(Math.min(1, Math.max(0, risen))); group.visible = shown > .01; if (!group.visible || !last) { group.visible = false; return; }
      group.position.set(ox * (far + GLASS.out), GLASS.foot, oz * (far + GLASS.out)); group.rotation.y = Math.atan2(-ox, -oz);
      for (const side of [0, 1] as const) {
        stands[side].scale.setScalar(shown);
        // As often as its surface moves by a hair.
        const share = Math.min(1, last.left[side] / last.whole), step = Math.ceil(share * 3000); if (step !== poured[side]) { poured[side] = step; pour(made[side * 2 + 1], step / 3000); }
      }
      const {running} = last; trickle.visible = shown === 1 && time !== null && running !== null && last.left[running] > 0;
      if (trickle.visible && running !== null) trickle.position.set(stands[running].position.x, HIGH / 2 - GRAIN * (GRAINS - .5) + (1 - seconds / FALLS * 4 % 1) * GRAIN, 0);
    },
    dispose() { group.removeFromParent(); for (const geometry of made) geometry.dispose(); }
  };
}
export type Sandglasses = ReturnType<typeof createSandglasses>;
