import type {InteriorPlan} from '../../../shared/interior-plan.ts';
import type {TrimOptions} from './model.ts';
import {ceilingHeight, roomAt} from '../../../shared/interior.ts';
import {V} from '../geometry.ts';

// Classic cottage dark-stained timber door frames and cased openings across all 18 doorways of the cabin:
// - Standard room doorways (width <= 1.2 m): full wood jamb liner, centered door-stop strip, and 45°-mitered beveled
//   architrave casing on both room faces with a 5 mm carpentry reveal setback.
// - Wide room passages (width > 1.2 m): full wood jamb liner and 45°-mitered beveled architrave casing on both room
//   faces with no door-stop strip (classic cased opening).
// - Front entrance door (hall, d = 0): interior wood jamb liner clearing the swinging door leaf throughout its arc
//   and stopping shy of pane-door, exterior-side door-stop strip behind the closed leaf, and 45°-mitered beveled
//   casing on the hall face.
// Interior frame [a, d, z]: `a` across, `d` depth, `z` up from the ground floor.

export const DOOR_FRAME = Object.freeze({
  casingWidth: .08,       // 8.0 cm outward from rough opening edge along the wall (clears closest furniture at 10 cm)
  casingDepth: .02,       // 2.0 cm proud of plaster wall (5 mm proud of 1.5 cm baseboard)
  casingChamfer: .005,    // 5 mm 45° outer front bevel (0..1.5 cm flat side mates flush with 1.5 cm baseboard)
  jambThick: .018,        // 1.8 cm (3/4") jamb liner thickness inside internal rough openings
  jambReveal: .005,       // 5 mm classic setback from jamb inner edge to casing inner return
  frontJambThick: .003,   // 3 mm front-door side jamb liner thickness clearing the swinging door leaf
  frontHeadThick: 0,      // front-door head jamb sits flush at doorHead (plaster head reveal omitted on front door)
  frontReveal: .003,      // 3 mm front-door side reveal so hall casing aligns at [s0, s1] × [0, doorHead] (exact 45° miters)
  frontPaneGap: .001,     // 1 mm gap keeping front jamb liner clear of pane-door at d = -half
  frontLeafClear: .002,   // 2 mm operating gap between front door leaf and jambs/stop across the full swing
  stopWidth: .036,        // 3.6 cm door-stop strip width across the jamb
  stopDepth: .012,        // 1.2 cm door-stop projection into the opening
  maxStandardWidth: 1.2,  // openings <= 1.2 m get a door-stop strip; wider passages stay clean cased openings
});

const EPS = 1e-9, NEAR = 1e-6, STEP = .4, CEIL_PAD = 1e-4;
const steps = (length: number) => Math.max(1, Math.ceil(Math.abs(length) / STEP - EPS));
const pt = (line: string, across: number, along: number, z: number) => line === 'a' ? [across, along, z] : [along, across, z];
const onWall = (line: string, wallOff: number, outwardSign: number, out: number, along: number, z: number) => pt(line, wallOff + outwardSign * out, along, z);

// Pure descriptor solver (no three.js): returns every framed opening across the cabin blueprint.
export function doorFrameSpecs(I: InteriorPlan) {
  const half = I.wall / 2, rise = I.floorRise, head = I.doorHead, specs = [];
  const inset = half + .03;

  for (const o of I.openings || []) {
    const z0 = o.floor * rise, z1 = z0 + head, width = o.span[1] - o.span[0], mid = (o.span[0] + o.span[1]) / 2;
    const isStandard = width <= DOOR_FRAME.maxStandardWidth + NEAR;
    const sides = [-1, 1].map(sign => {
      const r = roomAt(I, o.floor, pt(o.line, o.at + sign * inset, mid, 0));
      return r ? {room: r.id, wallOff: o.at + sign * half, outwardSign: sign} : null;
    }).filter(side => side !== null);
    specs.push({
      id: o.id,
      kind: isStandard ? 'standard' : 'cased',
      floor: o.floor,
      line: o.line,
      at: o.at,
      span: [o.span[0], o.span[1]],
      head,
      z0,
      z1,
      jambSpan: [o.at - half, o.at + half],
      jambThick: DOOR_FRAME.jambThick,
      headThick: DOOR_FRAME.jambThick,
      reveal: DOOR_FRAME.jambReveal,
      headReveal: DOOR_FRAME.jambReveal,
      hasStop: isStandard,
      stopSpan: isStandard ? [o.at - DOOR_FRAME.stopWidth / 2, o.at + DOOR_FRAME.stopWidth / 2] : null,
      sides,
    });
  }

  if (I.door) {
    const d0 = I.door.a - I.door.width / 2, d1 = I.door.a + I.door.width / 2;
    const hall = roomAt(I, 0, [I.door.a, inset]);
    // Front door leaf closes at d ∈ [0, leafThick] (hinged at its hall-side west corner), so the stop sits at d <= -frontLeafClear.
    const stopHi = -DOOR_FRAME.frontLeafClear;
    const stopLo = Math.max(-half + DOOR_FRAME.frontPaneGap + .004, stopHi - DOOR_FRAME.stopWidth);
    specs.push({
      id: 'front-door',
      kind: 'front',
      floor: 0,
      line: 'd',
      at: 0,
      span: [d0, d1],
      head,
      z0: 0,
      z1: head,
      jambSpan: [-half + DOOR_FRAME.frontPaneGap, half],
      jambThick: DOOR_FRAME.frontJambThick,
      headThick: DOOR_FRAME.frontHeadThick,
      reveal: DOOR_FRAME.frontReveal,
      headReveal: 0,
      hasStop: true,
      stopSpan: [stopLo, stopHi],
      sides: hall ? [{room: hall.id, wallOff: half, outwardSign: 1}] : [],
    });
  }

  return specs;
}

// World-space ceiling height at interior coordinate along an opening's wall plane.
function ceilAt(I: InteriorPlan, floor: number, line: string, wallOff: number, along: number) {
  const d = line === 'a' ? along : wallOff;
  return floor * I.floorRise + ceilingHeight(I, floor, d) - CEIL_PAD;
}

// Piecewise-linear ceiling clip for horizontal header bands over z ∈ [zLo, zHi].
// Handles flat ground ceilings, single-slope upstairs openings (e.g. bath-upper–linen), and hypothetical openings
// crossing the roof ridge at `I.ridgeAt`. Returns `[]` if the entire band lies above the ceiling.
function clippedHeaderBands(I: InteriorPlan, floor: number, line: string, wallOff: number, zLo: number, zHi: number, xLOf: (v: number) => number, xROf: (v: number) => number) {
  const ceilOf = (x: number) => ceilAt(I, floor, line, wallOff, x);
  const xL0 = xLOf(zLo), xL1 = xLOf(zHi), xR0 = xROf(zLo), xR1 = xROf(zHi);
  const sampleXs = [xL0, xL1, xR0, xR1];
  if (floor === 1 && line === 'a' && I.ridgeAt > Math.min(xL0, xL1) && I.ridgeAt < Math.max(xR0, xR1)) sampleXs.push(I.ridgeAt);
  if (sampleXs.every(x => ceilOf(x) >= zHi - EPS)) {
    return [{zA: zLo, zB: zHi, xLA: xL0, xRA: xR0, xLB: xL1, xRB: xR1}];
  }
  if (floor === 0 || line !== 'a') {
    const c = ceilOf(wallOff);
    if (c <= zLo + NEAR) return [];
    const top = Math.min(zHi, c);
    return [{zA: zLo, zB: top, xLA: xLOf(zLo), xRA: xROf(zLo), xLB: xLOf(top), xRB: xROf(top)}];
  }
  // Upper-floor `a`-line wall: ceiling rises linearly on d <= ridgeAt and falls linearly on d >= ridgeAt.
  const rise = I.floorRise, ridge = I.ridgeAt, slope = (I.ridgeCeiling - I.eaveCeiling) / ridge;
  const zPeak = rise + I.ridgeCeiling - CEIL_PAD;
  const xMinOf = (z: number) => ridge - (zPeak - z) / slope; // left roof slope intersection (d <= ridge)
  const xMaxOf = (z: number) => ridge + (zPeak - z) / slope; // right roof slope intersection (d >= ridge)

  const knots = [zLo, Math.min(zHi, zPeak)];
  const addCross = (xA: number, xB: number, roofSlope: number, xRef: number, zRef: number) => {
    const dx = (xB - xA) / (zHi - zLo), denom = 1 - roofSlope * dx;
    if (Math.abs(denom) < EPS) return;
    const z = (zRef + roofSlope * (xA - xRef - dx * zLo)) / denom;
    if (z > zLo + NEAR && z < zHi - NEAR && z <= zPeak + NEAR) knots.push(z);
  };
  addCross(xL0, xL1, slope, ridge, zPeak);
  addCross(xR0, xR1, -slope, ridge, zPeak);
  addCross(xL0, xL1, -slope, ridge, zPeak);
  addCross(xR0, xR1, slope, ridge, zPeak);
  knots.sort((a, b) => a - b);

  const bands = [];
  for (let i = 1; i < knots.length; i++) {
    const zA = knots[i - 1], zB = knots[i];
    if (zB - zA <= NEAR) continue;
    const xLA = Math.max(xLOf(zA), xMinOf(zA)), xRA = Math.min(xROf(zA), xMaxOf(zA));
    const xLB = Math.max(xLOf(zB), xMinOf(zB)), xRB = Math.min(xROf(zB), xMaxOf(zB));
    if (xRA - xLA > NEAR && xRB - xLB > NEAR) {
      bands.push({zA, zB, xLA, xRA, xLB, xRB});
    }
  }
  return bands;
}

// Split a vertical leg x ∈ [x0, x1] against `top(x) <= ceil(x)` at the ridge (if crossed) and any linear intersection.
function clippedLegSpans(I: InteriorPlan, floor: number, line: string, wallOff: number, x0: number, x1: number, topOf: (v: number) => number) {
  const ceilOf = (x: number) => ceilAt(I, floor, line, wallOff, x);
  const splits = [x0, x1];
  if (floor === 1 && line === 'a' && I.ridgeAt > x0 + NEAR && I.ridgeAt < x1 - NEAR) splits.splice(1, 0, I.ridgeAt);
  const out = [];
  for (let s = 1; s < splits.length; s++) {
    const s0 = splits[s - 1], s1 = splits[s];
    const f0 = topOf(s0) - ceilOf(s0), f1 = topOf(s1) - ceilOf(s1);
    const xs = [s0, s1];
    if ((f0 < -NEAR && f1 > NEAR) || (f0 > NEAR && f1 < -NEAR)) {
      xs.splice(1, 0, s0 + (s1 - s0) * (f0 / (f0 - f1)));
    }
    for (let i = 1; i < xs.length; i++) {
      const a = xs[i - 1], b = xs[i];
      if (b - a <= NEAR) continue;
      out.push({a, b, topA: Math.min(topOf(a), ceilOf(a)), topB: Math.min(topOf(b), ceilOf(b))});
    }
  }
  return out;
}

// Build doorway frame and cased-opening sheets for the cabin shell, ready to merge into one mesh on `made.wood`.
export function buildDoorFrames(THREE: typeof import('three'), {interior: I, face, into, roomOf, colour, tile}: TrimOptions) {
  const {casingWidth: CW, casingDepth: CD, casingChamfer: CH, stopDepth: SD} = DOOR_FRAME;
  const flatD = CD - CH, bevelLen = Math.hypot(CH, CH);
  const parts = [];

  for (const spec of doorFrameSpecs(I)) {
    const {
      floor, line, at, span: [s0, s1], z0, z1, jambSpan: [a0, a1],
      jambThick: JT, headThick: HT, reveal: RV, headReveal: HRV, hasStop, stopSpan, sides,
    } = spec;
    const acrossVec = line === 'a' ? [1, 0, 0] : [0, 1, 0];
    const alongVec = line === 'a' ? [0, 1, 0] : [1, 0, 0];
    const acrossK = line === 'a' ? 0 : 1;
    const j0 = s0 + JT, j1 = s1 - JT, jz = z1 - HT, deep = a1 - a0;

    // Side-aware light weighing across the wall centerline (matches `holeFrame` in index.js).
    const negSide = sides.find(s => s.outwardSign < 0), posSide = sides.find(s => s.outwardSign > 0);
    const negInto = into(roomOf(negSide?.room ?? posSide?.room));
    const posInto = into(roomOf(posSide?.room ?? negSide?.room));
    const jambPlace = spec.kind === 'front'
      ? posInto
      : (p: number[]) => (p[acrossK] < at ? negInto(p) : posInto(p));
    const jambOpt = {place: jambPlace, floorOf: () => floor, tile};

    // 1. Jamb liner: left vertical jamb, right vertical jamb, and head soffit.
    const jambH = jz - z0, jambW = j1 - j0;
    parts.push(
      face((s, t) => pt(line, a0 + deep * s, j0, z0 + jambH * t), deep, jambH, alongVec, colour,
        {...jambOpt, cols: 1, rows: steps(jambH), swapUv: true}),
      face((s, t) => pt(line, a0 + deep * s, j1, z0 + jambH * t), deep, jambH, alongVec.map(v => -v), colour,
        {...jambOpt, cols: 1, rows: steps(jambH), swapUv: true}),
      face((s, t) => pt(line, a0 + deep * t, j0 + jambW * s, jz), jambW, deep, [0, 0, -1], colour,
        {...jambOpt, cols: steps(jambW), rows: 1, swapUv: false}),
    );

    // 2. Door-stop strip on standard doorways (<= 1.2 m) and the front door.
    if (hasStop && stopSpan) {
      const [p0, p1] = stopSpan, sw = p1 - p0;
      const st0 = j0 + SD, st1 = j1 - SD, stz = jz - SD, stopH = stz - z0, stopW = st1 - st0;
      const negAcross = acrossVec.map(v => -v), negAlong = alongVec.map(v => -v);
      const cheekOpt = (sign: number) => ({place: sign < 0 ? negInto : posInto, floorOf: () => floor, tile});

      // Left and right vertical stops (inner face + both cheeks).
      for (const [edge, cheekLo, innerNorm] of [[st0, j0, alongVec], [st1, st1, negAlong]] as const) {
        parts.push(
          face((s, t) => pt(line, p0 + sw * s, edge, z0 + stopH * t), sw, stopH, innerNorm, colour,
            {...jambOpt, cols: 1, rows: steps(stopH), swapUv: true}),
          face((s, t) => pt(line, p0, cheekLo + SD * s, z0 + stopH * t), SD, stopH, negAcross, colour,
            {...cheekOpt(-1), cols: 1, rows: steps(stopH), swapUv: true}),
          face((s, t) => pt(line, p1, cheekLo + SD * s, z0 + stopH * t), SD, stopH, acrossVec, colour,
            {...cheekOpt(1), cols: 1, rows: steps(stopH), swapUv: true}),
        );
      }
      // Head stop: underside face + both cheeks spanning the full jamb width [j0, j1].
      parts.push(
        face((s, t) => pt(line, p0 + sw * t, st0 + stopW * s, stz), stopW, sw, [0, 0, -1], colour,
          {...jambOpt, cols: steps(stopW), rows: 1, swapUv: false}),
        face((s, t) => pt(line, p0, j0 + jambW * s, stz + SD * t), jambW, SD, negAcross, colour,
          {...cheekOpt(-1), cols: steps(jambW), rows: 1, swapUv: false}),
        face((s, t) => pt(line, p1, j0 + jambW * s, stz + SD * t), jambW, SD, acrossVec, colour,
          {...cheekOpt(1), cols: steps(jambW), rows: 1, swapUv: false}),
      );
    }

    // 3. Per-side mitered beveled architrave casing + jamb-reveal closure strip.
    const xOutLo = s0 - CW, xOutHi = s1 + CW, zOutTop = z1 + CW;
    const xChLo = xOutLo + CH, xChHi = xOutHi - CH, zChTop = zOutTop - CH;
    const xInLo = j0 - RV, xInHi = j1 + RV, zInTop = jz + HRV;

    for (const side of sides) {
      const {room, wallOff, outwardSign} = side;
      const outward = acrossVec.map(v => v * outwardSign);
      const negAlong = alongVec.map(v => -v);
      const sideOpt = {place: into(roomOf(room)), floorOf: () => floor, tile};
      const ceilOf = (x: number) => ceilAt(I, floor, line, wallOff, x);
      const alongCoord = (p: number[]) => line === 'a' ? p[1] : p[0];
      // Planar wood-grain UVs so 45° mitered trapezoids keep straight, unsheared grain.
      const vertUv = (p: number[]) => [p[2] / tile, alongCoord(p) / tile];
      const horizUv = (p: number[]) => [alongCoord(p) / tile, p[2] / tile];

      // 3a. Exposed jamb-reveal strip closing the `reveal` step between casing inner return and jamb inner edge.
      if (RV > NEAR) {
        parts.push(
          face((s, t) => onWall(line, wallOff, outwardSign, 0, xInLo + RV * s, z0 + jambH * t), RV, jambH, outward, colour,
            {...sideOpt, cols: 1, rows: steps(jambH), uvAt: vertUv}),
          face((s, t) => onWall(line, wallOff, outwardSign, 0, j1 + RV * s, z0 + jambH * t), RV, jambH, outward, colour,
            {...sideOpt, cols: 1, rows: steps(jambH), uvAt: vertUv}),
        );
      }
      if (HRV > NEAR) {
        parts.push(
          face((s, t) => onWall(line, wallOff, outwardSign, 0, xInLo + (xInHi - xInLo) * s, jz + HRV * t), xInHi - xInLo, HRV, outward, colour,
            {...sideOpt, cols: steps(xInHi - xInLo), rows: 1, uvAt: horizUv}),
        );
      }

      // 3b. Inner casing returns (at x = xInLo, x = xInHi, z = zInTop, spanning out ∈ [0, CD]).
      const inH = zInTop - z0, inW = xInHi - xInLo;
      parts.push(
        face((s, t) => onWall(line, wallOff, outwardSign, CD * s, xInLo, z0 + inH * t), CD, inH, alongVec, colour,
          {...sideOpt, cols: 1, rows: steps(inH), swapUv: true}),
        face((s, t) => onWall(line, wallOff, outwardSign, CD * s, xInHi, z0 + inH * t), CD, inH, negAlong, colour,
          {...sideOpt, cols: 1, rows: steps(inH), swapUv: true}),
        face((s, t) => onWall(line, wallOff, outwardSign, CD * t, xInLo + inW * s, zInTop), inW, CD, [0, 0, -1], colour,
          {...sideOpt, cols: steps(inW), rows: 1, swapUv: false}),
      );

      // 3c. Mirrored vertical casing legs (front face, outer flat side return, and 45° outer chamfer bevel).
      const addLeg = (xLo: number, xHi: number, xOuter: number, xChamfer: number, outerSign: number, miterTopOf: (v: number) => number) => {
        for (const seg of clippedLegSpans(I, floor, line, wallOff, xLo, xHi, miterTopOf)) {
          const w = seg.b - seg.a, h = Math.max(seg.topA, seg.topB) - z0;
          if (h <= NEAR) continue;
          parts.push(face(
            (s, t) => {
              const x = seg.a + w * s, zT = seg.topA + (seg.topB - seg.topA) * s;
              return onWall(line, wallOff, outwardSign, CD, x, z0 + (zT - z0) * t);
            },
            w, h, outward, colour, {...sideOpt, cols: 1, rows: steps(h), uvAt: vertUv},
          ));
        }
        const topFlat = Math.min(zOutTop, ceilOf(xOuter));
        const topCh = Math.min(zChTop, ceilOf(xChamfer));
        const outerNorm = outerSign < 0 ? negAlong : alongVec;
        const bevelNorm = V.norm([outward[0] + outerSign * alongVec[0], outward[1] + outerSign * alongVec[1], 0]);
        if (topFlat - z0 > NEAR) {
          parts.push(face(
            (s, t) => onWall(line, wallOff, outwardSign, flatD * s, xOuter, z0 + (topFlat - z0) * t),
            flatD, topFlat - z0, outerNorm, colour, {...sideOpt, cols: 1, rows: steps(topFlat - z0), swapUv: true},
          ));
        }
        const bevelH = Math.max(topFlat, topCh) - z0;
        if (bevelH > NEAR) {
          parts.push(face(
            (s, t) => {
              const zT = topFlat + (topCh - topFlat) * s;
              return onWall(line, wallOff, outwardSign, flatD + CH * s, xOuter + (xChamfer - xOuter) * s, z0 + (zT - z0) * t);
            },
            bevelLen, bevelH, bevelNorm, colour, {...sideOpt, cols: 1, rows: steps(bevelH), swapUv: true},
          ));
        }
      };
      addLeg(xChLo, xInLo, xOutLo, xChLo, -1, x => zInTop + (xInLo - x));
      addLeg(xInHi, xChHi, xOutHi, xChHi, 1, x => zInTop + (x - xInHi));

      // 3d. Header front face (z ∈ [zInTop, zChTop], out = CD, 45° mitered ends, clipped cleanly to sloped ceiling).
      const headerBands = clippedHeaderBands(
        I, floor, line, wallOff, zInTop, zChTop,
        z => xInLo - (z - zInTop),
        z => xInHi + (z - zInTop),
      );
      for (const b of headerBands) {
        const spanW = Math.max(b.xRA - b.xLA, b.xRB - b.xLB);
        parts.push(face(
          (s, t) => {
            const x0 = b.xLA + (b.xLB - b.xLA) * t, x1 = b.xRA + (b.xRB - b.xRA) * t;
            return onWall(line, wallOff, outwardSign, CD, x0 + (x1 - x0) * s, b.zA + (b.zB - b.zA) * t);
          },
          spanW, b.zB - b.zA, outward, colour, {...sideOpt, cols: steps(spanW), rows: 1, uvAt: horizUv},
        ));
      }

      // 3e. Header outer top flat return (out ∈ [0, flatD] at z = zOutTop) and 45° top chamfer bevel, clipped to ceiling.
      const topBands = clippedHeaderBands(
        I, floor, line, wallOff, zChTop, zOutTop,
        z => xInLo - (z - zInTop),
        z => xInHi + (z - zInTop),
      );
      const topBevelNorm = V.norm([outward[0], outward[1], 1]);
      for (const b of topBands) {
        const spanW = Math.max(b.xRA - b.xLA, b.xRB - b.xLB);
        const outA = CD - (b.zA - zChTop), outB = CD - (b.zB - zChTop);
        parts.push(face(
          (s, t) => {
            const x0 = b.xLA + (b.xLB - b.xLA) * t, x1 = b.xRA + (b.xRB - b.xRA) * t;
            return onWall(line, wallOff, outwardSign, outA + (outB - outA) * t, x0 + (x1 - x0) * s, b.zA + (b.zB - b.zA) * t);
          },
          spanW, Math.hypot(outB - outA, b.zB - b.zA), topBevelNorm, colour,
          {...sideOpt, cols: steps(spanW), rows: 1, swapUv: false},
        ));
      }
      // Unclipped portion of the flat top edge (where zOutTop stays below ceiling).
      const topEdge = topBands.find(b => Math.abs(b.zB - zOutTop) < NEAR);
      if (topEdge && topEdge.xRB - topEdge.xLB > NEAR) {
        const topW = topEdge.xRB - topEdge.xLB;
        parts.push(face(
          (s, t) => onWall(line, wallOff, outwardSign, flatD * t, topEdge.xLB + topW * s, zOutTop),
          topW, flatD, [0, 0, 1], colour, {...sideOpt, cols: steps(topW), rows: 1, swapUv: false},
        ));
      }
    }
  }

  return parts;
}
