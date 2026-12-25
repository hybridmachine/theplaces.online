import type {Recipes, Colour} from './model.ts';
import {KINDS} from '../../../shared/furniture.ts';
import {STONE_TILE, halves, put} from './furniture-materials.ts';
import {V} from '../geometry.ts';
import {earthBiome, sampleSpline, shelfSlotFrame, soupArcBand, soupBox} from './furniture-details.ts';

export const instrumentsRecipes: Recipes = {
  // A tabletop terrestrial globe of the Earth on a turned walnut pedestal with a 23.5°-tilted brass half-meridian arc.
  // Sits in its reserved shelf pocket when placed on a bookshelf (or on top of any other parent).
  globe(kit, e, pal) {
    const at = shelfSlotFrame(kit, e, 'globe'), out = {};
    const walnut = pal.walnut(0, .06, 1.05);
    const brass = pal.surface('brass', 1, .04, 1.08);
    const brassDark = pal.surface('brass', 2, .04, .78);
    const R = .100, Rm = .112, cz = .194, tilt = 23.5 * Math.PI / 180;
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    const rotTilt = ([x, y, z]: readonly number[]) => [x * ct + z * st, y, cz - x * st + z * ct];

    // 1. Turned walnut wood pedestal base with stepped ogee foot and tapered column (z = 0..0.072)
    put(out, 'wood', kit.turned(at, [0, 0], [
      [0, 0], [.066, 0], [.066, 0], [.066, .011], [.054, .020],
      [.028, .030], [.016, .048], [.024, .064], [.022, .072], [0, .072],
    ], walnut, {segments: 10, swapUv: true}));

    // 2. Gleaming brass meridian cradle collar, tilted 23.5° half-meridian C-arc, polar axis pins, and north pole finial
    put(out, 'brass', kit.soup(at, ({tube}) => {
      // Half-meridian ring sweeping from south pole (-π/2) through bottom pedestal clasp around +x to north pole (+π/2)
      const arcPts = [], steps = 14;
      for (let i = 0; i <= steps; i++) {
        const a = -Math.PI / 2 + Math.PI * (i / steps);
        arcPts.push(rotTilt([Rm * Math.cos(a), 0, Rm * Math.sin(a)]));
      }
      tube(arcPts, .0055, brass, {sides: 5, capStart: true, capEnd: true});
      // Polar axis pins piercing from the meridian ends into Earth's south and north poles + small brass finial at north pole
      tube([rotTilt([0, 0, -Rm - .003]), rotTilt([0, 0, -R + .004])], [.0035, .0030], brassDark, {sides: 5, capStart: true, capEnd: false});
      tube([rotTilt([0, 0, R - .004]), rotTilt([0, 0, Rm + .009])], [.0030, .0042], brass, {sides: 5, capStart: false, capEnd: true});
      // Meridian pedestal collar & clasp supporting the lowest arc point at [0, 0, cz - Rm]
      tube([[0, 0, .070], [0, 0, .077], [0, 0, cz - Rm + .002]], [.021, .014, .007], brassDark, {sides: 8, capStart: false, capEnd: true});
    }, {tile: .25}));

    // 3. Glossy satin lacquered Earth sphere (porcelain bucket) with recognizable continents, oceans, and polar ice caps
    const earthPalette = {
      ice:       pal.colour([.86, .88, .90], 4, .016),
      ocean:     pal.colour([.10, .28, .54], 5, .016),
      coast:     pal.colour([.17, .39, .62], 6, .016),
      greenland: pal.colour([.76, .80, .79], 7, .016),
      arid:      pal.colour([.66, .56, .35], 8, .016),
      tundra:    pal.colour([.46, .54, .40], 9, .016),
      tropics:   pal.colour([.19, .43, .19], 10, .016),
      temperate: pal.colour([.28, .49, .24], 11, .016),
    };
    put(out, 'china', kit.soup(at, ({poly}) => {
      const nLon = 28, nLat = 14, colsCount = nLon + 1;
      const pts: number[][] = [], uvs: number[][] = [], cols: Colour[] = [];
      const pushEarth = (lat: number, lon: number, uOverride: number | null = null) => {
        const cl = Math.cos(lat), sl = Math.sin(lat);
        const p = rotTilt([R * cl * Math.cos(lon), R * cl * Math.sin(lon), R * sl]);
        const latDeg = lat * 180 / Math.PI;
        let lonDeg = (lon * 180 / Math.PI + 70) % 360;
        if (lonDeg > 180) lonDeg -= 360;
        if (lonDeg < -180) lonDeg += 360;
        pts.push(p);
        uvs.push([uOverride ?? (lon / (2 * Math.PI)), (lat + Math.PI / 2) / Math.PI]);
        cols.push(earthPalette[earthBiome(latDeg, lonDeg)]);
      };
      // Intermediate latitude rings with duplicated seam column (i = 0..nLon, U = 0..1) so no triangle wraps across U = 0..1.
      for (let j = 1; j < nLat; j++) {
        const lat = -Math.PI / 2 + Math.PI * (j / nLat);
        for (let i = 0; i <= nLon; i++) pushEarth(lat, (2 * Math.PI * i) / nLon, i / nLon);
      }
      const ringIdx = (j: number, i: number) => (j - 1) * colsCount + i;
      const tris = [];
      for (let j = 1; j < nLat - 1; j++) {
        for (let i = 0; i < nLon; i++) {
          const a = ringIdx(j, i), b = ringIdx(j, i + 1), c = ringIdx(j + 1, i + 1), d = ringIdx(j + 1, i);
          tris.push([a, b, c], [a, c, d]);
        }
      }
      // One south-pole and one north-pole vertex per wedge with midpoint U so polar triangles keep consistent texture scale.
      for (let i = 0; i < nLon; i++) {
        const uMid = (i + .5) / nLon, lonMid = 2 * Math.PI * uMid;
        const sIdx = pts.length;
        pushEarth(-Math.PI / 2, lonMid, uMid);
        tris.push([sIdx, ringIdx(1, i + 1), ringIdx(1, i)]);
        const nIdx = pts.length;
        pushEarth(Math.PI / 2, lonMid, uMid);
        tris.push([nIdx, ringIdx(nLat - 1, i), ringIdx(nLat - 1, i + 1)]);
      }
      poly(pts, tris, cols, {uvs});
    }, {tile: STONE_TILE}));
    return out;
  },
  // An antique Victorian brass and japanned-iron compound microscope: horseshoe foot, substage gimbal mirror, black specimen stage
  // with glass slide & clips, curved brass C-arm, tilted brass optical body tube, dual knurled focusing wheels, and triple-objective nosepiece.
  microscope(kit, e, pal) {
    const at = shelfSlotFrame(kit, e, 'microscope'), out = {};
    const iron = pal.surface('iron', 0, .03, 1.0);
    const ironMid = pal.surface('iron', 1, .03, 1.45);
    const brass = pal.surface('brass', 2, .04, 1.02);
    const brassBright = pal.surface('brass', 3, .04, 1.18);
    const brassDark = pal.surface('brass', 4, .04, .76);
    const glass = pal.colour([.76, .86, .92], 5, .015);
    const mirrorCol = pal.colour([.88, .92, .95], 6, .012);
    const stain = pal.colour([.64, .22, .32], 7, .02);

    // Optical axis tilted back 11° from vertical so the eyepiece leans slightly toward +y and objectives aim cleanly at the stage slide
    const tilt = .19, u = [0, Math.sin(tilt), Math.cos(tilt)], fwd = [0, -Math.cos(tilt), Math.sin(tilt)];
    const P0 = [0, -.020, .165];
    const along = (s: number, dFwd = 0, dx = 0) => [P0[0] + dx, P0[1] + u[1] * s + fwd[1] * dFwd, P0[2] + u[2] * s + fwd[2] * dFwd];

    put(out, 'brass', kit.soup(at, ({poly, tube}) => {
      // 1. Heavy japanned-iron horseshoe base (open U pointing toward -y)
      const hsPts = [];
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI * (i / 8);
        hsPts.push([.044 * Math.cos(a), .010 + .044 * Math.sin(a), .010]);
      }
      tube([[.044, -.058, .010], ...hsPts, [-.044, -.058, .010]], .0105, iron, {sides: 5, capStart: true, capEnd: true});
      soupBox(poly, [-.024, .024], [.018, .054], [0, .024], iron, {skip: ['under'], tile: .25});

      // 2. Upright brass pillar and inclination pivot joint
      tube([[0, .036, .020], [0, .036, .092]], [.011, .010], brass, {sides: 6, capStart: false, capEnd: true});
      tube([[-.022, .036, .092], [.022, .036, .092]], [.011, .011], brassDark, {sides: 6, capStart: true, capEnd: true});

      // 3. Substage mirror stem & curved brass gimbal yoke
      tube([[0, .032, .062], [0, -.018, .050], [0, -.020, .058]], [.004, .0035, .0035], brassDark, {sides: 4, capStart: false, capEnd: true});
      tube([[-.021, -.020, .068], [-.016, -.020, .052], [0, -.020, .048], [.016, -.020, .052], [.021, -.020, .068]], .0028, brass, {sides: 4, capStart: true, capEnd: true});
      const mNorm = V.norm([0, -.70, .71]), mBack = V.add([0, -.020, .066], mNorm, -.003);
      tube([mBack, [0, -.020, .066]], [.019, .020], brass, {sides: 8, capStart: true, capEnd: false});

      // 4. Square black japanned specimen stage + brass spring slide clips + condenser collar underneath
      soupBox(poly, [-.045, .045], [-.064, .024], [.114, .122], iron, {tile: .25});
      soupBox(poly, [-.018, .018], [.020, .042], [.110, .122], ironMid, {tile: .25});
      tube([[0, -.020, .098], [0, -.020, .114]], [.016, .018], ironMid, {sides: 6, capStart: true, capEnd: false});
      for (const sx of [-1, 1]) {
        tube([[sx * .034, .006, .124], [sx * .026, -.016, .127], [sx * .018, -.022, .126]], .0018, brassBright, {sides: 3, capStart: true, capEnd: true});
      }

      // 5. Graceful curved brass C-arm sweeping behind the stage up to the body tube carrier
      const armPts = sampleSpline([
        [0, .036, .092], [0, .058, .135], [0, .054, .186], [0, .024, .225], along(.064, -.020),
      ], 2);
      tube(armPts, armPts.map((_, i) => .0105 - .002 * (i / (armPts.length - 1))), brass, {sides: 5, capStart: false, capEnd: true});

      // 6. Tilted optical brass body tube, rack housing, drawtube, and ocular eyepiece
      tube([along(.008), along(.104)], [.017, .017], brassBright, {sides: 8, capStart: true, capEnd: true});
      tube([along(.010), along(.017)], [.019, .019], brassDark, {sides: 8, capStart: true, capEnd: true});
      tube([along(.097), along(.104)], [.019, .019], brassDark, {sides: 8, capStart: true, capEnd: true});
      tube([along(.022, -.020), along(.094, -.020)], [.006, .006], brassDark, {sides: 4, capStart: true, capEnd: true});
      tube([along(.104), along(.132)], [.0125, .0125], brass, {sides: 8, capStart: false, capEnd: true});
      tube([along(.132), along(.144)], [.0145, .0175], iron, {sides: 8, capStart: true, capEnd: true});
      tube([along(.144), along(.148)], [.0180, .0175], brassBright, {sides: 8, capStart: false, capEnd: true});

      // 7. Prominent dual knurled brass coarse-focus wheels + smaller fine-focus wheels
      const cf = along(.060, -.025);
      tube([[cf[0] - .036, cf[1], cf[2]], [cf[0] + .036, cf[1], cf[2]]], .005, brassDark, {sides: 5, capStart: false, capEnd: false});
      for (const sx of [-1, 1]) {
        tube([[cf[0] + sx * .030, cf[1], cf[2]], [cf[0] + sx * .040, cf[1], cf[2]]], [.0175, .0175], brassBright, {sides: 8, capStart: true, capEnd: true});
      }
      const ff = [0, .048, .195];
      tube([[ff[0] - .022, ff[1], ff[2]], [ff[0] + .022, ff[1], ff[2]]], .0035, brassDark, {sides: 4, capStart: false, capEnd: false});
      for (const sx of [-1, 1]) {
        tube([[ff[0] + sx * .018, ff[1], ff[2]], [ff[0] + sx * .025, ff[1], ff[2]]], [.010, .010], brass, {sides: 6, capStart: true, capEnd: true});
      }

      // 8. Revolving nosepiece turret + 3 brass objective lenses
      tube([along(-.006), along(.008)], [.021, .022], ironMid, {sides: 8, capStart: true, capEnd: true});
      tube([along(-.006), along(-.028), along(-.035)], [.0068, .0060, .0042], brassBright, {sides: 6, capStart: false, capEnd: true});
      for (const [dx, dy, len] of [[-.012, -.010, .024], [.012, -.010, .019]]) {
        const base = along(-.005, 0, dx);
        const dir = V.norm([dx * 1.4, dy * 1.4 - u[1], -u[2]]);
        tube([base, V.add(base, dir, len)], [.0062, .0045], brass, {sides: 5, capStart: false, capEnd: true});
      }
    }, {tile: .25}));

    // 9. Glass components on porcelain bucket: silvered substage mirror face, glass specimen slide with stained specimen, and ocular lens
    put(out, 'china', kit.soup(at, ({poly, tube}) => {
      const mNorm = V.norm([0, -.70, .71]);
      tube([[0, -.020, .066], V.add([0, -.020, .066], mNorm, .0025)], [.0175, .0175], mirrorCol, {sides: 8, capStart: false, capEnd: true});
      soupBox(poly, [-.030, .030], [-.031, -.009], [.122, .1248], glass, {skip: ['under'], tile: STONE_TILE});
      soupBox(poly, [-.006, .006], [-.025, -.015], [.1248, .1258], stain, {skip: ['under'], tile: STONE_TILE});
      tube([along(.147), along(.1495)], [.012, .011], glass, {sides: 6, capStart: false, capEnd: true});
    }, {tile: STONE_TILE}));
    return out;
  },
  // A navigational brass sextant displayed upright on a compact walnut easel cradle: 60° brass lattice A-frame, curved graduated
  // arc limb with inlaid silvered scale, pivoting index arm with vernier clamp & micrometer drum, index & horizon mirrors,
  // colored ruby/emerald sun-filter shades, brass sighting telescope, and rear turned walnut handle.
  sextant(kit, e, pal) {
    const baseAt = shelfSlotFrame(kit, e, 'sextant'), out = {};
    const walnut = pal.walnut(0, .06, 1.05);
    const walnutDark = pal.walnut(1, .05, .82);
    const brass = pal.surface('brass', 2, .04, 1.04);
    const brassBright = pal.surface('brass', 3, .04, 1.20);
    const brassDark = pal.surface('brass', 4, .04, .76);
    const scaleSilver = pal.colour([.92, .90, .84], 5, .014);
    const mirrorCol = pal.colour([.86, .91, .95], 6, .012);
    const rubyCol = pal.colour([.68, .11, .11], 7, .02);
    const emeraldCol = pal.colour([.11, .52, .20], 8, .02);

    // 1. Compact walnut display cradle plinth resting on the shelf (z = 0..0.048)
    put(out, 'wood', kit.soup(baseAt, ({poly}) => {
      soupBox(poly, [-.074, .074], [-.040, .040], [0, .016], walnut, {skip: ['under'], tile: .35});
      soupBox(poly, [-.066, .066], [-.033, .033], [.016, .022], walnutDark, {skip: ['under'], tile: .35});
      for (const sx of [-1, 1]) {
        soupBox(poly, [sx * .050 - .009, sx * .050 + .009], [-.022, .018], [.022, .048], walnut, {skip: ['under'], tile: .35});
        soupBox(poly, [sx * .050 - .009, sx * .050 + .009], [-.026, -.016], [.040, .055], walnutDark, {skip: ['under'], tile: .35});
      }
    }, {tile: .35}));

    // Tilted sextant plane (leans gently back 11° so the ornate brass face looks slightly upward into the room)
    const sexAt = kit.moved(baseAt, [0, -.004, .038], {tilt: -.19});
    const apexZ = .192, R = .190, Rin = .172, halfAng = 30 * Math.PI / 180;
    const scaleHalf = halfAng - 2 * Math.PI / 180;
    const arcPt = (r: number, a: number, y = 0) => [r * Math.sin(a), y, apexZ - r * Math.cos(a)];
    const idxAng = 14 * Math.PI / 180;

    // 2. Rear turned walnut handle mounted behind the brass frame
    put(out, 'wood', kit.soup(sexAt, ({tube}) => {
      tube([[0, .034, .068], [0, .038, .102], [0, .034, .136]], [.009, .012, .009], walnutDark, {sides: 6, capStart: true, capEnd: true});
    }, {tile: .3}));

    // 3. Brass lattice A-frame, curved graduated limb, index arm, vernier clamp, mirror housings, and sighting telescope
    put(out, 'brass', kit.soup(sexAt, ({poly, tube}) => {
      // Curved 60° brass arc limb (sweeping −30° to +30° around bottom of sector, shared-vertex strip)
      const nArc = 12, outer = [], inner = [];
      for (let i = 0; i <= nArc; i++) {
        const a = -halfAng + (2 * halfAng * i) / nArc;
        outer.push(arcPt(R, a, 0));
        inner.push(arcPt(Rin, a, 0));
      }
      soupArcBand(poly, inner, outer, -.0045, .0045, brass, {tile: .25});

      // Outer radial brass A-frame arms + concentric mid-arc brace + interior triangular lattice struts
      const apex = [0, 0, apexZ];
      for (const sgn of [-1, 1]) {
        tube([apex, arcPt(R - .004, sgn * halfAng)], [.0055, .0055], brass, {sides: 5, capStart: true, capEnd: true});
      }
      const midBrace = [];
      for (let i = 0; i <= 10; i++) midBrace.push(arcPt(.116, -halfAng + (2 * halfAng * i) / 10));
      tube(midBrace, .0042, brass, {sides: 5, capStart: false, capEnd: false});
      for (const sgn of [-1, 1]) {
        const aIn = sgn * halfAng * .4;
        tube([apex, arcPt(.116, aIn)], .0038, brassDark, {sides: 4, capStart: false, capEnd: false});
        tube([arcPt(.116, aIn), arcPt(Rin + .004, sgn * halfAng * .7)], .0036, brassDark, {sides: 4, capStart: false, capEnd: false});
        tube([arcPt(.116, aIn), arcPt(Rin + .004, 0)], .0036, brassDark, {sides: 4, capStart: false, capEnd: false});
      }
      for (const hz of [.074, .130]) tube([[0, .004, hz], [0, .034, hz]], .0035, brassDark, {sides: 4, capStart: false, capEnd: false});

      // Central apex brass pivot hub
      tube([[0, -.011, apexZ], [0, .009, apexZ]], [.018, .018], brassBright, {sides: 8, capStart: true, capEnd: true});

      // Pivoting brass index arm sweeping down across the graduated limb at +14° + vernier clamp shoe & micrometer drum
      const idxDir = [Math.sin(idxAng), 0, -Math.cos(idxAng)];
      const idxPerp = [Math.cos(idxAng), 0, Math.sin(idxAng)];
      tube([[0, -.009, apexZ], arcPt(R + .012, idxAng, -.009)], [.0085, .0065], brassBright, {sides: 5, capStart: false, capEnd: true});
      const clampCenter = arcPt(R + .006, idxAng, -.008);
      const cL = V.add(clampCenter, idxPerp, -.016), cR = V.add(clampCenter, idxPerp, .016);
      tube([cL, cR], [.007, .007], brassDark, {sides: 5, capStart: true, capEnd: true});
      tube([cR, V.add(cR, idxPerp, .014)], [.0055, .0055], brassBright, {sides: 6, capStart: false, capEnd: true});
      tube([clampCenter, V.add(clampCenter, idxDir, .016)], [.0035, .003], brass, {sides: 4, capStart: false, capEnd: true});

      // Index & horizon mirror brass housings
      soupBox(poly, [-.015, .015], [-.027, -.011], [apexZ - .011, apexZ + .013], brassDark, {tile: .25});
      const hm = arcPt(.092, -halfAng, -.016);
      soupBox(poly, [hm[0] - .011, hm[0] + .011], [-.025, -.005], [hm[2] - .011, hm[2] + .011], brassDark, {tile: .25});

      // Brass rims for the 3 colored sun-filter shade discs between index & horizon mirrors
      for (const [k, t] of [[0, .36], [1, .50], [2, .64]]) {
        const sp = [hm[0] * t - .004, -.016, apexZ + (hm[2] - apexZ) * t];
        tube([[sp[0] - .004, sp[1], sp[2]], [sp[0] + .004, sp[1], sp[2]]], .0085, k % 2 ? brass : brassDark, {sides: 6, capStart: true, capEnd: true});
        tube([[sp[0], -.004, sp[2]], [sp[0], sp[1], sp[2]]], .002, brassDark, {sides: 3, capStart: false, capEnd: false});
      }

      // Brass sighting telescope mounted in a collar on the right radial arm, aiming across toward the horizon mirror
      const tc = arcPt(.094, halfAng, -.016);
      const tAxis = V.norm(V.sub(hm, tc));
      const eyeEnd = V.add(tc, tAxis, -.050), objEnd = V.add(tc, tAxis, .054);
      tube([[tc[0], -.004, tc[2]], tc], .0045, brassDark, {sides: 5, capStart: false, capEnd: false});
      tube([V.add(tc, tAxis, -.006), V.add(tc, tAxis, .006)], .014, brassDark, {sides: 8, capStart: true, capEnd: true});
      tube([eyeEnd, V.add(tc, tAxis, -.026), objEnd], [.0075, .0105, .0125], brassBright, {sides: 8, capStart: true, capEnd: true});
      tube([objEnd, V.add(objEnd, tAxis, .008)], [.0125, .0140], brassDark, {sides: 8, capStart: false, capEnd: true});
    }, {tile: .25}));

    // 4. Porcelain/glass accents: inlaid silvered degree scale arc (front face only, inset from halfAng), reflective index & horizon mirrors, ruby/emerald sun-filter discs, and telescope lens
    put(out, 'china', kit.soup(sexAt, ({poly, tube}) => {
      const nArc = 12, sOuter = [], sInner = [];
      for (let i = 0; i <= nArc; i++) {
        const a = -scaleHalf + (2 * scaleHalf * i) / nArc;
        sOuter.push(arcPt(R - .003, a, 0));
        sInner.push(arcPt(Rin + .004, a, 0));
      }
      soupArcBand(poly, sInner, sOuter, -.0062, -.0045, scaleSilver, {frontOnly: true, tile: STONE_TILE});

      soupBox(poly, [-.012, .012], [-.0285, -.0265], [apexZ - .008, apexZ + .010], mirrorCol, {skip: ['back'], tile: STONE_TILE});
      const hm = arcPt(.092, -halfAng, -.016);
      soupBox(poly, [hm[0] - .008, hm[0] + .008], [-.0262, -.0245], [hm[2] - .008, hm[2] + .008], mirrorCol, {skip: ['back'], tile: STONE_TILE});

      for (const [, t, col] of [[0, .36, rubyCol], [1, .50, emeraldCol], [2, .64, rubyCol]] as const) {
        const sp = [hm[0] * t - .004, -.016, apexZ + (hm[2] - apexZ) * t];
        tube([[sp[0] - .005, sp[1], sp[2]], [sp[0] + .005, sp[1], sp[2]]], .0068, col, {sides: 6, capStart: true, capEnd: true});
      }
      const tc = arcPt(.094, halfAng, -.016);
      const tAxis = V.norm(V.sub(hm, tc));
      const lens = V.add(tc, tAxis, .060);
      tube([lens, V.add(lens, tAxis, .003)], [.0105, .0105], mirrorCol, {sides: 6, capStart: false, capEnd: true});
    }, {tile: STONE_TILE}));
    return out;
  },
  // A craftsman museum display pedestal: stepped walnut plinth, four-sided recessed gallery column, engraved brass plaque,
  // brass capital molding band, overhanging display deck, and a deep maritime-green velvet top pad.
  pedestal(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const walnut = pal.walnut(0, .05, 1.05);
    const body = pal.darkOak(1, .06, .88);
    const stile = pal.darkOak(2, .05, .96);
    const recess = pal.walnut(3, .05, .74);
    const brass = pal.surface('brass', 4, .04, 1.06);
    const brassDark = pal.surface('brass', 5, .04, .78);
    const velvet = pal.colour([.09, .24, .17], 6, .04);
    const sx0 = hx - .105, sy0 = hy - .082; // gallery column half-extents inside overhanging plinth & top deck
    const zBase = h * .118, zCap = h * .882;

    // 1. Stepped walnut & dark-oak plinth base, paneled shaft, molded capital, and overhanging top deck
    put(out, 'wood', [
      // lower plinth, cove step, and base fillet
      ...kit.box(at, [-hx + .005, hx - .005], [-hy + .005, hy - .005], [0, h * .055], walnut, {skip: ['under'], broken: .003, seed: pal.seed}),
      ...kit.box(at, [-hx + .040, hx - .040], [-hy + .035, hy - .035], [h * .055, h * .095], body, {skip: ['under'], broken: .003, seed: pal.seed + 1}),
      ...kit.box(at, [-hx + .072, hx - .072], [-hy + .058, hy - .058], [h * .095, zBase], walnut, {skip: ['under'], broken: .002, seed: pal.seed + 2}),
      // main rectangular gallery shaft
      ...kit.box(at, [-sx0, sx0], [-sy0, sy0], [zBase, zCap], body, {skip: ['under', 'top'], broken: 0}),
      // molded necking collar, flared frieze, and overhanging top slab
      ...kit.box(at, [-hx + .070, hx - .070], [-hy + .056, hy - .056], [zCap, h * .918], walnut, {tuck: ['under'], broken: .002, seed: pal.seed + 3}),
      ...kit.box(at, [-hx + .034, hx - .034], [-hy + .030, hy - .030], [h * .930, h * .962], body, {tuck: ['under'], broken: .002, seed: pal.seed + 4}),
      ...kit.box(at, [-hx, hx], [-hy, hy], [h * .962, h - .002], walnut, {tuck: ['under'], broken: .003, seed: pal.seed + 5}),
    ]);

    // Proud corner stiles, top/bottom rails, and recessed dark vertical panels on all four shaft faces in one soup
    put(out, 'wood', kit.soup(at, ({poly}) => {
      const z0 = zBase, z1 = zCap, rz = .040, sw = .032;
      // front (-y) and back (+y) faces
      for (const sy of [-1, 1]) {
        const yIn = sy * sy0, yOut = sy * (sy0 + .007);
        const ys = sy < 0 ? [yOut, yIn] : [yIn, yOut];
        const yRec = sy < 0 ? [yIn - .0015, yIn] : [yIn, yIn + .0015];
        soupBox(poly, [-sx0, -sx0 + sw], ys, [z0, z1], stile, {skip: [sy < 0 ? 'back' : 'front'], tile: .45});
        soupBox(poly, [sx0 - sw, sx0], ys, [z0, z1], stile, {skip: [sy < 0 ? 'back' : 'front'], tile: .45});
        soupBox(poly, [-sx0 + sw, sx0 - sw], ys, [z0, z0 + rz], stile, {skip: [sy < 0 ? 'back' : 'front'], tile: .45});
        soupBox(poly, [-sx0 + sw, sx0 - sw], ys, [z1 - rz, z1], stile, {skip: [sy < 0 ? 'back' : 'front'], tile: .45});
        soupBox(poly, [-sx0 + sw, sx0 - sw], yRec, [z0 + rz, z1 - rz], recess, {skip: ['under', 'top', 'left', 'right', sy < 0 ? 'back' : 'front'], tile: .45});
      }
      // left (-x) and right (+x) faces
      for (const sx of [-1, 1]) {
        const xIn = sx * sx0, xOut = sx * (sx0 + .007);
        const xs = sx < 0 ? [xOut, xIn] : [xIn, xOut];
        const xRec = sx < 0 ? [xIn - .0015, xIn] : [xIn, xIn + .0015];
        soupBox(poly, xs, [-sy0, -sy0 + sw], [z0, z1], stile, {skip: [sx < 0 ? 'right' : 'left'], tile: .45});
        soupBox(poly, xs, [sy0 - sw, sy0], [z0, z1], stile, {skip: [sx < 0 ? 'right' : 'left'], tile: .45});
        soupBox(poly, xs, [-sy0 + sw, sy0 - sw], [z0, z0 + rz], stile, {skip: [sx < 0 ? 'right' : 'left'], tile: .45});
        soupBox(poly, xs, [-sy0 + sw, sy0 - sw], [z1 - rz, z1], stile, {skip: [sx < 0 ? 'right' : 'left'], tile: .45});
        soupBox(poly, xRec, [-sy0 + sw, sy0 - sw], [z0 + rz, z1 - rz], recess, {skip: ['under', 'top', 'front', 'back', sx < 0 ? 'right' : 'left'], tile: .45});
      }
    }, {tile: .45}));

    // 2. Gleaming brass capital fillet band + engraved front exhibition nameplate with four corner studs
    put(out, 'brass', kit.soup(at, ({poly, tube}) => {
      soupBox(poly, [-hx + .064, hx - .064], [-hy + .051, hy - .051], [h * .918, h * .930], brass, {tile: .25});
      const py = -sy0 - .001, pz0 = h * .768, pz1 = h * .816, pzm = (pz0 + pz1) / 2;
      soupBox(poly, [-.090, .090], [py - .006, py], [pz0, pz1], brass, {skip: ['back'], tile: .20});
      soupBox(poly, [-.082, .082], [py - .0075, py - .0058], [pz0 + .007, pz1 - .007], brassDark, {skip: ['back'], tile: .20});
      if (e.id==='sky-pedestal') {
        // Single-stroke raised lettering on the existing brass plate.
        // Digits are points in a 3 by 3 grid, numbered from top left.
        const letters: Record<string, string> ={C:'2068',E:'2068/34',L:'068',S:'203586',T:'02/17',I:'02/17/68',A:'6028/35'};
        const enamel=pal.colour([.039,.021,.013],23,.01);
        for(const [i,c] of Array.from('CELESTIAL').entries()) for(const line of letters[c].split('/')) {
          const at=(k: number)=>[(i-4)*.015+(k%3-1)*.0049,py-.0084,pzm+(1-Math.floor(k/3))*.009];
          for(let j=1;j<line.length;j++) {
            const [x,y,z]=at(+line[j-1]),[u,,v]=at(+line[j]);
            const scale=.001/Math.hypot(u-x,v-z),dx=(v-z)*scale,dz=(x-u)*scale;
            poly([[x-dx,y,z-dz],[u-dx,y,v-dz],[u+dx,y,v+dz],[x+dx,y,z+dz]],[[0,1,2],[0,2,3]],enamel,{nHint:[0,-1,0]});
          }
        }
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const px = sx * .076, pz = pzm + sz * .017;
        tube([[px, py - .006, pz], [px, py - .0095, pz]], [.0024, .0018], brass, {sides: 5, capStart: false, capEnd: true});
      }
    }, {tile: .25}));

    // 3. Maritime-green velvet display pad flush on the pedestal top deck
    put(out, 'cloth', kit.board(at, [-hx + .035, hx - .035], [-hy + .035, hy - .035], [h - .002, h + .001], velvet, {skip: ['under'], tile: .35}));
    return out;
  }
};
