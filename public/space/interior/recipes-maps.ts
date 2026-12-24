import {required} from '../../../shared/guards.ts';
import type {Recipes, Colour} from './model.ts';
import {EXPLORER_UV, atlasQuad, earthBiome, ringLoop, soupBox} from './furniture-details.ts';
import {KINDS} from '../../../shared/furniture.ts';
import {STONE_TILE, halves, put} from './furniture-materials.ts';

export const mapsRecipes: Recipes = {
  // ── Explorer's Observatory (`sky-room`) recipes ──
  // Dark walnut explorer's chart & specimen table: tapered square legs, H-stretcher, beaded apron, two shallow front map drawers with brass cup pulls, and molded overhanging top.
  'chart-table'(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const walnut = pal.walnut(0, .05, 1.04);
    const oakDark = pal.darkOak(1, .05, .86);
    const drawerFace = pal.darkOak(2, .05, .96);
    const brass = pal.surface('brass', 3, .04, 1.06);
    const topZ0 = h - .034, aprZ0 = h - .150, legInX = hx - .075, legInY = hy - .065;
    put(out, 'wood', kit.soup(at, ({poly}) => {
      // Overhanging molded tabletop + sub-bevel
      soupBox(poly, [-hx, hx], [-hy, hy], [topZ0, h], walnut, {tile: .55});
      soupBox(poly, [-hx + .022, hx - .022], [-hy + .020, hy - .020], [topZ0 - .014, topZ0], oakDark, {skip: ['top'], tile: .55});
      // Apron carcass
      soupBox(poly, [-legInX - .022, legInX + .022], [-legInY - .012, legInY + .012], [aprZ0, topZ0 - .014], oakDark, {skip: ['top'], tile: .50});
      // Two wide front map drawer faces proud by 8 mm
      for (const [x0, x1] of [[-legInX + .025, -.018], [.018, legInX - .025]]) {
        soupBox(poly, [x0, x1], [-legInY - .020, -legInY - .012], [aprZ0 + .016, topZ0 - .028], drawerFace, {skip: ['back'], tile: .45});
      }
      // Four tapered walnut legs
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const lx = sx * legInX, ly = sy * legInY;
        soupBox(poly, [lx - .026, lx + .026], [ly - .026, ly + .026], [0, aprZ0 + .01], walnut, {skip: ['under', 'top'], tile: .55});
      }
      // Side rails & central lower stretcher bar
      for (const sx of [-1, 1]) {
        soupBox(poly, [sx * legInX - .016, sx * legInX + .016], [-legInY + .02, legInY - .02], [.16, .195], oakDark, {tile: .50});
      }
      soupBox(poly, [-legInX + .015, legInX - .015], [-.022, .022], [.165, .192], oakDark, {tile: .50});
    }, {tile: .55}));
    put(out, 'brass', kit.soup(at, ({poly, tube}) => {
      // Brass cup pulls & keyhole escutcheons on both drawers
      for (const cx of [-legInX * .5, legInX * .5]) {
        soupBox(poly, [cx - .042, cx + .042], [-legInY - .030, -legInY - .020], [aprZ0 + .046, aprZ0 + .068], brass, {skip: ['back'], tile: .20});
        for (const dx of [-.14, .14]) {
          tube([[cx + dx, -legInY - .020, aprZ0 + .057], [cx + dx, -legInY - .026, aprZ0 + .057]], [.005, .0035], brass, {sides: 5, capStart: false, capEnd: true});
        }
      }
    }, {tile: .20}));
    return out;
  },
  // Naturalist's flat-drawer map chest: mahogany plinth, beveled slab top, six stacked flat chart drawers with brass card holders and dual cup pulls.
  'map-chest'(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const walnut = pal.walnut(0, .05, 1.04);
    const body = pal.darkOak(1, .05, .86);
    const drawer = pal.darkOak(2, .05, .98);
    const brass = pal.surface('brass', 3, .04, 1.08);
    const brassDark = pal.surface('brass', 4, .04, .76);
    const zPlinth = .065, zTop0 = h - .034, innerX = hx - .024, innerY = hy - .016;
    put(out, 'wood', kit.soup(at, ({poly}) => {
      soupBox(poly, [-hx + .006, hx - .006], [-hy + .006, hy - .006], [0, zPlinth], walnut, {skip: ['under'], tile: .55});
      soupBox(poly, [-innerX, innerX], [-innerY, innerY], [zPlinth, zTop0], body, {skip: ['under', 'top'], tile: .55});
      soupBox(poly, [-hx, hx], [-hy, hy], [zTop0, h], walnut, {tile: .55});
      // 6 stacked flat chart drawers proud on front (-y)
      const nD = 6, span = zTop0 - zPlinth - .028, step = span / nD;
      for (let i = 0; i < nD; i++) {
        const dz0 = zPlinth + .016 + i * step, dz1 = dz0 + step - .011;
        soupBox(poly, [-innerX + .032, innerX - .032], [-innerY - .012, -innerY], [dz0, dz1], drawer, {skip: ['back'], tile: .45});
      }
    }, {tile: .55}));
    put(out, 'brass', kit.soup(at, ({poly, tube}) => {
      const nD = 6, span = zTop0 - zPlinth - .028, step = span / nD;
      for (let i = 0; i < nD; i++) {
        const zm = zPlinth + .016 + (i + .5) * step - .005;
        // Center brass index label frame
        soupBox(poly, [-.036, .036], [-innerY - .017, -innerY - .012], [zm - .014, zm + .014], brass, {skip: ['back'], tile: .20});
        soupBox(poly, [-.027, .027], [-innerY - .018, -innerY - .0165], [zm - .008, zm + .008], brassDark, {skip: ['back'], tile: .20});
        // Paired left & right brass cup pulls
        for (const sx of [-1, 1]) {
          const px = sx * (innerX * .54);
          soupBox(poly, [px - .038, px + .038], [-innerY - .024, -innerY - .012], [zm - .010, zm + .010], brass, {skip: ['back'], tile: .20});
        }
      }
    }, {tile: .20}));
    return out;
  },
  // Turned walnut circular map-scroll stand holding five rolled parchment charts and a brass-tipped wooden walking stick.
  'map-rack'(kit, e, pal) {
    const h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const walnut = pal.walnut(0, .05, 1.05);
    const oak = pal.oak(1, .06, .88);
    const parchment = pal.colour([.88, .82, .68], 2, .05);
    const parchDark = pal.colour([.64, .56, .42], 3, .05);
    const brass = pal.surface('brass', 4, .04, 1.06);
    const R = .165, topZ = .62;
    put(out, 'wood', [
      ...kit.turned(at, [0, 0], [[0, 0], [.175, 0], [.175, .024], [.145, .048], [.160, .068], [.160, .082], [0, .082]], walnut, {segments: 10, swapUv: true}),
      ...kit.soup(at, ({tube}) => {
        // 4 turned vertical spindles + upper wooden collar ring
        for (let k = 0; k < 4; k++) {
          const a = Math.PI / 4 + k * Math.PI / 2, rx = R * .88 * Math.cos(a), ry = R * .88 * Math.sin(a);
          tube([[rx, ry, .078], [rx, ry, topZ]], [.012, .011], walnut, {sides: 5, capStart: false, capEnd: true});
        }
        tube(ringLoop(12, a => [R * .88 * Math.cos(a), R * .88 * Math.sin(a), topZ]), .014, walnut, {sides: 4, capStart: false, capEnd: false});
        // Carved wooden expedition walking stick / crook leaning inside the stand
        tube([[.05, .05, .08], [.11, .02, .94], [.14, .01, 1.01], [.18, .01, 1.035], [.20, .01, .995]], [.011, .012, .0125, .012, .010], oak, {sides: 5, capStart: true, capEnd: true});
      }, {tile: .35}),
    ]);
    put(out, 'brass', kit.soup(at, ({tube}) => {
      tube(ringLoop(12, a => [R * .93 * Math.cos(a), R * .93 * Math.sin(a), .36]), .007, brass, {sides: 4, capStart: false, capEnd: false});
      tube([[.05, .05, .08], [.058, .046, .16]], .012, brass, {sides: 5, capStart: true, capEnd: false});
    }, {tile: .20}));
    put(out, 'cloth', kit.soup(at, ({tube}) => {
      // 5 rolled parchment map scrolls of varied heights & gentle leans
      const scrolls = [
        [[-.05, -.04, .08], [-.09, -.08, .88], .028],
        [[.02, -.05, .08], [.03, -.09, .78], .025],
        [[-.06, .04, .08], [-.10, .07, .96], .030],
        [[.00, .02, .08], [-.01, .03, .84], .024],
        [[-.01, -.01, .08], [.06, -.05, .72], .022],
      ] as const;
      for (const [p0, p1, r] of scrolls) {
        tube([p0, p1], [r, r * .98], parchment, {sides: 6, capStart: false, capEnd: false});
        const tip = [p1[0], p1[1], Math.min(h - .02, p1[2] + .002)];
        tube([[p1[0] - (p1[0] - p0[0]) * .04, p1[1] - (p1[1] - p0[1]) * .04, p1[2] - .02], tip], [r * .62, r * .60], parchDark, {sides: 5, capStart: false, capEnd: true});
      }
    }, {tile: .30}));
    return out;
  },
  // Classic free-standing mahogany library floor globe: four splayed legs, X-stretcher with brass compass finial, walnut horizon ring, full brass meridian ring tilted 23.5°, and 40 cm antique parchment-and-cerulean Earth sphere.
  'floor-globe'(kit, e, pal) {
    const at = kit.placed(e), out = {};
    const walnut = pal.walnut(0, .05, 1.05);
    const mahog = pal.darkOak(1, .05, .92);
    const brass = pal.surface('brass', 2, .04, 1.08);
    const brassDark = pal.surface('brass', 3, .04, .78);
    const R = .205, Rm = .224, Rh = .262, cz = required(KINDS[e.kind].equator, 'globe equator'), zHoriz = cz;
    const tilt = 23.5 * Math.PI / 180, ct = Math.cos(tilt), st = Math.sin(tilt);
    const rotTilt = ([x, y, z]: readonly number[]) => [x * ct + z * st, y, cz - x * st + z * ct];

    put(out, 'wood', kit.soup(at, ({poly, tube}) => {
      // Four gracefully splayed mahogany legs from floor to horizon ring
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + k * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
        tube([[.235 * ca, .235 * sa, 0], [.205 * ca, .205 * sa, .36], [.245 * ca, .245 * sa, zHoriz - .015]], [.016, .021, .018], mahog, {sides: 7, capStart: true, capEnd: true});
      }
      // Cross-stretcher & central compass shelf disc at z = 0.34
      for (const a of [Math.PI / 4, -Math.PI / 4]) {
        const ca = Math.cos(a), sa = Math.sin(a);
        tube([[-.20 * ca, -.20 * sa, .34], [.20 * ca, .20 * sa, .34]], .013, walnut, {sides: 6, capStart: false, capEnd: false});
      }
      tube([[0, 0, .325], [0, 0, .355]], [.078, .078], walnut, {sides: 12, capStart: true, capEnd: true});
      // Broad circular mahogany horizon ring encircling the equator
      const segs = 16, pts = [], tris = [];
      const rIn = Rh - .036, rOut = Rh, z0 = zHoriz - .018, z1 = zHoriz + .018;
      for (let i = 0; i <= segs; i++) {
        const a = 2 * Math.PI * i / segs, ca = Math.cos(a), sa = Math.sin(a);
        pts.push([rIn * ca, rIn * sa, z1], [rOut * ca, rOut * sa, z1], [rOut * ca, rOut * sa, z0], [rIn * ca, rIn * sa, z0]);
      }
      for (let i = 0; i < segs; i++) {
        const b = i * 4, n = (i + 1) * 4;
        tris.push([b, b + 1, n + 1], [b, n + 1, n], [b + 1, b + 2, n + 2], [b + 1, n + 2, n + 1],
          [b + 2, b + 3, n + 3], [b + 2, n + 3, n + 2], [b + 3, b, n], [b + 3, n, n + 3]);
      }
      poly(pts, tris, mahog);
    }, {tile: .40}));

    put(out, 'brass', kit.soup(at, ({tube}) => {
      // Full brass meridian ring + polar axis pins + lower meridian cradle + stretcher compass medallion
      tube(ringLoop(18, a => rotTilt([Rm * Math.cos(a), 0, Rm * Math.sin(a)])), .008, brass, {sides: 4, capStart: false, capEnd: false});
      tube([rotTilt([0, 0, -Rm - .006]), rotTilt([0, 0, -R + .005])], .0045, brassDark, {sides: 4, capStart: true, capEnd: false});
      tube([rotTilt([0, 0, R - .005]), rotTilt([0, 0, Rm + .018])], [.0045, .006], brass, {sides: 4, capStart: false, capEnd: true});
      // Meridian support post from stretcher to bottom of brass meridian
      tube([[0, 0, .355], [0, 0, cz - Rm + .005]], [.020, .011], brassDark, {sides: 6, capStart: false, capEnd: true});
      // Outer horizon brass rim accent
      tube(ringLoop(16, a => [(Rh + .003) * Math.cos(a), (Rh + .003) * Math.sin(a), zHoriz]), .0045, brass, {sides: 4, capStart: false, capEnd: false});
      // Brass compass finial cap on lower shelf
      tube([[0, 0, .355], [0, 0, .368]], [.052, .048], brass, {sides: 8, capStart: false, capEnd: true});
    }, {tile: .25}));

    // Antique warm parchment & cerulean lacquered Earth sphere (reuses earthBiome, distinct antique palette from study's bright modern globe)
    const antiqueEarth = {
      ice:       pal.colour([.88, .85, .76], 4, .016),
      ocean:     pal.colour([.20, .38, .48], 5, .016),
      coast:     pal.colour([.34, .52, .56], 6, .016),
      greenland: pal.colour([.78, .73, .58], 7, .016),
      arid:      pal.colour([.74, .62, .40], 8, .016),
      tundra:    pal.colour([.62, .58, .42], 9, .016),
      tropics:   pal.colour([.46, .52, .34], 10, .016),
      temperate: pal.colour([.60, .56, .38], 11, .016),
    };
    put(out, 'china', kit.soup(at, ({poly}) => {
      const nLon = 20, nLat = 10, colsCount = nLon + 1;
      const pts: number[][] = [], uvs: number[][] = [], cols: Colour[] = [];
      const pushEarth = (lat: number, lon: number, uOverride: number | null = null) => {
        const cl = Math.cos(lat), sl = Math.sin(lat);
        const p = rotTilt([R * cl * Math.cos(lon), R * cl * Math.sin(lon), R * sl]);
        const latDeg = lat * 180 / Math.PI;
        let lonDeg = (lon * 180 / Math.PI + 110) % 360;
        if (lonDeg > 180) lonDeg -= 360;
        if (lonDeg < -180) lonDeg += 360;
        pts.push(p);
        uvs.push([uOverride ?? (lon / (2 * Math.PI)), (lat + Math.PI / 2) / Math.PI]);
        cols.push(antiqueEarth[earthBiome(latDeg, lonDeg)]);
      };
      for (let j = 1; j < nLat; j++) {
        const lat = -Math.PI / 2 + Math.PI * (j / nLat);
        for (let i = 0; i <= nLon; i++) pushEarth(lat, (2 * Math.PI * i) / nLon, i / nLon);
      }
      const ringIdx = (j: number, i: number) => (j - 1) * colsCount + i, tris = [];
      for (let j = 1; j < nLat - 1; j++) {
        for (let i = 0; i < nLon; i++) {
          const a = ringIdx(j, i), b = ringIdx(j, i + 1), c = ringIdx(j + 1, i + 1), d = ringIdx(j + 1, i);
          tris.push([a, b, c], [a, c, d]);
        }
      }
      for (let i = 0; i < nLon; i++) {
        const uMid = (i + .5) / nLon, lonMid = 2 * Math.PI * uMid;
        const sIdx = pts.length; pushEarth(-Math.PI / 2, lonMid, uMid); tris.push([sIdx, ringIdx(1, i + 1), ringIdx(1, i)]);
        const nIdx = pts.length; pushEarth(Math.PI / 2, lonMid, uMid); tris.push([nIdx, ringIdx(nLat - 1, i), ringIdx(nLat - 1, i + 1)]);
      }
      poly(pts, tris, cols, {uvs});
    }, {tile: STONE_TILE}));
    return out;
  },
  // Compact turned walnut three-legged stargazer's observation stool with brass foot-ring stretcher.
  'observation-stool'(kit, e, pal) {
    const h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const walnut = pal.walnut(0, .05, 1.06);
    const oakDark = pal.darkOak(1, .05, .90);
    const brass = pal.surface('brass', 2, .04, 1.04);
    put(out, 'wood', [
      ...kit.turned(at, [0, 0], [[0, h - .034], [.145, h - .034], [.176, h - .022], [.176, h - .005], [.162, h], [0, h]], walnut, {segments: 14, swapUv: true}),
      ...kit.soup(at, ({tube}) => {
        for (let k = 0; k < 3; k++) {
          const a = k * 2 * Math.PI / 3 + .3, ca = Math.cos(a), sa = Math.sin(a);
          tube([[.155 * ca, .155 * sa, 0], [.108 * ca, .108 * sa, h - .028]], [.015, .021], oakDark, {sides: 7, capStart: true, capEnd: false});
        }
      }, {tile: .35}),
    ]);
    put(out, 'brass', kit.soup(at, ({tube}) => {
      tube(ringLoop(14, a => [.135 * Math.cos(a), .135 * Math.sin(a), .19]), .007, brass, {sides: 5, capStart: false, capEnd: false});
    }, {tile: .20}));
    return out;
  },
  // Vintage brass-bound leather-and-timber expedition steamer trunk with raised saddle straps, corner clasps, side handles, and brass lock plate.
  'explorer-trunk'(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const leather = pal.colour([.34, .21, .11], 0, .06);
    const strap = pal.walnut(1, .05, .86);
    const trimWood = pal.darkOak(2, .05, .84);
    const brass = pal.surface('brass', 3, .04, 1.08);
    const brassDark = pal.surface('brass', 4, .04, .76);
    const zLid = h * .76;
    put(out, 'wood', kit.soup(at, ({poly}) => {
      // Main steamer chest carcass & slightly overhanging flat-domed lid
      soupBox(poly, [-hx + .012, hx - .012], [-hy + .012, hy - .012], [.018, zLid], leather, {skip: ['under'], tile: .45});
      soupBox(poly, [-hx + .008, hx - .008], [-hy + .008, hy - .008], [zLid, h - .010], leather, {tile: .45});
      soupBox(poly, [-hx + .026, hx - .026], [-hy + .022, hy - .022], [h - .010, h], trimWood, {skip: ['under'], tile: .45});
      // Base hardwood runners
      for (const sy of [-1, 1]) {
        soupBox(poly, [-hx + .02, hx - .02], [sy * (hy - .042) - .022, sy * (hy - .042) + .022], [0, .020], strap, {skip: ['under'], tile: .45});
      }
      // Two raised leather cinch straps wrapping front, top, and back
      for (const sx of [-1, 1]) {
        const x0 = sx * hx * .52 - .026, x1 = sx * hx * .52 + .026;
        soupBox(poly, [x0, x1], [-hy - .002, -hy + .012], [.025, h - .006], strap, {skip: ['back'], tile: .35});
        soupBox(poly, [x0, x1], [hy - .012, hy + .002], [.025, h - .006], strap, {skip: ['front'], tile: .35});
        soupBox(poly, [x0, x1], [-hy + .006, hy - .006], [h - .005, h + .004], strap, {skip: ['under'], tile: .35});
      }
    }, {tile: .45}));
    put(out, 'brass', kit.soup(at, ({poly, tube}) => {
      // Brass lid-seam valance band & 8 brass corner protector guards
      soupBox(poly, [-hx + .004, hx - .004], [-hy + .004, hy - .004], [zLid - .012, zLid + .012], brassDark, {skip: ['under', 'top'], tile: .25});
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        for (const [z0, z1] of [[.016, .082], [h - .072, h - .006]]) {
          soupBox(poly, [sx > 0 ? hx - .055 : -hx + .002, sx > 0 ? hx - .002 : -hx + .055],
            [sy > 0 ? hy - .055 : -hy + .002, sy > 0 ? hy - .002 : -hy + .055], [z0, z1], brass, {tile: .20});
        }
      }
      // Central brass lock plate, hasp & strap buckles on front (-y)
      soupBox(poly, [-.052, .052], [-hy - .004, -hy + .008], [zLid - .062, zLid + .044], brass, {skip: ['back'], tile: .20});
      soupBox(poly, [-.018, .018], [-hy - .010, -hy - .003], [zLid - .030, zLid + .022], brassDark, {skip: ['back'], tile: .20});
      for (const sx of [-1, 1]) {
        const bx = sx * hx * .52;
        soupBox(poly, [bx - .032, bx + .032], [-hy - .008, -hy], [zLid - .022, zLid + .022], brass, {skip: ['back'], tile: .20});
        // Brass end carrying handles
        const ex = sx * (hx - .006);
        tube([[ex, -.075, h * .48], [ex + sx * .020, -.068, h * .44], [ex + sx * .020, .068, h * .44], [ex, .075, h * .48]], .006, brass, {sides: 4, capStart: true, capEnd: true});
      }
    }, {tile: .25}));
    return out;
  },
  // Sculptural brass celestial armillary sphere on a turned walnut stand (resting on the left end of the chart table).
  armillary(kit, e, pal) {
    const at = kit.moved(kit.placed(e), e.parent?.kind === 'chart-table' ? [-.54, -.02, 0] : [0, 0, 0], {turn: .35}), out = {};
    const walnut = pal.walnut(0, .05, 1.05);
    const brass = pal.surface('brass', 1, .04, 1.10);
    const brassBright = pal.surface('brass', 2, .04, 1.24);
    const brassDark = pal.surface('brass', 3, .04, .78);
    const R = .142, cz = .272, tilt = .41, ct = Math.cos(tilt), st = Math.sin(tilt);
    const tiltP = ([x, y, z]: readonly number[]) => [x * ct + z * st, y, cz - x * st + z * ct];

    put(out, 'wood', kit.turned(at, [0, 0], [
      [0, 0], [.082, 0], [.082, .014], [.066, .026], [.032, .040], [.020, .076], [.030, .100], [.026, .112], [0, .112],
    ], walnut, {segments: 10, swapUv: true}));
    put(out, 'brass', kit.soup(at, ({tube}) => {
      // Pedestal neck & outer vertical meridian ring
      tube([[0, 0, .110], [0, 0, cz - R + .004]], [.018, .009], brassDark, {sides: 6, capStart: false, capEnd: true});
      tube(ringLoop(16, a => [R * Math.cos(a), 0, cz + R * Math.sin(a)]), .0065, brass, {sides: 4, capStart: false, capEnd: false});
      // Outer horizon ring
      tube(ringLoop(16, a => [(R + .008) * Math.cos(a), (R + .008) * Math.sin(a), cz]), .007, brassDark, {sides: 4, capStart: false, capEnd: false});
      // Inner tilted colure, equatorial ring & wider zodiac ecliptic band
      const rIn = R * .88;
      tube(ringLoop(14, a => tiltP([0, rIn * Math.cos(a), rIn * Math.sin(a)])), .005, brass, {sides: 4, capStart: false, capEnd: false});
      tube(ringLoop(14, a => tiltP([rIn * Math.cos(a), rIn * Math.sin(a), 0])), .0055, brassBright, {sides: 4, capStart: false, capEnd: false});
      tube(ringLoop(14, a => {
        const x = rIn * Math.cos(a), y = rIn * Math.sin(a), z = .38 * rIn * Math.sin(a);
        const l = Math.hypot(x, y, z) || 1;
        return tiltP([x * rIn / l, y * rIn / l, z * rIn / l]);
      }), .009, brassBright, {sides: 4, capStart: false, capEnd: false});
      // Tilted celestial axis arrow spear & central gilded Earth orb
      tube([tiltP([0, 0, -R - .032]), tiltP([0, 0, R + .046])], .0035, brassBright, {sides: 4, capStart: true, capEnd: true});
      tube([tiltP([0, 0, R + .026]), tiltP([0, 0, R + .054])], [.013, .002], brassBright, {sides: 4, capStart: true, capEnd: true});
      tube([tiltP([0, 0, -.024]), tiltP([0, 0, 0]), tiltP([0, 0, .024])], [.004, .024, .004], brass, {sides: 6, capStart: true, capEnd: true});
    }, {tile: .20}));
    return out;
  },
  // Working cartographer's spread on the chart table: unrolled vintage world map with curled scroll edges, brass dividers, brass spyglass, open leather field journal, and glass inkwell with feather quill.
  'table-chart'(kit, e, pal) {
    const at = kit.placed(e), out = {};
    const atlasCol = pal.colour([.96, .95, .93], 0, .012);
    const parchment = pal.colour([.88, .82, .68], 1, .04);
    const leather = pal.walnut(2, .05, .90);
    const brass = pal.surface('brass', 3, .04, 1.08);
    const brassDark = pal.surface('brass', 4, .04, .76);
    const feather = pal.colour([.94, .92, .86], 5, .02);
    const glass = pal.colour([.64, .76, .84], 6, .02);

    // 1. Unrolled vintage parchment World Map (x = -0.34..+0.26, y = -0.19..+0.15) + open field journal spread (x = +0.34..+0.64)
    put(out, 'atlas', kit.soup(at, ({poly}) => {
      atlasQuad(poly, [-.32, -.19, .004], [.26, -.19, .004], [.26, .15, .004], [-.32, .15, .004], EXPLORER_UV.world, atlasCol, [0, 0, 1]);
      // Open leather journal pages gently tented above spine (centered at x = +0.49, y = +0.04)
      atlasQuad(poly, [.34, -.07, .018], [.49, -.07, .012], [.49, .15, .012], [.34, .15, .018],
        [EXPLORER_UV.journal[0], EXPLORER_UV.journal[1], (EXPLORER_UV.journal[0] + EXPLORER_UV.journal[2]) / 2, EXPLORER_UV.journal[3]], atlasCol, [0, 0, 1]);
      atlasQuad(poly, [.49, -.07, .012], [.64, -.07, .018], [.64, .15, .018], [.49, .15, .012],
        [(EXPLORER_UV.journal[0] + EXPLORER_UV.journal[2]) / 2, EXPLORER_UV.journal[1], EXPLORER_UV.journal[2], EXPLORER_UV.journal[3]], atlasCol, [0, 0, 1]);
    }, {tile: 1}));

    // 2. Curled parchment scroll ends, feather quill & journal covers
    put(out, 'cloth', kit.soup(at, ({tube}) => {
      tube([[-.335, -.19, .020], [-.335, .15, .020]], .018, parchment, {sides: 8, capStart: true, capEnd: true});
      tube([[.268, -.19, .012], [.268, .15, .012]], .010, parchment, {sides: 6, capStart: true, capEnd: true});
      // White feather quill resting in the inkwell
      tube([[.30, .14, .048], [.34, .17, .125], [.37, .19, .175]], [.002, .007, .002], feather, {sides: 4, capStart: false, capEnd: true});
    }, {tile: .30}));
    put(out, 'wood', kit.soup(at, ({poly}) => {
      // Leather journal cover boards beneath open pages
      soupBox(poly, [.332, .648], [-.078, .158], [0, .011], leather, {skip: ['under'], tile: .30});
    }, {tile: .30}));

    // 3. Brass dividers, telescoping spyglass, compass paperweight & inkwell collar
    put(out, 'brass', kit.soup(at, ({tube}) => {
      // Brass chart dividers resting diagonally on map
      tube([[-.16, -.10, .009], [-.06, -.02, .013]], [.0025, .0045], brass, {sides: 4, capStart: true, capEnd: true});
      tube([[-.02, -.12, .009], [-.06, -.02, .013]], [.0025, .0045], brass, {sides: 4, capStart: true, capEnd: true});
      // Telescoping brass spyglass resting front-right (x = +0.36..+0.64, y = -0.17)
      tube([[.36, -.18, .020], [.49, -.15, .020]], [.019, .017], brass, {sides: 8, capStart: true, capEnd: true});
      tube([[.49, -.15, .020], [.59, -.128, .020]], [.015, .013], brassDark, {sides: 8, capStart: false, capEnd: true});
      tube([[.59, -.128, .020], [.65, -.114, .020]], [.011, .011], brass, {sides: 8, capStart: false, capEnd: true});
      // Brass inkwell collar at [0.29, 0.13]
      tube([[.29, .13, .036], [.29, .13, .048]], [.014, .012], brass, {sides: 8, capStart: false, capEnd: true});
    }, {tile: .20}));
    put(out, 'glass', kit.soup(at, ({tube}) => {
      // Translucent square-shouldered glass inkwell bottle
      tube([[.29, .13, 0], [.29, .13, .034], [.29, .13, .040]], [.024, .024, .014], glass, {sides: 8, capStart: true, capEnd: true});
    }, {tile: .20}));
    return out;
  },
  // Blown translucent glass specimen bell jar on a turned walnut base displaying branching pink sea coral and glossy sea shells (left side of map chest).
  'bell-jar'(kit, e, pal) {
    const at = kit.moved(kit.placed(e), e.parent?.kind === 'map-chest' ? [-.28, -.02, 0] : [0, 0, 0], {turn: .15}), out = {};
    const walnut = pal.walnut(0, .05, 1.05);
    const coral = pal.colour([.82, .42, .36], 1, .06);
    const coralTip = pal.colour([.92, .56, .48], 2, .05);
    const shell = pal.colour([.94, .88, .78], 3, .04);
    const glassBody = pal.colour([.80, .90, .92], 4, .014);
    const R = .112, baseH = .034;

    put(out, 'wood', kit.turned(at, [0, 0], [
      [0, 0], [.130, 0], [.130, .016], [.120, .026], [.114, baseH], [0, baseH],
    ], walnut, {segments: 14, swapUv: true}));

    // Branching natural coral specimen & two glossy shells inside the dome
    put(out, 'china', kit.soup(at, ({tube}) => {
      const branches = [
        [[0, 0, baseH], [-.005, .005, .13], [-.032, -.010, .21], [-.048, -.018, .28]],
        [[-.005, .005, .13], [.024, .012, .20], [.045, .020, .275]],
        [[-.020, -.005, .17], [-.008, -.028, .24], [.002, -.036, .30]],
        [[.014, .008, .17], [.030, -.016, .235], [.050, -.022, .27]],
        [[0, 0, baseH + .03], [-.038, .024, .12], [-.056, .034, .19]],
      ];
      for (const pts of branches) {
        tube(pts, pts.map((_, i) => .012 - i * .0025), coral, {sides: 5, capStart: true, capEnd: true});
        const end = pts[pts.length - 1];
        tube([end, [end[0] * 1.12, end[1] * 1.12, end[2] + .022]], [.0045, .0025], coralTip, {sides: 4, capStart: false, capEnd: true});
      }
      // Two glossy conch/scallop shells resting on the plinth base
      tube([[-.058, -.045, baseH + .012], [-.022, -.055, baseH + .022]], [.012, .022], shell, {sides: 7, capStart: true, capEnd: true});
      tube([[.042, -.042, baseH + .014], [.068, -.032, baseH + .018]], [.019, .010], shell, {sides: 7, capStart: true, capEnd: true});
    }, {tile: STONE_TILE}));

    // Translucent spun blown-glass dome with rounded crown & top knob finial (`furniture-glass`)
    const profile = [
      [R, baseH], [R, .265], [R * .94, .308], [R * .76, .348], [R * .46, .378],
      [.014, .394], [.018, .406], [0, .418],
    ];
    put(out, 'glass', kit.turned(at, [0, 0], profile, glassBody, {segments: 14}));
    return out;
  }
};
