import type {OakKit, OakTools, OakRoom} from './oak-kit.ts';
import {sheet} from './geometry.ts';

// Shared architectural vocabulary with the Great Fork curved stair (great-fork.js),
// adapted for straight flights B–H and the Entrance Hall (01) steps.
export const PALETTE = Object.freeze({
  walnut: [.34, .16, .078],
  oak: [.82, .43, .20],
  gold: [1.38, .75, .29],
  tread: [1.04, .76, .5],
});

// Turned walnut newel profiles ([height, radius]). Open tube ends avoid
// coplanar caps; flat-capped newels leave 3 mm below acornFinial.
export const NEWEL_PROFILE = Object.freeze([
  [.002, .068], [.22, .068], [.27, .052], [.78, .052], [.85, .072],
  [1.08, .072], [1.11, .038], [1.15, .056], [1.19, .060], [1.23, .016], [1.24, 0],
]);
export const NEWEL_FLAT_PROFILE = Object.freeze([
  [.002, .068], [.22, .068], [.27, .052], [.78, .052], [.85, .072],
  [1.08, .072], [1.11, .048], [1.12, .034],
]);
export const HEAD_NEWEL_PROFILE = Object.freeze([
  [.002, .072], [.22, .072], [.27, .056], [.78, .056], [.85, .078],
  [1.08, .078], [1.11, .040], [1.15, .058], [1.19, .062], [1.23, .016], [1.24, 0],
]);
export const HEAD_NEWEL_FLAT_PROFILE = Object.freeze([
  [.002, .072], [.22, .072], [.27, .056], [.78, .056], [.85, .078],
  [1.08, .078], [1.11, .050], [1.12, .034],
]);
export const GUARD_NEWEL_PROFILE = Object.freeze([
  [.002, .056], [.16, .056], [.22, .043], [.77, .043], [.84, .060],
  [1.06, .060], [1.095, .034], [1.125, .048], [1.155, .014], [1.165, 0],
]);

// Turned oak balusters ([height above pitch or floor, radius]).
export const BALUSTER_PROFILE = Object.freeze([
  [.18, .028], [.28, .028], [.34, .019], [.47, .030], [.56, .020],
  [.84, .016], [.91, .026], [.97, .026],
]);
export const GUARD_BALUSTER_PROFILE = Object.freeze([
  [.08, .024], [.17, .028], [.31, .017], [.42, .030], [.55, .019],
  [.86, .016], [.95, .024], [.995, .024],
]);

// Climbing handrail stack (centered at +/-0.715, outer edge 0.749 < 0.75 apron,
// inner edge 0.681 > 0.66 headroom ray).
export const CLIMB_RAILS = Object.freeze([
  [.94, .022, PALETTE.walnut],
  [1.00, .033, PALETTE.oak],
  [1.031, .012, PALETTE.gold],
] as const);

// Upper stairwell perimeter guard stack (centered at +/-0.79 on upper floor,
// inner edge 0.752 > 0.749 climbing rail, within 0.85 m return guard rays).
export const GUARD_RAILS = Object.freeze([
  [.08, .026, PALETTE.walnut],
  [.45, .022, PALETTE.walnut],
  [.89, .020, PALETTE.oak],
  [1.00, .038, PALETTE.walnut],
  [1.036, .014, PALETTE.gold],
] as const);

export const NEWEL_CAP_Z = 1.12;
export const CLIMB_SIDE = .715;
export const GUARD_SIDE = .79;
export const HEAD_NEWEL_SIDE = .755;

function lathe(rod: OakKit['rod'], x: number, y: number, z: number, profile: readonly (readonly number[])[], colour: readonly number[], sides = 8) {
  rod(profile.map(([h, r]) => [x, y, z + h, r]), colour, undefined, sides);
}

function collars(rod: OakKit['rod'], x: number, y: number, z: number, radius: number, heights = [.22, .85, 1.07]) {
  for (const h of heights) {
    rod([[x, y, z + h - .014, radius], [x, y, z + h + .014, radius]], PALETTE.gold, undefined, 10);
  }
}

// Straight interior flights B–H. The stair carriage sits cleanly inside the
// existing +/-0.75 m stairwell opening (no floor notch), while the upper floor
// stairwell guard stands solidly on the upper deck at +/-0.79 m. Both rails
// terminate into the shared head newel at +/-0.755 m.
export function straightStair(kit: OakKit & Pick<OakTools, 'face'>, f: import('../../shared/oak-rooms.ts').OakFlight, {bare = false, acornFinial = undefined}: {bare?: boolean; acornFinial?: typeof import('./oak-lamps.ts').acornFinial} = {}) {
  const {THREE, lit, rod, face} = kit;
  const {x, y, ns, width, length, rises, rise, base, id} = f;
  const {walnut, oak, gold, tread} = PALETTE;
  const steps = rises - 1;
  const run = length / steps;
  const spanRise = rises * rise;
  const top = base + spanRise;
  const treadHalf = width / 2 + .04; // 0.74 m (clears +/-0.66 rays and +/-0.75 apron)
  const stringOuter = width / 2 + .042; // 0.742 m (8 mm inside +/-0.75 apron)
  const stringInner = width / 2 + .036; // 0.736 m (6 mm inside outer face)

  const p = (along: number, side: number) => ns
    ? [x + side, y - length / 2 + along]
    : [x - length / 2 + along, y + side];
  const at = (along: number, side: number, z: number) => [...p(along, side), z];
  const pitch = (along: number) => base + (along / length) * spanRise;
  const backward = ns ? [0, -1, 0] : [-1, 0, 0];
  const sideNormal = (sign: number) => ns ? [sign, 0, 0] : [0, sign, 0];

  const nosing = .012;
  // 1. Treads, dark inlays, risers, flush oak nosings, and gold under-beads.
  for (let i = 0; i < steps; i++) {
    const a0 = i * run;
    const z = base + (i + 1) * rise;
    const plank = (u: number, v: number) => at(a0 + nosing + v * (run - nosing), treadHalf * (2 * u - 1), z);
    lit(sheet(THREE, plank, {ns: 3, nt: 3, uvOffset: [0, i * .29]}), tread, 'oak-floor');
    // Lifted 0.5 mm above the tread so the inlay never z-fights and stays pickable.
    lit(sheet(THREE, (u, v) => at(a0 + (.09 + .055 * v) * run, treadHalf * (2 * u - 1), z + .0005)),
      walnut, 'oak-floor');
    const start = at(a0, -treadHalf, z - nosing);
    const end = at(a0, treadHalf, z - nosing);
    const across = [end[0] - start[0], end[1] - start[1], 0];
    face(start, across, [0, 0, -(rise - nosing)], backward, walnut);
    // Tangent round nosing (top == z, front == a0) exposes the front quarter-round with zero overhang.
    rod([[...p(a0 + nosing, -treadHalf), z - nosing, nosing], [...p(a0 + nosing, treadHalf), z - nosing, nosing]], oak, 'oak-floor');
    rod([[...p(a0 + .004, -treadHalf), z - .032, .007], [...p(a0 + .004, treadHalf), z - .032, .007]], gold);
  }

  // 2. Open-underside continuous sloped walnut soffit (starts where pitch - 0.19 clears base).
  const soffitStart = (.192 / spanRise) * length;
  lit(sheet(THREE, (u, t) => {
    const a = soffitStart + t * (length - soffitStart);
    return at(a, treadHalf * (2 * u - 1), pitch(a) - .19);
  }, {ns: 3, nt: steps, outward: [0, 0, -1]}), walnut);

  // 3. Paired sloped oak stringers, mouldings, climbing balusters, and climbing handrails.
  const beadStart = (.10 / spanRise) * length;
  const useAcorn = !bare && id !== 'H' && typeof acornFinial === 'function';
  for (const sign of [-1, 1]) {
    const outSide = sign * stringOuter;
    const inSide = sign * stringInner;
    const climbSide = sign * CLIMB_SIDE;

    // Outer and inner stringer cheeks (clamped above floor z = base + 0.002).
    const stringerPoint = (side: number) => (u: number, t: number) => {
      const a = t * length;
      const lo = Math.max(base + .002, pitch(a) - .19);
      const hi = pitch(a) + .20;
      return at(a, side, lo + (hi - lo) * u);
    };
    lit(sheet(THREE, stringerPoint(outSide), {nt: steps, outward: sideNormal(sign)}), oak);
    lit(sheet(THREE, stringerPoint(inSide), {nt: steps, outward: sideNormal(-sign)}), oak);

    // Stringer mouldings (all outer edges <= 0.748, strictly inside +/-0.75 apron).
    rod([
      [...p(soffitStart, sign * .728), pitch(soffitStart) - .16, .020],
      [...p(length, sign * .728), top - .16, .020],
    ], walnut, undefined, 8);
    rod([
      [...p(beadStart, sign * .736), pitch(beadStart) - .08, .011],
      [...p(length, sign * .736), top - .08, .011],
    ], gold, undefined, 8);
    rod([
      [...p(0, sign * .726), base + .18, .022],
      [...p(length, sign * .726), top + .18, .022],
    ], walnut, undefined, 8);

    // Climbing handrail stack from foot newel to head newel (no mid-height pole).
    for (const [h, r, colour] of CLIMB_RAILS) {
      rod([
        [...p(-.04, climbSide), pitch(-.04) + h, r],
        [...p(length + .04, climbSide), pitch(length + .04) + h, r],
      ], colour, undefined, 10);
    }

    // One turned oak baluster centered on each of the 17 treads.
    for (let i = 0; i < steps; i++) {
      const a = (i + .5) * run;
      const [bx, by] = p(a, climbSide);
      lathe(rod, bx, by, pitch(a), BALUSTER_PROFILE, oak, 6);
    }

    // Foot newel on lower floor at along = -0.05.
    const [fx, fy] = p(-.05, climbSide);
    lathe(rod, fx, fy, base, useAcorn ? NEWEL_FLAT_PROFILE : NEWEL_PROFILE, walnut, 10);
    collars(rod, fx, fy, base, .075);
    if (useAcorn) acornFinial(kit, [fx, fy, base + NEWEL_CAP_Z]);

    // Shared head newel on upper floor at along = length + 0.05, side = +/-0.755.
    const [hx, hy] = p(length + .05, sign * HEAD_NEWEL_SIDE);
    lathe(rod, hx, hy, top, useAcorn ? HEAD_NEWEL_FLAT_PROFILE : HEAD_NEWEL_PROFILE, walnut, 10);
    collars(rod, hx, hy, top, .081);
    if (useAcorn) acornFinial(kit, [hx, hy, top + NEWEL_CAP_Z]);

    // 4. Upper stairwell side guard standing solidly on the upper deck at +/-0.79.
    const guardSide = sign * GUARD_SIDE;
    const [cx, cy] = p(-.06, guardSide);
    lathe(rod, cx, cy, top, GUARD_NEWEL_PROFILE, walnut, 10);
    collars(rod, cx, cy, top, .063, [.85]);

    const midAlong = length / 2;
    const [mx, my] = p(midAlong, guardSide);
    lathe(rod, mx, my, top, GUARD_NEWEL_PROFILE, walnut, 10);
    collars(rod, mx, my, top, .063, [.85]);

    // Side guard rails tucked inside corner and head newels (zero corner cap overlap).
    for (const [h, r, colour] of GUARD_RAILS) {
      rod([
        [...p(-.02, guardSide), top + h, r],
        [...p(length + .02, guardSide), top + h, r],
      ], colour, undefined, 8);
    }

    // Side guard balusters aligned to tread pitch, skipping the midpoint newel.
    for (let i = 0; i < steps; i++) {
      const a = (i + .5) * run;
      if (Math.abs(a - midAlong) < .11) continue;
      const [bx, by] = p(a, guardSide);
      lathe(rod, bx, by, top, GUARD_BALUSTER_PROFILE, oak, 6);
    }
  }

  // 5. Upper stairwell foot-return guard across along = -0.06 (head stays open).
  for (const [h, r, colour] of GUARD_RAILS) {
    rod([
      [...p(-.06, -(GUARD_SIDE - .04)), top + h, r],
      [...p(-.06, GUARD_SIDE - .04), top + h, r],
    ], colour, undefined, 8);
  }
  const footCount = 6;
  for (let i = 1; i < footCount; i++) {
    const s = -GUARD_SIDE + (2 * GUARD_SIDE * i) / footCount;
    const [bx, by] = p(-.06, s);
    lathe(rod, bx, by, top, GUARD_BALUSTER_PROFILE, oak, 6);
  }
}

// Entrance Hall (01) three wide wall-to-wall steps and moulded wall handrails.
export function entranceSteps(kit: Pick<OakTools, 'face' | 'rod'>, room: OakRoom, entrance: typeof import('../../shared/oak-rooms.ts').entrance, {FORK, timber, floor}: {FORK: number; timber: readonly number[]; floor(w: number, e: number, s: number, n: number, z: number, colour?: readonly number[]): void}) {
  const {face, rod} = kit;
  const {walnut, oak, gold, tread} = PALETTE;
  const [w, e, s, n] = room.bounds;
  const {start, run, count, floor: z, rise} = entrance;

  floor(w, e, s, start, z);
  for (let i = 1; i <= count; i++) {
    const y = start + (i - 1) * run;
    const h = z + i * rise;
    if (i < count) floor(w, e, y, y + run, h, tread);
    face([w, y, h - rise], [e - w, 0, 0], [0, 0, rise], [0, -1, 0], walnut);
    // Flush round oak nosing and gold under-bead inset 1 cm from side wall linings.
    rod([[w + .01, y, h - .014, .014], [e - .01, y, h - .014, .014]], oak, 'oak-floor');
    rod([[w + .01, y, h - .036, .008], [e - .01, y, h - .036, .008]], gold);
  }

  // The last tread and level approach share the hall's shader board seams.
  const landing = start + (count - 1) * run;
  face([w, landing, FORK], [e - w, 0, 0], [0, n - landing, 0], [0, 0, 1], timber, 'oak-floor');

  // Moulded walnut wall handrails with gold top beading and three wall brackets per side.
  const end = start + count * run;
  const railZ = (y: number) => y <= start ? z + .93 : y >= end ? FORK + .93 : z + .93 + (FORK - z) * ((y - start) / (end - start));
  for (const [sign, wallX] of [[-1, w], [1, e]]) {
    const rx = wallX - sign * .12;
    const spine = (dh: number, r: number) => [
      [rx, s + .02, z + .93 + dh, r],
      [rx, start, z + .93 + dh, r],
      [rx, end, FORK + .93 + dh, r],
      [rx, end + .095, FORK + .90 + dh, r * .94],
      [rx, end + .13, FORK + .82 + dh, r * .86],
      [rx, end + .13, FORK + .77 + dh, Math.min(.008, r * .25)],
    ];
    rod(spine(0, .044), walnut, undefined, 10);
    rod(spine(-.032, .018), oak, undefined, 8);
    rod(spine(.038, .014), gold, undefined, 8);

    // Three turned rosettes and curved bracket arms clear of the 4 mm wall lining.
    for (const by of [s + .32, start, end - .08]) {
      const hz = railZ(by);
      const wx = wallX - sign * .006;
      rod([
        [wx, by, hz - .078, .042],
        [wx - sign * .018, by, hz - .078, .036],
        [wx - sign * .026, by, hz - .078, .016],
      ], walnut, undefined, 8);
      rod([
        [wx - sign * .020, by, hz - .078, .011],
        [rx, by, hz - .066, .011],
        [rx, by, hz - .036, .012],
      ], gold, undefined, 6);
    }
  }

  face([w, s, room.top], [e - w, 0, 0], [0, n - s, 0], [0, 0, -1], timber);
}
