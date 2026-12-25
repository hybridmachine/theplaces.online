import type {OakKit} from './oak-kit.ts';
import {oak, walnut, porcelain, celadon, honey, jade, curve, worktop} from './oak-joinery.ts';

const tau = 2 * Math.PI;
const iron = [.08, .07, .065], brass = [1.48, .86, .26], flame = [5.4, 2.55, .64];
const copper = [.92, .36, .14];

// Six handcrafted lamp families replacing the generic 3-box lamp across the
// enclosed rooms. Every fixture keeps its lower tip within 0.21 m of z so all
// rooms preserve the 2.205 m overhead clearance.
export function roomLamp(kit: OakKit, roomId: string, [lx, ly, z]: readonly number[], ceilingZ: number) {
  const {turn, line} = worktop(kit, lx, ly, z);
  const stemTop = Math.max(.22, ceilingZ - z - .003);
  // Suspension rod and ceiling rose (clear of the ceiling plane by 3 mm).
  line([[0, 0, .14, .012], [0, 0, stemTop, .012]], iron, 'bronze', 8);
  turn(0, 0, stemTop - .032, [[0, .018], [.012, .052], [.026, .074], [.032, .076], [.032, 0]], walnut, 'joinery', 14);
  turn(0, 0, stemTop - .038, [[0, .018], [.008, .024], [.014, .016]], brass, 'bronze', 12);

  if (roomId === '03' || roomId === '04') {
    // Pierced-tin tea-leaf lantern: scalloped copper cap, warm amber glass,
    // six arched bronze ribs, and an acorn drop finial.
    turn(0, 0, 0, [[-.195, 0], [-.172, .026], [-.145, .018], [-.128, .092], [-.116, .098]], copper, 'bronze', 16);
    turn(0, 0, 0, [[-.118, .078], [-.06, .088], [.05, .084], [.098, .074]], flame, 'flame', 16);
    turn(0, 0, 0, [[.088, .076], [.102, .142], [.118, .128], [.158, .048], [.176, .028], [.188, 0]], copper, 'bronze', 18);
    turn(0, 0, 0, [[.106, .144], [.113, .143]], brass, 'bronze', 18);
    for (let i = 0; i < 6; i++) {
      const a = i * tau / 6, c = Math.cos(a), s = Math.sin(a);
      line(curve(8, t => {
        const r = .094 + .018 * Math.sin(t * Math.PI);
        return [r * c, r * s, -.116 + .214 * t, .0065];
      }), brass, 'bronze', 5);
    }
    return;
  }

  if (roomId === '05' || roomId === '07') {
    // Gimbaled brass ship's lantern with a heavy gimbal ring and Fresnel globe.
    turn(0, 0, 0, [[-.175, 0], [-.158, .068], [-.136, .112], [-.115, .108], [-.108, .082]], brass, 'bronze', 18);
    turn(0, 0, 0, [[-.108, .08], [-.04, .096], [.045, .094], [.098, .072]], flame, 'flame', 18);
    turn(0, 0, 0, [[.092, .074], [.108, .112], [.136, .074], [.164, .052], [.184, .03], [.192, 0]], brass, 'bronze', 18);
    // Horizontal brass Fresnel bands around the globe (turned rings avoid closed-tube caps).
    for (const h of [-.045, .035]) {
      turn(0, 0, h, [[-.007, .098], [-.005, .106], [.005, .106], [.007, .098]], honey, 'bronze', 18);
    }
    // Outer gimbal hoop framing the lantern (open arc anchored into the top and bottom bosses).
    for (const side of [-1, 1]) {
      line(curve(14, t => {
        const a = -.48 * Math.PI + t * .96 * Math.PI;
        return [side * .152 * Math.cos(a), 0, -.01 + .152 * Math.sin(a), .01];
      }), brass, 'bronze', 8);
      line([[side * .104, 0, -.01, .009], [side * .148, 0, -.01, .009]], iron, 'bronze', 6);
    }
    return;
  }

  if (roomId === '06' || roomId === '09') {
    // Botanical ribbed glass-and-brass bell lantern.
    turn(0, 0, 0, [[.118, .036], [.142, .054], [.176, .024], [.188, 0]], brass, 'bronze', 16);
    turn(0, 0, 0, [[-.098, .158], [-.078, .152], [-.02, .122], [.06, .088], [.118, .058], [.122, .036]], celadon, 'glaze', 20);
    turn(0, 0, 0, [[-.122, 0], [-.105, .048], [-.055, .058], [.01, .042], [.048, .016]], flame, 'flame', 14);
    for (let i = 0; i < 8; i++) {
      const a = i * tau / 8, c = Math.cos(a), s = Math.sin(a);
      line([[.056 * c, .056 * s, .12, .0055], [.126 * c, .126 * s, -.02, .0055], [.162 * c, .162 * s, -.096, .006]], brass, 'bronze', 5);
    }
    return;
  }

  if (roomId === '10' || roomId === '11' || roomId === '12') {
    // Waterside beaded rain-cage lantern with hanging glass raindrop beads.
    turn(0, 0, 0, [[-.152, 0], [-.135, .044], [-.07, .078], [.03, .082], [.095, .056]], flame, 'flame', 16);
    turn(0, 0, 0, [[.088, .058], [.104, .118], [.128, .092], [.162, .036], [.182, 0]], brass, 'bronze', 16);
    for (let i = 0; i < 6; i++) {
      const a = i * tau / 6, c = Math.cos(a), s = Math.sin(a);
      line(curve(10, t => {
        const r = .044 + .064 * Math.sin(t * Math.PI);
        return [r * c, r * s, -.148 + .254 * t, .0055];
      }), honey, 'bronze', 5);
      // Small glaze raindrop bead hanging from the rim.
      turn(.116 * c, .116 * s, .052, [[0, 0], [.014, .014], [.034, .01], [.048, .003]], porcelain, 'glaze', 8);
    }
    return;
  }

  if (roomId === '13' || roomId === '13b' || roomId === '14' || roomId === '15') {
    // Classic green-shaded scholar's reading lamp.
    turn(0, 0, 0, [[.098, .046], [.126, .062], [.164, .03], [.182, 0]], brass, 'bronze', 18);
    // Wide flared jade cone shade with creamy underside lip.
    turn(0, 0, 0, [[-.056, .248], [-.042, .254], [.018, .195], [.082, .096], [.102, .064], [.102, .044]], jade, 'glaze', 24);
    turn(0, 0, 0, [[-.06, .238], [-.052, .246], [-.042, .248]], brass, 'bronze', 24);
    turn(0, 0, 0, [[-.116, 0], [-.098, .046], [-.055, .056], [-.005, .042], [.032, .02]], flame, 'flame', 14);
    return;
  }

  // Older walks and lofts (17, 18, 19, 20, 22, 27, default): antique forged-iron
  // & brass star-pierced hexagonal lantern (bottom >= z - 0.168 so shortened
  // ceilings in 18 and 19 retain >= 2.205 m overhead clearance).
  turn(0, 0, 0, [[-.168, 0], [-.148, .026], [-.126, .092], [-.108, .11], [-.096, .09]], iron, 'bronze', 6);
  turn(0, 0, 0, [[-.098, .082], [.0, .092], [.098, .082]], flame, 'flame', 12);
  turn(0, 0, 0, [[.092, .084], [.112, .122], [.136, .106], [.176, .036], [.192, 0]], iron, 'bronze', 6);
  turn(0, 0, 0, [[.106, .124], [.116, .124]], brass, 'bronze', 6);
  turn(0, 0, 0, [[-.116, .112], [-.106, .112]], brass, 'bronze', 6);
  for (let i = 0; i < 6; i++) {
    const a = i * tau / 6, c = Math.cos(a), s = Math.sin(a);
    line([[.102 * c, .102 * s, -.108, .009], [.104 * c, .104 * s, .108, .009]], iron, 'bronze', 5);
    const b = a + Math.PI / 6;
    line([[.098 * Math.cos(b), .098 * Math.sin(b), -.03, .004], [.098 * Math.cos(b), .098 * Math.sin(b), .03, .004]], brass, 'bronze', 4);
  }
}

// Small carved oak-and-brass keystone emblem placed proudly on the face of
// doorway lintels (the lintel beam front face sits at d = 0.150, so every
// stroke begins at d >= 0.158 for zero coplanar overlap).
export function connectorLintel({rod}: Pick<OakKit, 'rod'>, roomId: string, p: (u: number, v: number, h: number) => number[], width: number, high: number) {
  if (width < 1.0) return;
  const z = high + .085;
  const pt = (u: number, h: number, d: number, r: number) => [...p(u, z + h, d), r];
  // Proud walnut keystone border (four separate rails at distinct depths so no faces meet).
  rod([pt(-.128, -.054, .159, .009), pt(.128, -.054, .159, .009)], walnut, 'joinery', 6);
  rod([pt(-.142, .054, .159, .009), pt(.142, .054, .159, .009)], walnut, 'joinery', 6);
  for (const s of [-1, 1]) {
    rod([pt(s * .128, -.044, .163, .008), pt(s * .142, .044, .163, .008)], walnut, 'joinery', 6);
    rod([pt(s * .185, 0, .156, .008), pt(s * .185, 0, .168, .004)], brass, 'bronze', 6);
  }

  const glyph = (pts: readonly (readonly number[])[], c = brass, r = .006, d = .172) => rod(pts.map(([u, h]) => pt(u, h, d, r)), c, 'bronze', 5);

  if (roomId === '03' || roomId === '04') {
    // Teacup & saucer emblem (each stroke at its own depth).
    glyph([[-.068, -.034], [.068, -.034]], honey, .006, .172);
    glyph([[-.046, .022], [-.04, -.018], [.04, -.018], [.046, .022]], brass, .006, .176);
    glyph([[.05, .014], [.072, .006], [.072, -.008], [.048, -.012]], brass, .005, .180);
  } else if (roomId === '05' || roomId === '10' || roomId === '11') {
    // Boat hull & sail emblem.
    glyph([[-.076, -.012], [-.05, -.036], [.05, -.036], [.076, -.012]], brass, .006, .172);
    glyph([[0, -.008], [0, .046]], oak, .0055, .176);
    glyph([[.006, .04], [.058, -.004], [.006, -.004]], honey, .005, .180);
  } else if (roomId === '06' || roomId === '09') {
    // Twin fern frond chevron.
    glyph([[0, -.042], [0, .042]], honey, .0055, .172);
    for (const [idx, h] of [-.022, 0, .022].entries()) {
      const d = .176 + idx * .003;
      for (const s of [-1, 1]) glyph([[s * .008, h], [s * (.054 - Math.abs(h) * .5), h + .018]], brass, .005, d);
    }
  } else if (roomId === '12') {
    // Three falling raindrops.
    for (const [idx, [u, h]] of [[-.048, -.01], [0, .012], [.048, -.01]].entries()) {
      const d = .172 + idx * .003;
      glyph([[u, h + .026], [u - .014, h - .01], [u, h - .024], [u + .014, h - .01]], honey, .005, d);
    }
  } else if (roomId === '13' || roomId === '13b' || roomId === '14' || roomId === '15') {
    // Open folio emblem.
    glyph([[-.074, .026], [-.008, .016], [-.008, -.028], [-.074, -.018]], brass, .006, .173);
    glyph([[.074, .026], [.008, .016], [.008, -.028], [.074, -.018]], brass, .006, .177);
  } else if (roomId === '22' || roomId === '26' || roomId === '27') {
    // Crescent moon & star.
    glyph(curve(12, t => {
      const a = -.6 + t * 4.3;
      return [-.022 + .034 * Math.cos(a), .034 * Math.sin(a)];
    }), brass, .006, .173);
    glyph([[.036, -.022], [.036, .022]], honey, .0045, .176);
    glyph([[.016, 0], [.056, 0]], honey, .0045, .180);
  } else {
    // Recurring maker's mark: carved oak acorn.
    glyph([[-.032, .01], [-.03, -.014], [0, -.042], [.03, -.014], [.032, .01]], honey, .006, .173);
    glyph([[-.042, .018], [-.022, .034], [.022, .034], [.042, .018]], brass, .006, .177);
    glyph([[0, .036], [.009, .05]], brass, .005, .181);
  }
}

// Turned oak-and-brass acorn finial capping stair newel posts (B–H).
// Starts 3 mm above z so it never shares a coplanar cap with the post top.
export function acornFinial(kit: OakKit, [x, y, z]: readonly number[]) {
  const {turn} = worktop(kit, x, y, z + .003);
  turn(0, 0, 0, [[0, .026], [.008, .031], [.016, .022]], brass, 'bronze', 10);
  turn(0, 0, .016, [[0, .022], [.012, .036], [.026, .038], [.034, .032]], walnut, 'joinery', 12);
  turn(0, 0, .048, [[0, .031], [.016, .033], [.034, .025], [.048, .011], [.055, 0]], oak, 'joinery', 12);
}
