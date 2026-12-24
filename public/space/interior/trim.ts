import type {InteriorPlan} from '../../../shared/interior-plan.ts';
import type {TrimOptions, StringerOptions} from './model.ts';
import {roomAt} from '../../../shared/interior.ts';
import {footprint} from '../../../shared/furniture.ts';
import {V} from '../geometry.ts';
import {DOOR_FRAME} from './door-frames.ts';

// Classic cottage floor-level wall trim (baseboards / skirting boards) around all rooms on both floors.
// Interior frame [a, d, z]: `a` across, `d` depth, `z` up from the ground floor.
// Each run has a vertical front face and a 45° chamfered top bevel, mitered seamlessly at inside ('in') and outside ('out')
// corners and closed with a single trapezoidal end-cap at exposed terminations ('cap': doorway casings, front door casing,
// stair foot/top, the landing railing's shoe board, stone fireplace breast sides, and corner showers).

export const TRIM = Object.freeze({
  height: .11,    // 11 cm total height above the storey floor
  depth: .015,    // 1.5 cm proud of the inner plaster wall face (clears 16 mm pantry-shelf backs and all solid carcasses)
  chamfer: .015,  // 1.5 cm 45° top bevel from (depth, height - chamfer) up to the wall face at (0, height)
});

// The skirting board where the flight meets the east wall: `over`, how far its top edge stands over the line through the treads' nosings.
export const SKIRT = Object.freeze({over: .075});
// The cut string along the flight's open (west) side: a board `proud` out from the plastered side, its top cut to the steps (`cap` under each
// tread's top, where the tread's end sits on it), its lower edge raked with the flight `below` under the line through the risers' feet; and
// each tread's end, `cap` thick, overhanging the string by `over`.
export const STRING = Object.freeze({proud: .02, below: .18, cap: .03, over: .015});

const EPS = 1e-9, NEAR = 1e-6, STEP = .4, SHOWER_GAP = .02;
const near = (a: number, b: number) => Math.abs(a - b) < NEAR;
const steps = (length: number) => Math.max(1, Math.ceil(length / STEP - EPS));

// Split/clip an initial wall span [lo, hi] against cutouts {lo, hi, leftEnd, rightEnd}, propagating corner/cap end types.
function subtractCuts(lo: number, hi: number, loEnd: string, hiEnd: string, cuts: {lo: number; hi: number; leftEnd: string; rightEnd: string}[]) {
  let segs = [{lo, hi, loEnd, hiEnd}];
  for (const cut of cuts) {
    if (cut.hi <= cut.lo + EPS) continue;
    const next = [];
    for (const seg of segs) {
      if (cut.hi <= seg.lo + EPS || cut.lo >= seg.hi - EPS) { next.push(seg); continue; }
      if (cut.lo > seg.lo + EPS) next.push({lo: seg.lo, hi: Math.min(cut.lo, seg.hi), loEnd: seg.loEnd, hiEnd: cut.leftEnd});
      if (cut.hi < seg.hi - EPS) next.push({lo: Math.max(cut.hi, seg.lo), hi: seg.hi, loEnd: cut.rightEnd, hiEnd: seg.hiEnd});
    }
    segs = next;
  }
  return segs.filter(s => s.hi - s.lo > NEAR);
}

// Pure layout solver (no three.js): returns every floor-level trim run across all rooms of the blueprint,
// each as {room, floor, axis, wallOff, outwardSign, lo, hi, loEnd, hiEnd}.
// `skipIds` (optional iterable/Set of furniture ids) omits cutouts for pieces that failed to build.
export function trimRuns(I: InteriorPlan, {skipIds = undefined}: {skipIds?: Iterable<string>} = {}) {
  const half = I.wall / 2, runs: {room: string; floor: number; axis: string; wallOff: number; outwardSign: number; lo: number; hi: number; loEnd: string; hiEnd: string}[] = [];
  const stair = I.stair ?? null, fp = I.fireplace ?? null;
  const stairRoom0 = stair ? roomAt(I, 0, [stair.a[0] - .05, (stair.d[0] + stair.d[1]) / 2]) : null;
  const wellRoom1 = stair ? roomAt(I, 1, [stair.a[0] - .05, (stair.d[0] + stair.d[1]) / 2]) : null;
  const hearthRoom0 = fp?.breast ? roomAt(I, 0, [fp.a + half + .05, fp.d]) : null;
  const upperBreastRoom1 = fp?.upper ? roomAt(I, 1, [fp.a + half + .05, fp.d]) : null;
  const skip = skipIds ? (skipIds instanceof Set ? skipIds : new Set(skipIds)) : null;
  const showers = (I.furniture || [])
    .filter(e => e && e.kind === 'shower' && !(skip && skip.has(e.id)))
    .map(e => ({room: e.room, f: footprint(e)}))
    .filter(s => s.f);

  const push = (room: string, floor: number, axis: string, wallOff: number, outwardSign: number, lo: number, hi: number, loEnd: string, hiEnd: string) => {
    if (hi - lo > NEAR) runs.push({room, floor, axis, wallOff, outwardSign, lo, hi, loEnd, hiEnd});
  };

  for (const r of I.rooms) {
    const roomShowers = showers.filter(s => s.room === r.id);
    const sides = [
      {axis: 'a', wallLine: r.a[0], wallOff: r.a[0] + half, outwardSign: 1, lo: r.d[0] + half, hi: r.d[1] - half},
      {axis: 'a', wallLine: r.a[1], wallOff: r.a[1] - half, outwardSign: -1, lo: r.d[0] + half, hi: r.d[1] - half},
      {axis: 'd', wallLine: r.d[0], wallOff: r.d[0] + half, outwardSign: 1, lo: r.a[0] + half, hi: r.a[1] - half},
      {axis: 'd', wallLine: r.d[1], wallOff: r.d[1] - half, outwardSign: -1, lo: r.a[0] + half, hi: r.a[1] - half},
    ];
    for (const {axis, wallLine, wallOff, outwardSign, lo, hi} of sides) {
      const cuts = [];
      // Internal doorway openings on this room wall (baseboards butt flush against the outer edge of each door casing).
      for (const o of I.openings) {
        if (o.floor === r.floor && o.rooms.includes(r.id) && o.line === axis && near(o.at, wallLine)) {
          cuts.push({lo: o.span[0] - DOOR_FRAME.casingWidth, hi: o.span[1] + DOOR_FRAME.casingWidth, leftEnd: 'cap', rightEnd: 'cap'});
        }
      }
      // Front doorway on floor 0, front wall (d = 0), stopping flush against the front door's interior casing.
      if (r.floor === 0 && axis === 'd' && near(wallLine, 0) && I.door) {
        const d0 = I.door.a - I.door.width / 2 - DOOR_FRAME.casingWidth, d1 = I.door.a + I.door.width / 2 + DOOR_FRAME.casingWidth;
        if (d1 > lo + EPS && d0 < hi - EPS) cuts.push({lo: d0, hi: d1, leftEnd: 'cap', rightEnd: 'cap'});
      }
      // Stair flight (floor 0) and stairwell void (floor 1) along the stair's east wall.
      if (stair && axis === 'a' && near(wallLine, stair.a[1])) {
        if (r.floor === 0 && stairRoom0 && r.id === stairRoom0.id) {
          // Foot meets first stair riser (cap); back end meets plastered stair enclosure back wall in an inside corner.
          cuts.push({lo: stair.d[0], hi: stair.d[1], leftEnd: 'cap', rightEnd: 'in'});
        } else if (r.floor === 1 && wellRoom1 && r.id === wellRoom1.id) {
          // Front meets the landing railing's shoe board, where it runs into the wall (cap); back meets stair flight top (cap).
          cuts.push({lo: stair.d[0], hi: stair.d[1], leftEnd: 'cap', rightEnd: 'cap'});
        }
      }
      // Chimney breasts on the gable wall (a = fp.a).
      if (fp && axis === 'a' && near(wallLine, fp.a)) {
        if (r.floor === 0 && fp.breast && hearthRoom0 && r.id === hearthRoom0.id) {
          // Stone fireplace breast: trim stops flush against both stone sides (no wood over stone).
          cuts.push({lo: fp.d - fp.breast.width / 2, hi: fp.d + fp.breast.width / 2, leftEnd: 'cap', rightEnd: 'cap'});
        } else if (r.floor === 1 && fp.upper && upperBreastRoom1 && r.id === upperBreastRoom1.id) {
          // Plastered upper chimney breast: wall trim inside-miters with the breast's side trim.
          cuts.push({lo: fp.d - fp.upper.width / 2, hi: fp.d + fp.upper.width / 2, leftEnd: 'in', rightEnd: 'in'});
        }
      }
      // Corner shower enclosures: clip walls touched by a shower footprint so trim never pokes into the porcelain tray.
      for (const {f} of roomShowers) {
        if (!f) continue;
        if (axis === 'a') {
          const edge = outwardSign > 0 ? f.a[0] : f.a[1];
          if (Math.abs(edge - wallOff) <= SHOWER_GAP) cuts.push({lo: f.d[0], hi: f.d[1], leftEnd: 'cap', rightEnd: 'cap'});
        } else {
          const edge = outwardSign > 0 ? f.d[0] : f.d[1];
          if (Math.abs(edge - wallOff) <= SHOWER_GAP) cuts.push({lo: f.a[0], hi: f.a[1], leftEnd: 'cap', rightEnd: 'cap'});
        }
      }
      for (const s of subtractCuts(lo, hi, 'in', 'in', cuts)) {
        push(r.id, r.floor, axis, wallOff, outwardSign, s.lo, s.hi, s.loEnd, s.hiEnd);
      }
    }
  }

  // Plastered stair enclosure in the ground-floor hall: west side wall and back wall under the top of the flight.
  if (stair && stairRoom0) {
    const [sa0, sa1] = stair.a, [sd0, sd1] = stair.d;
    // (from where the cut string's raked lower edge meets the floor: the string, standing prouder, covers it above that edge)
    push(stairRoom0.id, 0, 'a', sa0, -1, Math.min(sd1, stairString(I)?.kink ?? sd0), sd1, 'cap', 'out');
    push(stairRoom0.id, 0, 'd', sd1, 1, sa0, sa1 - half, 'out', 'in');
  }

  // Plastered upper chimney breast in bedroom 2: south side, front face, and north side.
  if (fp?.upper && upperBreastRoom1) {
    const u0 = fp.d - fp.upper.width / 2, u1 = fp.d + fp.upper.width / 2, front = fp.a + fp.upper.depth;
    push(upperBreastRoom1.id, 1, 'd', u0, -1, fp.a + half, front, 'in', 'out');
    push(upperBreastRoom1.id, 1, 'a', front, 1, u0, u1, 'out', 'out');
    push(upperBreastRoom1.id, 1, 'd', u1, 1, fp.a + half, front, 'in', 'out');
  }

  return runs;
}

const onWall = (axis: string, wallOff: number, outwardSign: number, out: number, x: number, z: number) =>
  axis === 'a' ? [wallOff + outwardSign * out, x, z] : [x, wallOff + outwardSign * out, z];

// Build floor-level trim sheets for the cabin shell, ready to merge into one mesh on `made.wood`.
export function buildTrim(THREE: typeof import('three'), {interior: I, face, into, roomOf, colour, tile, skipIds = undefined}: TrimOptions) {
  const {height: H, depth: D, chamfer: CH} = TRIM;
  const bodyH = H - CH, bevelLen = Math.hypot(D, CH), rise = I.floorRise;
  const parts = [];

  for (const run of trimRuns(I, {skipIds})) {
    const {room, floor, axis, wallOff, outwardSign, lo: wallLo, hi: wallHi, loEnd, hiEnd} = run;
    const frontLo = wallLo + (loEnd === 'in' ? D : loEnd === 'out' ? -D : 0);
    const frontHi = wallHi + (hiEnd === 'in' ? -D : hiEnd === 'out' ? D : 0);
    if (frontHi - frontLo <= NEAR) continue;

    const z0 = floor * rise;
    const outward = axis === 'a' ? [outwardSign, 0, 0] : [0, outwardSign, 0];
    const along = axis === 'a' ? [0, 1, 0] : [1, 0, 0];
    const bevelOut = V.norm([outward[0] * CH, outward[1] * CH, D]);
    const opt = {place: into(roomOf(room)), floorOf: () => floor, tile};

    // Vertical front face (grain running horizontally along the wall).
    const frontSpan = frontHi - frontLo;
    parts.push(face(
      (s, t) => onWall(axis, wallOff, outwardSign, D, frontLo + frontSpan * s, z0 + bodyH * t),
      frontSpan, bodyH, outward, colour,
      {...opt, cols: steps(frontSpan), rows: 1, uvOffset: [frontLo / tile, 0]},
    ));

    // 45° chamfered top bevel connecting the mitered front edge up to the wall line.
    const bevelSpan = Math.max(frontSpan, wallHi - wallLo);
    parts.push(face(
      (s, t) => {
        const x0 = frontLo + (wallLo - frontLo) * t, x1 = frontHi + (wallHi - frontHi) * t;
        return onWall(axis, wallOff, outwardSign, D * (1 - t), x0 + (x1 - x0) * s, z0 + bodyH + CH * t);
      },
      bevelSpan, bevelLen, bevelOut, colour,
      {...opt, cols: steps(bevelSpan), rows: 1, uvOffset: [frontLo / tile, bodyH / tile]},
    ));

    // Closed trapezoidal end-caps at exposed terminations.
    if (loEnd === 'cap') {
      parts.push(face(
        (s, t) => onWall(axis, wallOff, outwardSign, s * D, wallLo, z0 + t * (H - s * CH)),
        D, H, along.map(v => -v), colour, {...opt, cols: 1, rows: 1},
      ));
    }
    if (hiEnd === 'cap') {
      parts.push(face(
        (s, t) => onWall(axis, wallOff, outwardSign, s * D, wallHi, z0 + t * (H - s * CH)),
        D, H, along, colour, {...opt, cols: 1, rows: 1},
      ));
    }
  }

  return parts;
}

// The stair's skirting board, a pure layout (no three.js): a board on the east wall's face (a = wallOff, facing −a) along the flight, raked
// with it. Its lower edge runs from the flight's foot (d = d[0], z = 0) up the line through the risers' feet, to the landing floor at
// d[1]; its body is a tread's rise and `SKIRT.over` tall, so it covers the treads' ends all the way; its top edge rakes with it until it
// reaches the height of the landing's baseboard (at d = kink) and then runs level, into that baseboard. `bottom(d)` and `top(d)` give the
// edges' heights. Null for a blueprint without a stair.
export function stairSkirt(I: Pick<InteriorPlan,'floorRise' | 'wall'> & {stair: InteriorPlan['stair'] | null}, treads = 15) {
  if (!I.stair) return null;
  const [d0, d1] = I.stair.d, rise = I.floorRise, slope = rise / (d1 - d0), height = rise / treads + SKIRT.over, cap = rise + TRIM.height;
  return {
    wallOff: I.stair.a[1] - I.wall / 2, outwardSign: -1, d: [d0, d1], slope, height, cap, kink: Math.min(d1, d0 + (cap - height) / slope),
    bottom: (d: number) => slope * (d - d0), top: (d: number) => Math.min(slope * (d - d0) + height, cap),
  };
}

// The skirting board's sheets (as buildTrim's: a vertical front face, a 45° bevel along its top, closed ends), ready for the stair's mesh.
export function buildStairSkirt({interior: I, face, into, roomOf, colour, tile, treads = 15}: TrimOptions) {
  const S = stairSkirt(I, treads);
  if (!S) return [];
  const {depth: D, chamfer: CH} = TRIM, [d0, d1] = S.d, rise = I.floorRise, parts = [];
  const room = roomAt(I, 0, [I.stair.a[1] - .05, (d0 + d1) / 2])?.id, aFace = S.wallOff - D;
  const opt = {place: into(roomOf(room)), floorOf: (z: number) => z >= rise / 2 ? 1 : 0, tile};
  for (const [x0, x1, m] of [[d0, S.kink, S.slope], [S.kink, d1, 0]]) {
    if (x1 - x0 <= NEAR) continue;
    const at = (s: number) => x0 + (x1 - x0) * s, length = Math.hypot(x1 - x0, S.bottom(x1) - S.bottom(x0)), cols = steps(length);
    // the vertical front face, from the lower edge to the bevel's foot
    parts.push(face((s, t) => { const d = at(s), z0 = S.bottom(d); return [aFace, d, z0 + (S.top(d) - CH - z0) * t]; },
      length, S.height - CH, [-1, 0, 0], colour, {...opt, cols, rows: 1, uvOffset: [x0 / tile, 0]}));
    // the bevel up to the wall's face (its normal tilted down the rake where the edge rakes)
    parts.push(face((s, t) => { const d = at(s); return [aFace + D * t, d, S.top(d) - CH + CH * t]; },
      length, Math.hypot(D, CH), V.norm([-CH, -m * D, D]), colour, {...opt, cols, rows: 1, uvOffset: [x0 / tile, S.height / tile]}));
  }
  // the ends: the foot's, facing −d (the hall's baseboard butts into it), and the top's, facing +d (the landing's baseboard continues it)
  for (const [d, sign] of [[d0, -1], [d1, 1]]) {
    parts.push(face((s, t) => [S.wallOff - D * s, d, S.bottom(d) + t * (S.top(d) - S.bottom(d) - s * CH)], D, S.top(d) - S.bottom(d), [0, sign, 0], colour, {...opt, cols: 1, rows: 1}));
  }
  return parts;
}

// The cut string on the flight's open side, a pure layout (no three.js): a board on the plastered side's face (a = `a`, its face at `face`,
// facing −a) from the flight's foot to where its lower edge meets the ground ceiling at d = `end`. `top(d)` is its stepped top edge (each
// tread's top less STRING.cap, never above the ground ceiling), `bottom(d)` its lower edge (the line through the risers' feet less
// STRING.below, never below the floor; it leaves the floor at d = `kink`, where the hall's baseboard along that side starts, behind it).
// `treadsShown` counts the treads whose ends are below the ground ceiling (each gets an end, STRING.cap thick). Null without a stair.
export function stairString(I: Pick<InteriorPlan,'floorRise' | 'groundCeiling'> & {stair: InteriorPlan['stair'] | null}, treads = 15) {
  if (!I.stair) return null;
  const [d0, d1] = I.stair.d, rise = I.floorRise, lift = rise / treads, run = (d1 - d0) / treads, slope = rise / (d1 - d0), ceil = I.groundCeiling;
  const tread = (d: number) => Math.min(treads - 1, Math.max(0, Math.floor((d - d0) / run + 1e-9)));
  const treadsShown = Math.min(treads, Math.floor(ceil / lift + 1e-9));
  return {
    a: I.stair.a[0], face: I.stair.a[0] - STRING.proud, d0, lift, run, slope, treads,
    end: Math.min(d1, d0 + (ceil + STRING.below) / slope), kink: d0 + STRING.below / slope,
    treadsShown,
    top: (d: number) => { const k = tread(d); return k >= treadsShown ? ceil : Math.min(ceil, (k + 1) * lift - STRING.cap); },
    bottom: (d: number) => Math.max(0, slope * (d - d0) - STRING.below),
  };
}

// The cut string's sheets for the stair's mesh: its face, the edges of its steps and its raked underside in `colour`, and each tread's end in
// `treadColour`. `floorOf` weighs each vertex on the storey nearer it, as the plastered side behind it is.
export function buildStairString({interior: I, face, floorOf, colour, treadColour, tile, treads = 15}: StringerOptions) {
  const S = stairString(I, treads);
  if (!S) return [];
  const {proud: T, cap: C, over: O} = STRING, parts = [], opt = {floorOf, tile};
  // the face, column by column between the steps' risers (and the kink, where the lower edge leaves the floor)
  const breaks = [S.d0, S.kink, ...Array.from({length: treads}, (_, k) => S.d0 + k * S.run)].filter(d => d >= S.d0 && d < S.end - NEAR);
  const cuts = [...new Set(breaks.map(d => +d.toFixed(9)))].sort((x, y) => x - y).concat(S.end);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [x0, x1] = [cuts[i], cuts[i + 1]], top = S.top((x0 + x1) / 2), at = (s: number) => x0 + (x1 - x0) * s;
    if (top - Math.min(S.bottom(x0), S.bottom(x1)) <= NEAR) continue;
    parts.push(face((s, t) => { const d = at(s), b = Math.min(S.bottom(d), top); return [S.face, d, b + (top - b) * t]; },
      x1 - x0, top - S.bottom(x0), [-1, 0, 0], colour, {...opt, cols: 1, rows: 2, uvOffset: [x0 / tile, 0]}));
  }
  // the edges of its steps: the foot's end and each riser's, facing −d, between one tread's top and the next
  for (let k = 0; k < S.treadsShown + 1 && k < treads; k++) {
    const d = S.d0 + k * S.run, z0 = k ? Math.max(S.bottom(d), S.top(d - NEAR)) : 0, z1 = S.top(d + NEAR);
    if (d >= S.end || z1 - z0 <= NEAR) continue;
    parts.push(face((s, t) => [S.face + T * s, d, z0 + (z1 - z0) * t], T, z1 - z0, [0, -1, 0], colour, {...opt, cols: 1, rows: 1}));
  }
  // the raked underside, from where it leaves the floor to the ground ceiling
  if (S.end > S.kink + NEAR) {
    const run = Math.hypot(S.end - S.kink, S.bottom(S.end) - S.bottom(S.kink));
    parts.push(face((s, t) => { const d = S.kink + (S.end - S.kink) * s; return [S.face + T * t, d, S.bottom(d)]; }, run, T,
      V.norm([0, S.slope, -1]), colour, {...opt, cols: steps(run), rows: 1}));
  }
  // each tread's end over the string: its top (flush with the tread's), its outer side, its front and the underside of its overhang
  for (let k = 0; k < S.treadsShown; k++) {
    const d0 = S.d0 + k * S.run, d1 = d0 + S.run, z1 = (k + 1) * S.lift, z0 = z1 - C, a0 = S.face - O, a1 = S.a;
    parts.push(face((s, t) => [a0 + (a1 - a0) * s, d0 + S.run * t, z1], a1 - a0, S.run, [0, 0, 1], treadColour, {...opt, cols: 1, rows: 1}),
      face((s, t) => [a0, d0 + S.run * s, z0 + C * t], S.run, C, [-1, 0, 0], treadColour, {...opt, cols: 1, rows: 1, uvOffset: [d0 / tile, 0]}),
      face((s, t) => [a0 + (a1 - a0) * s, d0, z0 + C * t], a1 - a0, C, [0, -1, 0], treadColour, {...opt, cols: 1, rows: 1}),
      face((s, t) => [a0 + (S.face - a0) * s, d0 + S.run * (1 - t), z0], S.face - a0, S.run, [0, 0, -1], treadColour, {...opt, cols: 1, rows: 1}),
      face((s, t) => [a0 + (S.face - a0) * (1 - s), d1, z0 + C * t], S.face - a0, C, [0, 1, 0], treadColour, {...opt, cols: 1, rows: 1}));
  }
  return parts;
}
