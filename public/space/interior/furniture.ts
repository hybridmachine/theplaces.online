import type {Object3D, Material, BufferAttribute} from 'three';
import type {LightDials, LightWeights} from '../../../shared/interior-light.ts';
import type {FurnitureEntry, StandingEntry} from '../../../shared/interior-plan.ts';
import type {FurnitureOptions, Palette, Pigment, Placed, Materials, Meshes, Recipes, MeshRange, MiniaturePart} from './model.ts';
import {required} from '../../../shared/guards.ts';
import type {RoomBounds} from '../../../shared/room.ts';
import {BOOKSHELF_SHELVES, BOOKSHELF_SLOTS, COLOURS, FLAT, GROUND, MESHES, REAL_COLOURS, ROUND, SHADE_PALE, SHADE_WARM, SURFACES, UNGROUNDED, clamp01, finite, idSeed, sizeOf} from './furniture-materials.ts';
import {BOTTLE_PROFILE, BOTTLE_SCALE} from '../../../shared/lakeside-ship.ts';
import {CLEAR_GLASS} from './light.ts';
import {EXPLORER_UV} from './furniture-details.ts';
import {KINDS, withDependents} from '../../../shared/furniture.ts';
import {LAKESIDE_INTERIOR, TELESCOPE} from '../../../shared/lakeside-interior.ts';
import {MANTEL} from './fireplace.ts';
import {bathRecipes} from './recipes-bath.ts';
import {bedroomRecipes} from './recipes-bedroom.ts';
import {bottleRecipes} from './recipes-bottle.ts';
import {collectiblesRecipes} from './recipes-collectibles.ts';
import {createKit} from './furniture-kit.ts';
import {hash} from '../scene/noise.ts';
import {instrumentsRecipes} from './recipes-instruments.ts';
import {kitchenRecipes} from './recipes-kitchen.ts';
import {landingRail, newelProfile, stairRail} from './furniture-forms.ts';
import {lightSum} from '../../../shared/interior-light.ts';
import {livingRecipes} from './recipes-living.ts';
import {mapsRecipes} from './recipes-maps.ts';
import {mergeGeometries} from '../geometry.ts';
import {plantsRecipes} from './recipes-plants.ts';
import {upstairsRecipes} from './recipes-upstairs.ts';

export {BOTTLE_PROFILE, BOTTLE_SCALE};

// Bounds in the interior frame of a built piece or one of its material ranges.
function isMesh(child: Object3D | undefined): child is import('three').Mesh {
  return !!child && 'isMesh' in child && child.isMesh === true;
}
function meshGeometry(object: Object3D, name: string) {
  const child = object.getObjectByName(name);
  if (!isMesh(child)) throw new Error('Missing furniture mesh ' + name);
  return child.geometry;
}
function furnitureBounds(object: Object3D, id: string, material?: string) {
  const ranges: MeshRange[] | undefined = object.userData.pieces.get(id);
  if (!ranges) return null;
  const box = {a: [Infinity, -Infinity], d: [Infinity, -Infinity], z: [Infinity, -Infinity]};
  for (const {mesh, first, count} of ranges) {
    if (material && mesh !== material) continue;
    const p = meshGeometry(object, mesh).getAttribute('position');
    for (let i = first; i < first + count; i++) for (const [k, v] of [['a', p.getX(i)], ['d', -p.getZ(i)], ['z', p.getY(i)]] as const) {
      box[k][0] = Math.min(box[k][0], v); box[k][1] = Math.max(box[k][1], v);
    }
  }
  return Number.isFinite(box.a[0]) ? box : null;
}

// Plan bearings use the standing centres and west wall plane. Aim at the actual cloth, globe,
// cropped atlas canvas and printed dials (excluding the hook above them) or the telescope pivot.
/** Locate cabin landmarks in plan and world coordinates for the miniature ship view. */
export function shipLandmarks(inside: {scene: Object3D}) {
  const group = inside.scene.getObjectByName('furniture-sky-room'), landmarks: Record<string, {plan: number[]; target: number[]}> = {};
  if (!group) return landmarks;
  const mid = ([lo, hi]: readonly number[]) => (lo + hi) / 2;
  const materials = {telescope: 'metal', daybed: 'cloth', 'sky-floor-globe': 'porcelain',
    'sky-storm-painting': 'atlas', 'sky-west-instruments': 'atlas'};
  for (const [id, material] of Object.entries(materials)) {
    const box = furnitureBounds(group, id, 'furniture-' + material);
    if (!box) continue;
    const entry: FurnitureEntry = required(LAKESIDE_INTERIOR.furniture.find(e => e.id === id), id);
    const plan = entry.at ?? [required(entry.line, 'wall') + LAKESIDE_INTERIOR.wall / 2, mid(required(entry.along, 'wall span'))];
    const floor = required(LAKESIDE_INTERIOR.rooms.find(r => r.id === entry.room), entry.room).floor * LAKESIDE_INTERIOR.floorRise;
    const target = id === 'telescope' ? [...plan, floor + TELESCOPE.pivot] : [mid(box.a), mid(box.d), mid(box.z)];
    landmarks[id] = {plan, target};
  }
  return landmarks;
}

export {COLOURS, REAL_COLOURS, SURFACES, BOOKSHELF_SHELVES, BOOKSHELF_SLOTS, GROUND, SHADE_PALE, SHADE_WARM, newelProfile, stairRail, landingRail, EXPLORER_UV};

/** Furniture builders by blueprint kind, in the original assembly order. */
/** Furniture builders keyed by the kinds in the shared interior plan. */
export const RECIPES: Recipes = {
  ...livingRecipes,
  ...kitchenRecipes,
  ...bedroomRecipes,
  ...bathRecipes,
  ...upstairsRecipes,
  ...plantsRecipes,
  ...instrumentsRecipes,
  ...bottleRecipes,
  ...mapsRecipes,
  ...collectiblesRecipes,
};

// `treads` is the stair's tread count (buildInterior's), which the newel's balusters follow.
// `weightsAt(point, normal, roomId)` is the light field's weights at a point of the interior frame, in that room.
// `recipes` (RECIPES unless given) are the recipes by kind; `only` (a Set of room ids, or null) limits what is made, grounded and reported;
// `skipped` in the result names every piece passed over (empty when none).
/** Build room furnishings from the supplied plan using the caller’s shared materials. */
export function buildFurniture(THREE: typeof import('three'), {interior: I, art, interiorArt = null, light, flat = null, face, lit, tint, materials, treads, recipes = RECIPES, only = null, name = 'furniture', weightsAt = (_point, _normal, _roomId) => ({day: 0, lamp: 0, fire: 0, room: -1, spill: 0, spillRoom: -1})}: FurnitureOptions) {
  if (I.furniture === null) throw new TypeError('Furniture must be a list');
  const furniture = I.furniture ?? [];
  const kit = createKit(THREE, {face, lit}), plain = createKit(THREE, {face, lit: g => g}), byId = new Map<string, FurnitureEntry>(furniture.map(e => [e.id, e])), rooms = new Map<string, RoomBounds>(I.rooms.map(r => [r.id, r]));
  const entries = only ? furniture.filter(e => only.has(e?.room)) : furniture;
  const hasReal = !!interiorArt?.surfaces;
  const baseColours = hasReal ? REAL_COLOURS : COLOURS;
  const colours: Record<string, number[]> = light || flat ? baseColours : Object.fromEntries(Object.entries(baseColours).map(([k, c]) => [k, c.map(v => v / FLAT)]));
  const paletteFor = (seed: number): Palette => {
    const swatch = (name: Pigment) => (k = 0, spread = .08, times = 1) =>
      tint(colours[name].map(v => v * times), seed + k, hasReal ? spread * .65 : spread);
    return {seed, random: (k: number) => hash(k, 11, seed),
    // the shades' own: pale and neutral, not lit by the room's weights, so not taken back by the flat light's ratio
    shade: (k = 0, spread = .04) => tint([1, 1, 1], seed + k, spread),
    // custom linear RGB tint (for botanicals, terracotta, glazed ceramic pots), calibrated to unlit FLAT fallback like named colours
    colour: (rgb, k = 0, spread = .06) => tint(rgb.map(v => v * (light || flat ? 1 : 1 / FLAT)), seed + k, hasReal ? spread * .65 : spread),
    surface: (name, k = 0, spread = .08, times = 1) => {
      const s = SURFACES[name];
      if (!s) throw new Error(`unknown surface ${name}`);
      // Realistic white porcelain & bone china stay clean and crisp without the old dark-stone >1.0 brightness boost.
      const isPorc = hasReal && (name === 'enamel' || name === 'china');
      const mult = isPorc ? Math.min(1, times) : times;
      const noiseSpread = isPorc ? Math.min(spread, .018) : (hasReal ? spread * .65 : spread);
      return tint(colours[s.colour].map(v => v * mult), seed + k, noiseSpread);
    },
    oak: swatch('oak'), darkOak: swatch('darkOak'), walnut: swatch('walnut'), rugRed: swatch('rugRed'),
    ochre: swatch('ochre'), green: swatch('green'), blue: swatch('blue'), slate: swatch('slate'),
    linen: swatch('linen'), glass: swatch('glass'), iron: swatch('iron'), copper: swatch('copper'),
    brass: swatch('brass'), china: swatch('china'), enamel: swatch('enamel'),
    };
  };

  // Where an entry stands: the entry with `at`, `turn` and `lift` (and, set on a piece, its parent and its place among its kind
  // there), or null when it cannot be placed.
  const resolve = (entry: FurnitureEntry | undefined, depth = 0): Placed | null => {
    if (!entry) return null;
    const k = KINDS[entry?.kind], room = rooms.get(entry?.room);
    if (!k || !room || depth > 2) return null;
    const floor = room.floor * I.floorRise;
    if (k.standing === 'solid' || k.standing === 'walk-over') return Array.isArray(entry.at) ? {...entry, at: entry.at, turn: entry.turn || 0, lift: floor} : null;
    if (k.standing === 'wall-hung') {
      if (entry.line === undefined || !entry.along) return null;
      // on the wall's face on the room's side, facing the room
      const axis = entry.wall === 'a' ? 'a' : 'd', side = room[axis][0] >= entry.line - 1e-6 ? 1 : -1, onFace = entry.line + side * I.wall / 2, mid = (entry.along[0] + entry.along[1]) / 2;
      return axis === 'a' ? {...entry, at: [onFace, mid], turn: side * Math.PI / 2, lift: floor} : {...entry, at: [mid, onFace], turn: side > 0 ? Math.PI : 0, lift: floor};
    }
    const siblings = furniture.filter(x => x.on === entry.on && x.kind === entry.kind), place = {index: siblings.indexOf(entry), count: siblings.length};
    if (entry.on === 'mantel') {
      // (centred on the part of the shelf in front of the breast's face, `deep` from it to the shelf's front edge: the rest is in the stone)
      const fp = I.fireplace, face = fp.a + fp.breast.depth, deep = MANTEL.depth - MANTEL.into;
      return {...entry, ...place, at: [face + deep / 2, fp.d], turn: Math.PI / 2, lift: floor + fp.mantel, parent: {kind: 'mantel', deep}};
    }
    if (!entry.on) return null;
    const parent = resolve(byId.get(entry.on), depth + 1);
    if (!parent) return null;
    const pk = KINDS[parent.kind];
    return {...entry, ...place, at: parent.at, turn: parent.turn, lift: pk.standing === 'wall-hung' ? parent.lift : parent.lift + (pk.seat ?? pk.height), parent};
  };

  // Every piece's geometries by mesh, and the range of vertices each piece has in each.
  // (each piece made first; one that fails takes every piece set on it, directly or through a chain, with it, so nothing is drawn
  // standing on a piece that is not there and the walker's plan can leave them all out: withoutPieces)
  const lists: Meshes = {wood: [], cloth: [], rug: [], porcelain: [], metal: [], wicker: [], stone: [], glass: [], atlas: [], pictures: [], shades: []};
  const counts: Record<string, number> = {wood: 0, cloth: 0, rug: 0, porcelain: 0, metal: 0, wicker: 0, stone: 0, glass: 0, atlas: 0, pictures: 0, shades: 0};
  const ranges = new Map<string, MeshRange[]>(), scene = {interior: I, treads, plain}, shipParts: Record<string, MiniaturePart> = {};
  const why = new Map<string, string>(), makes: [{id: string}, Record<string, import('three').BufferGeometry[]>][] = [];
  for (const entry of entries) {
    const recipe = Object.hasOwn(recipes, entry?.kind) ? recipes[entry.kind] : null;
    if (!recipe) { why.set(entry?.id, `no recipe for ${entry?.kind}`); continue; }
    try {
      const where = resolve(entry);
      if (!where) throw new Error('it cannot be placed');
      const made: Record<string, import('three').BufferGeometry[]> = recipe(kit, where, paletteFor(idSeed(entry.id)), scene);
      for (const k of Object.keys(made)) if (!lists[k]) throw new Error(`no mesh for ${k}`);
      makes.push([entry, made]);
    } catch (error) { why.set(entry.id, error instanceof Error ? error.message : String(error)); }
  }
  const skipped = [...withDependents(entries, [...why.keys()])];
  for (const id of skipped) if (!why.has(id)) why.set(id, `set on ${required(byId.get(id), id).on}, which was passed over`);
  for (const [entry, made] of makes) {
    if (why.has(entry.id)) { for (const list of Object.values(made)) for (const g of list) g.dispose(); continue; }
    const own = [];
    for (const [k, list] of Object.entries(made)) {
      let count=0;
      for(const g of list) {
        const part=g.userData.celestial, size=g.getAttribute('position').count;
        if(part) shipParts[part.name]={mesh:MESHES[k],first:counts[k]+count,count:size,knot:part.knot};
        count+=size;
      }
      own.push({mesh: MESHES[k], first: counts[k], count}); lists[k].push(...list); counts[k] += count;
    }
    ranges.set(entry.id, own);
  }
  if (skipped.length) console.warn(`The cabin's furniture passed over ${skipped.length} piece(s) it could not draw: ${skipped.map(id => `${id} (${why.get(id)})`).join(', ')}.`);
  const shadeRooms = new Set<string>();
  for (const [id, own] of ranges) if (own.some(r => r.mesh === MESHES.shades)) shadeRooms.add(required(byId.get(id), id).room);
  if (shadeRooms.size > 1) {
    for (const list of Object.values(lists)) for (const g of list) g.dispose();
    throw new Error(`shades in two rooms: ${[...shadeRooms].join(', ')}`);
  }

  const object = new THREE.Group(); object.name = name; object.userData.pieces = ranges;
  // Shared realistic materials from buildInterior (`materials.*`), with legacy stone fallback if a caller passes only {surface, leafed}.
  const stoneMap = art?.surfaces?.stone ? {map: art.surfaces.stone} : {};
  const atlasMap = interiorArt?.surfaces?.['explorer-atlas']
    ? {map: interiorArt.surfaces['explorer-atlas']}
    : {};
  let ownStone: Material | null = null, ownGlass: Material | null = null, ownAtlas: Material | null = null;
  const getStone = () => {
    if (materials.hearthstone) return materials.hearthstone;
    if (!ownStone) ownStone = light ? light.material(stoneMap)
      : new THREE.MeshLambertMaterial({...stoneMap, vertexColors: true, ...(flat ? {color: new THREE.Color().setRGB(1 / FLAT, 1 / FLAT, 1 / FLAT, THREE.LinearSRGBColorSpace)} : {})});
    return ownStone;
  };
  const getGlass = () => {
    if (materials.clearGlass) return materials.clearGlass;
    if (!ownGlass) ownGlass = light
      ? light.material(hasReal ? CLEAR_GLASS.real : CLEAR_GLASS.legacy)
      : new THREE.MeshLambertMaterial({...CLEAR_GLASS.lambert});
    return ownGlass;
  };
  const getAtlas = () => {
    if (materials.explorerAtlas) return materials.explorerAtlas;
    if (!ownAtlas) ownAtlas = light
      ? light.material({...atlasMap, ...(hasReal ? {sheen: .04, gloss: 10} : {})})
      : new THREE.MeshLambertMaterial({...atlasMap, vertexColors: true, ...(flat ? {color: new THREE.Color().setRGB(1 / FLAT, 1 / FLAT, 1 / FLAT, THREE.LinearSRGBColorSpace)} : {})});
    return ownAtlas;
  };
  // The shades' own: one colour for the mesh, set by setLight; double-sided, as an open cone is seen inside and out.
  const shadeMaterial = lists.shades.length ? new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide, fog: false}) : null;
  const material: Record<string, Material | null> = {
    wood: materials.wood ?? materials.surface,
    cloth: materials.cloth ?? materials.leafed,
    rug: materials.rug ?? materials.cloth ?? materials.leafed,
    porcelain: materials.porcelain ?? getStone(),
    metal: materials.metal ?? materials.wood ?? materials.surface,
    wicker: materials.wicker ?? materials.wood ?? materials.surface,
    stone: lists.stone.length ? getStone() : null,
    glass: lists.glass.length ? getGlass() : null,
    atlas: lists.atlas.length ? getAtlas() : null,
    pictures: materials.wallArt ?? materials.surface,
    shades: shadeMaterial ?? materials.surface,
  };
  for (const [k, list] of Object.entries(lists)) {
    if (!list.length) continue;
    const g = mergeGeometries(THREE, list); for (const x of list) x.dispose();
    const m = new THREE.Mesh(g, required(material[k], k)); m.name = MESHES[k]; object.add(m);
    // Ray hits retain the vertex indices of each piece in the merged mesh.
    m.userData.walkOverRanges = entries.filter(e => KINDS[e.kind]?.standing === 'walk-over')
      .flatMap(e => ranges.get(e.id) ?? []).filter(range => range.mesh === m.name);
  }
  if(shipParts.knot) object.userData.celestial=miniature(object,shipParts);
  const pieceBox = (id: string) => furnitureBounds(object, id);
  // ── the grounding: one patch a solid piece, merged into one mesh ──
  // A walk-over piece (a rug) the piece's middle stands on: the patch lies just over its top, not under it.
  const standing = entries.filter((e): e is StandingEntry => !!e.at);
  const rugs = standing.filter(e => KINDS[e.kind]?.standing === 'walk-over' && ranges.has(e.id));
  const under = (e: StandingEntry) => {
    const rug = rugs.find(r => { if (r.room !== e.room) return false; const [w, h] = sizeOf(r), c = Math.cos(r.turn || 0), s = Math.sin(r.turn || 0), x = e.at[0] - r.at[0], y = e.at[1] - r.at[1];
      return Math.abs(x * c + y * s) <= w / 2 && Math.abs(-x * s + y * c) <= h / 2; });
    return rug ? pieceBox(rug.id)?.z[1] ?? null : null;
  };
  const position: number[] = [], colour: number[] = [], index: number[] = [], grounded = new Map<string, {first: number; count: number}>();
  const patchOf = (e: StandingEntry) => {
    const room = required(rooms.get(e.room), e.room), first = position.length / 3, wall = I.wall / 2, z = (under(e) ?? room.floor * I.floorRise) + GROUND.lift;
    // (a vertex past a wall's face is brought to it, so the dark stops at the wall and shows nowhere past it, doorways included)
    const put = (a: number, d: number, alpha: number) => {
      position.push(Math.min(Math.max(a, room.a[0] + wall), room.a[1] - wall), z, -Math.min(Math.max(d, room.d[0] + wall), room.d[1] - wall)); colour.push(0, 0, 0, alpha);
    };
    // A triangle, wound to face up (three's y).
    const tri = (i: number, j: number, k: number) => {
      const at = (n: number) => [position[3 * (first + n)], position[3 * (first + n) + 2]], [A, B, C] = [i, j, k].map(at);
      if ((B[1] - A[1]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[1] - A[1]) >= 0) index.push(first + i, first + j, first + k);
      else index.push(first + i, first + k, first + j);
    };
    if (ROUND.includes(e.kind)) {
      // a fan of rings: dark to the middle ring, nothing at the rim
      const rings = [[0, GROUND.dark], [GROUND.disc * .45, GROUND.dark], [GROUND.disc, 0]], n = 14;
      put(e.at[0], e.at[1], GROUND.dark);
      for (const [r, alpha] of rings.slice(1)) for (let k = 0; k < n; k++) put(e.at[0] + r * Math.cos(2 * Math.PI * k / n), e.at[1] + r * Math.sin(2 * Math.PI * k / n), alpha);
      const at = (ring: number, k: number) => 1 + ring * n + k % n;
      for (let k = 0; k < n; k++) tri(0, at(0, k), at(0, k + 1));
      for (let k = 0; k < n; k++) { tri(at(0, k), at(1, k), at(1, k + 1)); tri(at(0, k), at(1, k + 1), at(0, k + 1)); }
    } else {
      // a 3 × 3 cut about the turned footprint, the middle cell the footprint drawn in
      const [w, h] = sizeOf(e), cs = Math.cos(e.turn || 0), sn = Math.sin(e.turn || 0), R = GROUND.reach, k = GROUND.inner;
      const cuts = (half: number) => [-(half + R), -Math.max(half - k, 0), Math.max(half - k, 0), half + R], us = cuts(w / 2), vs = cuts(h / 2);
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        const inner = i > 0 && i < 3 && j > 0 && j < 3;
        put(e.at[0] + us[i] * cs - vs[j] * sn, e.at[1] + us[i] * sn + vs[j] * cs, inner ? GROUND.dark : 0);
      }
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const v = 4 * j + i; tri(v, v + 1, v + 5); tri(v, v + 5, v + 4); }
    }
    grounded.set(e.id, {first, count: position.length / 3 - first});
  };
  for (const e of standing) if (KINDS[e.kind]?.standing === 'solid' && ranges.has(e.id) && !UNGROUNDED.includes(e.kind)) patchOf(e);
  let ground = null;
  if (grounded.size) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 4)); g.setIndex(index);
    // Not lit: black with an alpha, blended over the floor (lifted just off it, and pulled toward the eye by its polygon offset) in the rooms'
    // own scene, never into the depth buffer, so it hides nothing drawn after it; nothing of it is in the overlay.
    ground = new THREE.Mesh(g, new THREE.MeshBasicMaterial({vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1}));
    ground.name = 'grounding'; object.add(ground);
  }
  object.userData.grounding = grounded;

  // ── the shades' colour ──
  // The room's light at each shade but for its own lamp, as an unlit glass takes it (fittings.js): weighed at the shade's middle over four
  // sideways facings, and the frame's sum of them by lightSum. A neighbour's lamp is not in it: the shade follows its own room's lamp alone.
  const sideways = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]], mean = (ws: LightWeights[], k: keyof LightWeights) => ws.reduce((t, w) => t + w[k], 0) / ws.length;
  const atShades = (() => {
    const mesh = object.getObjectByName(MESHES.shades), ws = [];
    for (const [id, own] of ranges) for (const r of own) {
      if (r.mesh !== MESHES.shades) continue;
      if (!(mesh instanceof THREE.Mesh)) throw new Error('Missing shade mesh');
      const p = mesh.geometry.getAttribute('position'), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = r.first; i < r.first + r.count; i++) [p.getX(i), -p.getZ(i), p.getY(i)].forEach((v, c) => { lo[c] = Math.min(lo[c], v); hi[c] = Math.max(hi[c], v); });
      const middle = lo.map((v, c) => (v + hi[c]) / 2);
      for (const n of sideways) ws.push(weightsAt(middle, n, required(byId.get(id), id).room));
    }
    return ws.length ? {day: mean(ws, 'day'), fire: mean(ws, 'fire'), lamp: 0, room: -1, spill: 0, spillRoom: -1} : null;
  })();
  // The dials as lightSum reads them, every value finite: refilled each frame, nothing allocated.
  const shadeAt = shadeRooms.size === 1 ? I.rooms.findIndex(r => r.id === [...shadeRooms][0]) : -1;
  const safe = {day: [0, 0, 0], fill: [0, 0, 0], fire: 0, lamps: new Float64Array(I.rooms.length)};
  function setLight(dials?: Partial<LightDials>) {
    if (!shadeMaterial || !atShades) return;
    for (let c = 0; c < 3; c++) { safe.day[c] = finite(dials?.day?.[c]); safe.fill[c] = finite(dials?.fill?.[c]); }
    safe.fire = finite(dials?.fire); for (let i = 0; i < safe.lamps.length; i++) safe.lamps[i] = finite(dials?.lamps?.[i]);
    const level = clamp01(safe.lamps[shadeAt] ?? 0), [r, g, b] = [0, 1, 2].map(c => SHADE_PALE[c] * lightSum(safe, atShades, c) * (1 - level) + SHADE_WARM[c] * level);
    shadeMaterial.color.setRGB(r, g, b, THREE.LinearSRGBColorSpace);
  }
  setLight();
  const vertices = object.children.reduce((t, m) => isMesh(m) ? t + m.geometry.getAttribute('position').count : t, 0);
  return {object, counts: {vertices, meshes: object.children.length}, pieceBox, skipped,
    // The frame's dials: the lit surfaces follow them through the shell's materials; the shades' colour is set here, from their room's
    // lamp and the light at the shades without it.
    setLight,
    // The lit surfaces given up (buildInterior's fallBack): wood and cloth take the shell's flat surface and its double-sided one, the
    // stone a Lambert of its own whose colour takes its lit tints back to the unlit ones. The shades and the grounding are not lit surfaces and carry on.
    fallBack(flat: Materials) {
      if (!light) return;
      if (ownStone) { ownStone.dispose(); ownStone = new THREE.MeshLambertMaterial({...stoneMap, vertexColors: true, color: new THREE.Color().setRGB(1 / FLAT, 1 / FLAT, 1 / FLAT, THREE.LinearSRGBColorSpace)}); }
      if (ownGlass) { ownGlass.dispose(); ownGlass = new THREE.MeshLambertMaterial({...CLEAR_GLASS.lambert}); }
      if (ownAtlas) { ownAtlas.dispose(); ownAtlas = new THREE.MeshLambertMaterial({...atlasMap, vertexColors: true, color: new THREE.Color().setRGB(1 / FLAT, 1 / FLAT, 1 / FLAT, THREE.LinearSRGBColorSpace)}); }
      const map = {
        [MESHES.wood]: flat.wood ?? flat.surface,
        [MESHES.cloth]: flat.cloth ?? flat.leafed,
        [MESHES.rug]: flat.rug ?? flat.cloth ?? flat.leafed,
        [MESHES.porcelain]: flat.porcelain ?? flat.hearthstone ?? ownStone,
        [MESHES.metal]: flat.metal ?? flat.wood ?? flat.surface,
        [MESHES.wicker]: flat.wicker ?? flat.wood ?? flat.surface,
        [MESHES.stone]: flat.hearthstone ?? ownStone,
        [MESHES.glass]: flat.clearGlass ?? ownGlass,
        [MESHES.pictures]: flat.wallArt ?? flat.surface,
        [MESHES.atlas]: flat.explorerAtlas ?? ownAtlas,
      };
      for (const m of object.children) if (m instanceof THREE.Mesh && map[m.name]) m.material = map[m.name];
    },
    dispose() { object.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); ownStone?.dispose(); ownGlass?.dispose(); ownAtlas?.dispose(); shadeMaterial?.dispose(); ground?.material.dispose(); }};
}

// Update just the tiny marked ranges of the original buffers. Keep immutable
// rest values so paused motion and closing the hood are exactly reversible.
function miniature(group: Object3D,ranges: Record<string, MiniaturePart>) {
  function writer({mesh,first,count}: MeshRange,attribute: string) {
    const target=meshGeometry(group, mesh).attributes[attribute];
    if (!('addUpdateRange' in target)) throw new Error('Cannot edit interleaved miniature attribute');
    const rest=target.array.slice(first*3,(first+count)*3);
    return (change: (target: BufferAttribute, i: number, rest: ArrayLike<number>, offset: number) => void)=>{
      for(let i=0;i<count;i++) change(target,first+i,rest,i*3);
      target.clearUpdateRanges();
      target.addUpdateRange(first*3,count*3);
      target.needsUpdate=true;
    };
  }
  const paint=writer(ranges.stern,'color'), move=writer(ranges.thread,'position');
  const {knot}=ranges.knot;
  let lamp=1, seconds=0;
  return {
    knot,ranges,get lamp(){return lamp;},
    setLamp(value: number) {
      value=Number.isFinite(value)?Math.max(0,Math.min(1,value)):0;
      if(lamp===value) return;
      lamp=value;
      paint((a,i,r,j)=>{
        const shade=1-lamp;
        a.setXYZ(i,r[j]*lamp+.055*shade,r[j+1]*lamp+.10*shade,r[j+2]*lamp+.14*shade);
      });
    },
    thread(time: number) {
      if(!Number.isFinite(time)||time===seconds) return;
      seconds=time;
      move((a,i,r,j)=>{
        const lift=Math.max(0,knot[2]-r[j+1]-.002)/.017;
        a.setY(i,r[j+1]+.003*lift*Math.sin(2.2*time));
        a.setZ(i,r[j+2]+.004*lift*Math.sin(1.6*time));
      });
    }
  };
}
