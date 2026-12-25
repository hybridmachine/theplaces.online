import {hasKey} from './guards.ts';
import {freezeCopy as deep} from './freeze.ts';

// Authored Heritage Lakeside Cottage wall finishes for every room of LAKESIDE_INTERIOR.
// Painted rooms share the plaster shell mesh (`walls`) via calibrated linear vertex tints;
// wallpapered rooms route onto dedicated matte wallpaper shell meshes (`walls-<pattern>`) when
// `lakeside-interior-v1` is loaded, and fall back gracefully onto `walls` using their coordinated
// `ground` / `legacy` colors whenever realistic textures are unavailable.

export const WALLPAPER_SLOTS = Object.freeze([
  'wallpaper-stripe',
  'wallpaper-botanical',
  'wallpaper-sprig',
  'wallpaper-trellis',
] as const);

export const WALLPAPER_MESHES = Object.freeze({
  'wallpaper-stripe': 'walls-stripe',
  'wallpaper-botanical': 'walls-botanical',
  'wallpaper-sprig': 'walls-sprig',
  'wallpaper-trellis': 'walls-trellis',
});

// Convert a realistic lit plaster tint (calibrated for plaster.webp, ~0.84 linear mean)
// into a gentle legacy fallback tint for hills.webp (~0.33 linear mean + LIT_PLASTER_BASE).
const legacyFrom = ([r, g, b]: readonly number[]) => [+(r * .68).toFixed(3), +(g * .63).toFixed(3), +(b * .57).toFixed(3)];

const paint = (name: string, tint: readonly number[], {depth = .025} = {}) => ({
  kind: 'paint' as const,
  name,
  tint,
  ground: tint,
  legacy: legacyFrom(tint),
  depth,
});

const wallpaper = (name: string, slot: keyof typeof WALLPAPER_MESHES, tint: readonly number[], ground: readonly number[], {depth = .015} = {}) => ({
  kind: 'wallpaper' as const,
  name,
  slot,
  mesh: WALLPAPER_MESHES[slot],
  tint,
  ground,
  legacy: legacyFrom(ground),
  depth,
});

export const DEFAULT_WALL_FINISH = deep(paint('Warm Cream Plaster', [.90, .88, .82]));

export const WALL_FINISHES = deep({
  // ── Ground floor (10 rooms) ──
  living:        paint('Warm Buttered Parchment', [.89, .80, .66]),
  hall:          wallpaper('Heritage Linen Ticking Stripe', 'wallpaper-stripe', [1.00, .99, .96], [.84, .80, .72]),
  dining:        wallpaper('Arts & Crafts Willow Botanical', 'wallpaper-botanical', [1.00, 1.00, .98], [.67, .74, .65]),
  kitchen:       paint('Soft Chamomile Cream', [.90, .83, .64]),
  study:         paint('Heritage Library Sage', [.55, .64, .54]),
  passage:       paint('Warm Stone Putty', [.78, .73, .64]),
  master:        wallpaper('Meadow Wildflower Sprig', 'wallpaper-sprig', [1.00, .96, .94], [.86, .79, .73]),
  'bath-ground': paint('Dusty Lakeside Blue-Grey', [.56, .65, .72]),
  laundry:       paint('Soft Sage Mist', [.68, .75, .69]),
  pantry:        paint('Pale Terracotta Clay', [.82, .70, .59]),

  // ── Upper floor (8 rooms) ──
  landing:       wallpaper('Heritage Linen Ticking Stripe', 'wallpaper-stripe', [1.00, .99, .96], [.84, .80, .72]),
  nook:          paint('Warm Honey Ochre', [.82, .68, .48]),
  'bedroom-2':   wallpaper('Cottage Block-Print Diamond Trellis', 'wallpaper-trellis', [1.00, 1.00, 1.00], [.76, .80, .83]),
  'bedroom-3':   wallpaper('Meadow Wildflower Sprig (Sunlit)', 'wallpaper-sprig', [.99, .98, .90], [.88, .83, .71]),
  'sky-room':    paint('Dusty Twilight Sky Blue', [.58, .67, .77]),
  'bath-upper':  wallpaper('Heritage Ticking Stripe (Coastal Blue)', 'wallpaper-stripe', [.86, .93, .98], [.70, .77, .82]),
  'box-room':    paint('Warm Attic Dove', [.72, .69, .64]),
  linen:         paint('Soft Lavender Linen', [.77, .75, .79]),
});

export function wallFinishOf(roomId: string | null | undefined) {
  return (typeof roomId === 'string' && hasKey(WALL_FINISHES, roomId)) ? WALL_FINISHES[roomId] : DEFAULT_WALL_FINISH;
}
