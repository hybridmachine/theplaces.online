import {ceilingHeight, roomAt} from '../../../shared/interior.js';
import {V} from '../geometry.js';

// Classic cottage dark-stained timber door frames and cased openings across all 18 doorways of the cabin:
// - Standard room doorways (width <= 1.2 m): full wood jamb liner, centered door-stop strip, and 45°-mitered beveled
//   architrave casing on both room faces with a 5 mm carpentry reveal setback.
// - Wide room passages (width > 1.2 m): full wood jamb liner and 45°-mitered beveled architrave casing on both room
//   faces with no door-stop strip (classic cased opening).
// - Front entrance door (hall, d = 0): interior wood jamb liner clearing the swinging door leaf and stencil pane,
//   exterior-side door-stop strip, and 45°-mitered beveled casing on the hall face.
// Interior frame [a, d, z]: `a` across, `d` depth, `z` up from the ground floor.

export const DOOR_FRAME = Object.freeze({
  casingWidth: .08,       // 8.0 cm outward from rough opening edge along the wall (clears closest furniture at 10 cm)
  casingDepth: .02,       // 2.0 cm proud of plaster wall (5 mm proud of 1.5 cm baseboard)
  casingChamfer: .005,    // 5 mm 45° outer front bevel (0..1.5 cm flat side mates flush with 1.5 cm baseboard)
  jambThick: .018,        // 1.8 cm (3/4") jamb liner thickness inside internal rough openings
  jambReveal: .005,       // 5 mm classic setback from jamb inner edge to casing inner return
  frontJambThick: .004,   // 4 mm front-door jamb liner thickness clearing the 1.0 m door leaf
  frontReveal: .002,      // 2 mm front-door setback from jamb inner edge to casing inner return
  frontPaneGap: .003,     // 3 mm gap keeping front jamb liner clear of pane-door at d = -half
  stopWidth: .036,        // 3.6 cm centered door-stop strip width
  stopDepth: .012,        // 1.2 cm door-stop projection into the opening
  maxStandardWidth: 1.2,  // openings <= 1.2 m get a door-stop strip; wider passages stay clean cased openings
});

const EPS = 1e-9, NEAR = 1e-6, STEP = .4, CEIL_PAD = 1e-4;
const steps = length => Math.max(1, Math.ceil(Math.abs(length) / STEP - EPS));
const pt = (line, across, along, z) => line === 'a' ? [across, along, z] : [along, across, z];
const onWall = (line, wallOff, outwardSign, out, along, z) => pt(line, wallOff + outwardSign * out, along, z);

// Pure descriptor solver (no three.js): returns every framed opening across the cabin blueprint.
export function doorFrameSpecs(I) {
  const half = I.wall / 2, rise = I.floorRise, head = I.doorHead, specs = [];
  const inset = half + .03;

  for (const o of I.openings || []) {
    const z0 = o.floor * rise, z1 = z0 + head, width = o.span[1] - o.span[0], mid = (o.span[0] + o.span[1]) / 2;
    const isStandard = width <= DOOR_FRAME.maxStandardWidth + NEAR;
    const sides = [-1, 1].map(sign => {
      const r = roomAt(I, o.floor, pt(o.line, o.at + sign * inset, mid, 0));
      return r ? {room: r.id, wallOff: o.at + sign * half, outwardSign: sign} : null;
    }).filter(Boolean);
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
      reveal: DOOR_FRAME.jambReveal,
      hasStop: isStandard,
      stopSpan: isStandard ? [o.at - DOOR_FRAME.stopWidth / 2, o.at + DOOR_FRAME.stopWidth / 2] : null,
      sides,
    });
  }

  if (I.door) {
    const d0 = I.door.a - I.door.width / 2, d1 = I.door.a + I.door.width / 2;
    const hall = roomAt(I, 0, [I.door.a, inset]);
    const leafHalf = (I.doorLeaf?.thick ?? .05) / 2;
    const stopHi = -leafHalf - .002;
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
      reveal: DOOR_FRAME.frontReveal,
      hasStop: true,
      stopSpan: [stopLo, stopHi],
      sides: hall ? [{room: hall.id, wallOff: half, outwardSign: 1}] : [],
    });
  }

  return specs;
}

// World-space ceiling height at interior coordinate along an opening's wall plane.
function ceilAt(I, floor, line, wallOff, along) {
  const d = line === 'a' ? along : wallOff;
  return floor * I.floorRise + ceilingHeight(I, floor, d) - CEIL_PAD;
}

// Build horizontal-strip casing segments over z ∈ [zLo, zHi], clipping the left/right edges against a sloped ceiling
// when `line === 'a'` on floor 1. Each returned band {zA, zB, xLA, xRA, xLB, xRB} is strictly non-degenerate.
function clippedHeaderBands(zLo, zHi, xLOf, xROf, ceilOf) {
  const bands = [];
  // Solve linear ceiling x = c(z) along `d` on a sloped floor-1 'a'-line wall when ceiling dips below zHi.
  // Test whether ceiling intersects the top range on either the low or high side.
  const zMid = (zLo + zHi) / 2;
  const xL0 = xLOf(zLo), xL1 = xLOf(zHi), xR0 = xROf(zLo), xR1 = xROf(zHi);
  const cL0 = ceilOf(xL0), cL1 = ceilOf(xL1), cR0 = ceilOf(xR0), cR1 = ceilOf(xR1);
  if (Math.min(cL0, cL1, cR0, cR1) >= zHi - EPS) {
    return [{zA: zLo, zB: zHi, xLA: xL0, xRA: xR0, xLB: xL1, xRB: xR1}];
  }
  // Linear ceiling over the opening span [xL1, xR1] (no opening crosses the ridge at d = 6 with low ceiling).
  const slope = (cR1 - cL1) / (xR1 - xL1);
  const xCeil = z => xL1 + (z - cL1) / slope;
  const knots = [zLo, zHi];
  // Where does the sloped ceiling cross the left miter line xL(z) or right miter line xR(z)?
  const cross = (xA, xB) => {
    const dx = (xB - xA) / (zHi - zLo);
    const denom = 1 - slope * dx;
    if (Math.abs(denom) < EPS) return null;
    const z = (cL1 + slope * (xA - xL1 - dx * zLo)) / denom;
    return z > zLo + NEAR && z < zHi - NEAR ? z : null;
  };
  for (const z of [cross(xL0, xL1), cross(xR0, xR1)]) if (z != null) knots.push(z);
  knots.sort((a, b) => a - b);
  const clampLeft = z => slope > EPS ? Math.max(xLOf(z), xCeil(z)) : xLOf(z);
  const clampRight = z => slope < -EPS ? Math.min(xROf(z), xCeil(z)) : xROf(z);
  for (let i = 1; i < knots.length; i++) {
    const zA = knots[i - 1], zB = knots[i];
    if (zB - zA <= NEAR) continue;
    const xLA = clampLeft(zA), xRA = clampRight(zA), xLB = clampLeft(zB), xRB = clampRight(zB);
    if (Math.min(xRA - xLA, xRB - xLB) > NEAR && (xRA - xLA + xRB - xLB) > 2 * NEAR) {
      bands.push({zA, zB, xLA, xRA, xLB, xRB});
    }
  }
  return bands.length ? bands : [{zA: zLo, zB: zMid, xLA: xL0, xRA: xR0, xLB: xLOf(zMid), xRB: xROf(zMid)}];
}

// Split a vertical leg x ∈ [x0, x1] against `top(x) <= ceil(x)` at any exact linear intersection.
function clippedLegSpans(x0, x1, topOf, ceilOf) {
  const f0 = topOf(x0) - ceilOf(x0), f1 = topOf(x1) - ceilOf(x1);
  const xs = [x0, x1];
  if ((f0 < -NEAR && f1 > NEAR) || (f0 > NEAR && f1 < -NEAR)) {
    xs.splice(1, 0, x0 + (x1 - x0) * (f0 / (f0 - f1)));
  }
  const out = [];
  for (let i = 1; i < xs.length; i++) {
    const a = xs[i - 1], b = xs[i];
    if (b - a <= NEAR) continue;
    out.push({a, b, topA: Math.min(topOf(a), ceilOf(a)), topB: Math.min(topOf(b), ceilOf(b))});
  }
  return out;
}

// Build doorway frame and cased-opening sheets for the cabin shell, ready to merge into one mesh on `made.wood`.
export function buildDoorFrames(THREE, {interior: I, face, into, roomOf, colour, tile}) {
  const {casingWidth: CW, casingDepth: CD, casingChamfer: CH, stopDepth: SD} = DOOR_FRAME;
  const flatD = CD - CH, bevelLen = Math.hypot(CH, CH);
  const parts = [];

  for (const spec of doorFrameSpecs(I)) {
    const {floor, line, at, span: [s0, s1], z0, z1, jambSpan: [a0, a1], jambThick: JT, reveal: RV, hasStop, stopSpan, sides} = spec;
    const acrossVec = line === 'a' ? [1, 0, 0] : [0, 1, 0];
    const alongVec = line === 'a' ? [0, 1, 0] : [1, 0, 0];
    const acrossK = line === 'a' ? 0 : 1;
    const j0 = s0 + JT, j1 = s1 - JT, jz = z1 - JT, deep = a1 - a0;

    // Side-aware light weighing across the wall centerline (matches `holeFrame` in index.js).
    const negSide = sides.find(s => s.outwardSign < 0), posSide = sides.find(s => s.outwardSign > 0);
    const negInto = into(roomOf(negSide?.room ?? posSide?.room));
    const posInto = into(roomOf(posSide?.room ?? negSide?.room));
    const jambPlace = spec.kind === 'front'
      ? posInto
      : p => (p[acrossK] < at ? negInto(p) : posInto(p));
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

    // 2. Centered door-stop strip on standard doorways (<= 1.2 m) and the front door.
    if (hasStop && stopSpan) {
      const [p0, p1] = stopSpan, sw = p1 - p0;
      const st0 = j0 + SD, st1 = j1 - SD, stz = jz - SD, stopH = stz - z0, stopW = st1 - st0;
      const negAcross = acrossVec.map(v => -v), negAlong = alongVec.map(v => -v);
      const cheekOpt = (sign) => ({place: sign < 0 ? negInto : posInto, floorOf: () => floor, tile});

      // Left vertical stop: inner face + two cheek faces.
      parts.push(
        face((s, t) => pt(line, p0 + sw * s, st0, z0 + stopH * t), sw, stopH, alongVec, colour,
          {...jambOpt, cols: 1, rows: steps(stopH), swapUv: true}),
        face((s, t) => pt(line, p0, j0 + SD * s, z0 + stopH * t), SD, stopH, negAcross, colour,
          {...cheekOpt(-1), cols: 1, rows: steps(stopH), swapUv: true}),
        face((s, t) => pt(line, p1, j0 + SD * s, z0 + stopH * t), SD, stopH, acrossVec, colour,
          {...cheekOpt(1), cols: 1, rows: steps(stopH), swapUv: true}),
      );
      // Right vertical stop: inner face + two cheek faces.
      parts.push(
        face((s, t) => pt(line, p0 + sw * s, st1, z0 + stopH * t), sw, stopH, negAlong, colour,
          {...jambOpt, cols: 1, rows: steps(stopH), swapUv: true}),
        face((s, t) => pt(line, p0, st1 + SD * s, z0 + stopH * t), SD, stopH, negAcross, colour,
          {...cheekOpt(-1), cols: 1, rows: steps(stopH), swapUv: true}),
        face((s, t) => pt(line, p1, st1 + SD * s, z0 + stopH * t), SD, stopH, acrossVec, colour,
          {...cheekOpt(1), cols: 1, rows: steps(stopH), swapUv: true}),
      );
      // Head stop: underside face + two cheek faces spanning the full jamb width [j0, j1].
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
    const xInLo = j0 - RV, xInHi = j1 + RV, zInTop = jz + RV;

    for (const side of sides) {
      const {room, wallOff, outwardSign} = side;
      const outward = acrossVec.map(v => v * outwardSign);
      const negAlong = alongVec.map(v => -v);
      const sideOpt = {place: into(roomOf(room)), floorOf: () => floor, tile};
      const ceilOf = x => ceilAt(I, floor, line, wallOff, x);
      const alongCoord = p => line === 'a' ? p[1] : p[0];
      // Planar wood-grain UVs so 45° mitered trapezoids keep straight, unsheared grain.
      const vertUv = p => [p[2] / tile, alongCoord(p) / tile];
      const horizUv = p => [alongCoord(p) / tile, p[2] / tile];

      // 3a. Exposed jamb-reveal strip closing the `reveal` step between casing inner return and jamb inner edge.
      if (RV > NEAR) {
        parts.push(
          face((s, t) => onWall(line, wallOff, outwardSign, 0, xInLo + RV * s, z0 + jambH * t), RV, jambH, outward, colour,
            {...sideOpt, cols: 1, rows: steps(jambH), uvAt: vertUv}),
          face((s, t) => onWall(line, wallOff, outwardSign, 0, j1 + RV * s, z0 + jambH * t), RV, jambH, outward, colour,
            {...sideOpt, cols: 1, rows: steps(jambH), uvAt: vertUv}),
          face((s, t) => onWall(line, wallOff, outwardSign, 0, xInLo + (xInHi - xInLo) * s, jz + RV * t), xInHi - xInLo, RV, outward, colour,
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

      // 3c. Left leg front face (x ∈ [xChLo, xInLo], out = CD, mitered at top z = zInTop + (xInLo - x)).
      for (const seg of clippedLegSpans(xChLo, xInLo, x => zInTop + (xInLo - x), ceilOf)) {
        const w = seg.b - seg.a, h = Math.max(seg.topA, seg.topB) - z0;
        parts.push(face(
          (s, t) => {
            const x = seg.a + w * s, zT = seg.topA + (seg.topB - seg.topA) * s;
            return onWall(line, wallOff, outwardSign, CD, x, z0 + (zT - z0) * t);
          },
          w, h, outward, colour, {...sideOpt, cols: 1, rows: steps(h), uvAt: vertUv},
        ));
      }

      // 3d. Right leg front face (x ∈ [xInHi, xChHi], out = CD, mitered at top z = zInTop + (x - xInHi)).
      for (const seg of clippedLegSpans(xInHi, xChHi, x => zInTop + (x - xInHi), ceilOf)) {
        const w = seg.b - seg.a, h = Math.max(seg.topA, seg.topB) - z0;
        parts.push(face(
          (s, t) => {
            const x = seg.a + w * s, zT = seg.topA + (seg.topB - seg.topA) * s;
            return onWall(line, wallOff, outwardSign, CD, x, z0 + (zT - z0) * t);
          },
          w, h, outward, colour, {...sideOpt, cols: 1, rows: steps(h), uvAt: vertUv},
        ));
      }

      // 3e. Header front face (z ∈ [zInTop, zChTop], out = CD, 45° mitered ends, clipped cleanly to sloped ceiling).
      const headerBands = clippedHeaderBands(
        zInTop, zChTop,
        z => xInLo - (z - zInTop),
        z => xInHi + (z - zInTop),
        ceilOf,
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

      // 3f. Left leg outer flat side return (out ∈ [0, flatD] at x = xOutLo) and 45° outer chamfer bevel.
      const leftTopFlat = Math.min(zOutTop, ceilOf(xOutLo));
      const leftTopCh = Math.min(zChTop, ceilOf(xChLo));
      const leftBevelNorm = V.norm([outward[0] - alongVec[0], outward[1] - alongVec[1], 0]);
      parts.push(
        face((s, t) => onWall(line, wallOff, outwardSign, flatD * s, xOutLo, z0 + (leftTopFlat - z0) * t),
          flatD, leftTopFlat - z0, negAlong, colour, {...sideOpt, cols: 1, rows: steps(leftTopFlat - z0), swapUv: true}),
        face((s, t) => {
          const zT = leftTopFlat + (leftTopCh - leftTopFlat) * s;
          return onWall(line, wallOff, outwardSign, flatD + CH * s, xOutLo + CH * s, z0 + (zT - z0) * t);
        }, bevelLen, Math.max(leftTopFlat, leftTopCh) - z0, leftBevelNorm, colour,
          {...sideOpt, cols: 1, rows: steps(Math.max(leftTopFlat, leftTopCh) - z0), swapUv: true}),
      );

      // 3g. Right leg outer flat side return (out ∈ [0, flatD] at x = xOutHi) and 45° outer chamfer bevel.
      const rightTopFlat = Math.min(zOutTop, ceilOf(xOutHi));
      const rightTopCh = Math.min(zChTop, ceilOf(xChHi));
      const rightBevelNorm = V.norm([outward[0] + alongVec[0], outward[1] + alongVec[1], 0]);
      parts.push(
        face((s, t) => onWall(line, wallOff, outwardSign, flatD * s, xOutHi, z0 + (rightTopFlat - z0) * t),
          flatD, rightTopFlat - z0, alongVec, colour, {...sideOpt, cols: 1, rows: steps(rightTopFlat - z0), swapUv: true}),
        face((s, t) => {
          const zT = rightTopFlat + (rightTopCh - rightTopFlat) * s;
          return onWall(line, wallOff, outwardSign, flatD + CH * s, xOutHi - CH * s, z0 + (zT - z0) * t);
        }, bevelLen, Math.max(rightTopFlat, rightTopCh) - z0, rightBevelNorm, colour,
          {...sideOpt, cols: 1, rows: steps(Math.max(rightTopFlat, rightTopCh) - z0), swapUv: true}),
      );

      // 3h. Header outer top flat return (out ∈ [0, flatD] at z = zOutTop) and 45° top chamfer bevel, clipped to ceiling.
      const topBands = clippedHeaderBands(
        zChTop, zOutTop,
        z => xInLo - (z - zInTop),
        z => xInHi + (z - zInTop),
        ceilOf,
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
