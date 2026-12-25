import {required} from './guards.ts';
import {KINDS} from './furniture.ts';
import {LAKESIDE_INTERIOR as I} from './lakeside-interior.ts';

const deep = <T>(v: T): T => {
  if (v && typeof v === 'object') {
    Object.values(v).forEach(deep);
    Object.freeze(v);
  }
  return v;
};

// Spun horizontal bottle profile [radius, x] at unit 0.30 m base scale; multiplied by BOTTLE_SCALE (2 -> 0.60 m / 60 cm glass length).
export const BOTTLE_SCALE = 2;
// Both scales start with a steady stern light. Only the visitor's explicit
// choice to lower the shade changes that, including on a return to the room.
export const sternLamp = (saved: {version?: number; lamp?: boolean} | null | undefined) => saved?.version !== 1 || saved.lamp !== false;
export const BOTTLE_PROFILE = Object.freeze([
  Object.freeze([.000, -.144]),
  Object.freeze([.036, -.148]),
  Object.freeze([.049, -.150]),
  Object.freeze([.055, -.145]),
  Object.freeze([.056, -.135]),
  Object.freeze([.056, -.045]),
  Object.freeze([.056,  .046]),
  Object.freeze([.053,  .058]),
  Object.freeze([.044,  .072]),
  Object.freeze([.031,  .085]),
  Object.freeze([.0205, .096]),
  Object.freeze([.0185, .112]),
  Object.freeze([.0185, .135]),
  Object.freeze([.0225, .139]),
  Object.freeze([.0225, .146]),
  Object.freeze([.0195, .150]),
  Object.freeze([.0155, .149]),
]);

/** Interpolation for the miniature sea only. Use the whole revolved profile for glass, including the folded ends. */
export function bottleRadiusAt(x: number) {
  for (let i = 3; i < BOTTLE_PROFILE.length - 1; i++) {
    const [r0, x0] = BOTTLE_PROFILE[i], [r1, x1] = BOTTLE_PROFILE[i + 1];
    if (x >= x0 && x <= x1 && x1 > x0) return r0 + (r1 - r0) * ((x - x0) / (x1 - x0));
  }
  return x < -.145 ? .050 : .0185;
}

// Miniature recipe units, before the bottle scale. Each station is [x, half beam, sheer].
export const SHIP_STATIONS = deep([
  [-.112, .0105, .079], [-.098, .0138, .078], [-.082, .0158, .075], [-.064, .0168, .0735],
  [-.044, .0170, .073], [-.024, .0162, .0735], [-.006, .0142, .075], [.008, .0105, .0765],
  [.018, .0048, .0778], [.024, .0008, .0786],
]);

// Courses gathered to h=2.91 m, main topsail reefed clear of the lookout. From fore to mizzen, with [height, half span, drop] per yard.
export const SHIP_MASTS = deep([
  {x0: -.012, xTop: -.016, z0: .073, zTop: .130, r0: .0023, r1: .0010, topZ: .097,
    yards: [[.088, .021, .0075], [.105, .017, .013], [.120, .0125, .010]]},
  {x0: -.050, xTop: -.055, z0: .073, zTop: .136, r0: .0025, r1: .0011, topZ: .100,
    yards: [[.089, .023, .0085], [.112, .019, .0043], [.124, .0135, .0105]]},
  {x0: -.086, xTop: -.091, z0: .075, zTop: .126, r0: .0020, r1: .0009, topZ: .096,
    yards: [[.097, .016, .0125], [.113, .0115, .0095]]},
]);
export const mastX = (m: {x0: number; xTop: number; z0: number; zTop: number}, z: number) => m.x0 + (m.xTop - m.x0) * ((z - m.z0) / (m.zTop - m.z0));

// Both scales use the same windward curve and foot spread in recipe units.
export function squareSail(cx: number, yz: number, hw: number, drop: number, u: number, v: number, sb: number, cb: number): [number, number, number] {
  const w = u * hw * (1 + .10 * v);
  const b = .0072 * Math.sin(Math.PI * v) * (1 - .45 * u * u);
  return [cx + w * sb + b * cb + .0012, w * cb - b * sb, yz - drop * v];
}

export const SHIP_RECIPE = deep({
  axis: .088, water: .057, cork: .118, corkRadius: .0138, deckInset: .0022, deckFraction: .88, brace: .62,
  bowsprit: [[.012, 0, .075], [.038, 0, .0815], [.062, 0, .0875]],
  transom: [[-.1155, -.0985], [-.015, .015], [.062, .0795]],
});

// Ship metres [s,p,h] from the stern at midship deck height, positive towards bow, port and up.
export const SHIP_SCALE = 150;
const stern = SHIP_STATIONS[0][0], datum = SHIP_STATIONS[4][2] - SHIP_RECIPE.deckInset;
const unit = BOTTLE_SCALE * SHIP_SCALE;
export const recipeToShip = ([x, y, z]: readonly number[]) => [(x - stern) * unit, y * unit, (z - datum) * unit];
export const SHIP_DIMS = Object.freeze({
  water: (SHIP_RECIPE.water - datum) * unit,
  axis: (SHIP_RECIPE.axis - datum) * unit,
  barrelRadius: Math.max(...BOTTLE_PROFILE.map(([r]) => r)) * unit,
  bow: (required(SHIP_STATIONS.at(-1), 'bow station')[0] - stern) * unit,
  cork: (SHIP_RECIPE.cork - stern) * unit,
  jibboom: recipeToShip(required(SHIP_RECIPE.bowsprit.at(-1), 'bowsprit tip'))[0],
});

// Follow the furniture chain so moving or turning the stand moves both cameras together.
const piece = (id: string) => required(I.furniture.find(e => e.id === id), id);
const stand = piece(required(piece('sky-ship-bottle').on, 'ship bottle support'));
const anchor = required(stand.at, 'ship stand position');
const c = Math.cos(stand.turn ?? 0), t = Math.sin(stand.turn ?? 0);
const top = required(I.rooms.find(r => r.id === stand.room), stand.room).floor * I.floorRise + KINDS[stand.kind].height;

export function shipEyeToCabin([s, p, h]: readonly number[]) {
  const x = stern * BOTTLE_SCALE + s / SHIP_SCALE, y = p / SHIP_SCALE;
  return [anchor[0] + x * c - y * t, anchor[1] + x * t + y * c, top + datum * BOTTLE_SCALE + h / SHIP_SCALE];
}

export function cabinEyeToShip([a, d, z]: readonly number[]) {
  const x = a - anchor[0], y = d - anchor[1];
  return [(x * c + y * t - stern * BOTTLE_SCALE) * SHIP_SCALE, (y * c - x * t) * SHIP_SCALE, (z - top - datum * BOTTLE_SCALE) * SHIP_SCALE];
}

/** Walker yaw is clockwise from +p, bearings anticlockwise from +s. All angles in radians. */
export function shipYawToCabin(yaw: number) {
  const angle = (yaw - (stand.turn ?? 0)) % (2 * Math.PI);
  return angle < 0 ? angle + 2 * Math.PI : angle;
}

export function shipBearing([s, p]: readonly number[], [a, d]: readonly number[]) {
  const [along, port] = cabinEyeToShip([a, d, top]);
  return Math.atan2(port - p, along - s);
}
