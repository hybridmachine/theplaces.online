import {mounted} from './furniture-materials.ts';
import type {Recipes} from './model.ts';
import {EXPLORER_UV, atlasDisc, atlasQuad, framedAtlasPiece, ringLoop, soupBox} from './furniture-details.ts';
import {KINDS} from '../../../shared/furniture.ts';
import {put} from './furniture-materials.ts';

export const collectiblesRecipes: Recipes = {
  // Brass mariner's astrolabe on a mahogany easel stand paired with stacked leather expedition logs (right side of map chest).
  astrolabe(kit, e, pal) {
    const at = kit.moved(kit.placed(e), e.parent?.kind === 'map-chest' ? [.14, -.02, 0] : [0, 0, 0], {turn: -.18}), out = {};
    const walnut = pal.walnut(0, .05, 1.05);
    const brass = pal.surface('brass', 1, .04, 1.10);
    const brassDark = pal.surface('brass', 2, .04, .76);
    const leatherA = pal.colour([.46, .20, .14], 3, .05);
    const leatherB = pal.colour([.18, .30, .24], 4, .05);
    const pages = pal.colour([.88, .84, .74], 5, .03);
    const R = .098, cz = .175;

    put(out, 'wood', kit.turned(at, [0, 0], [[0, 0], [.058, 0], [.058, .016], [.024, .032], [.016, .068], [0, .068]], walnut, {segments: 10, swapUv: true}));
    put(out, 'brass', kit.soup(at, ({tube}) => {
      // Brass stand neck + outer graduated astrolabe mater ring + inner rete ring + cross arms + diagonal sighting alidade + top throne ring
      tube([[0, 0, .066], [0, 0, cz - R + .004]], [.012, .007], brassDark, {sides: 5, capStart: false, capEnd: true});
      tube(ringLoop(14, a => [R * Math.cos(a), 0, cz + R * Math.sin(a)]), .0085, brass, {sides: 4, capStart: false, capEnd: false});
      tube(ringLoop(12, a => [R * .62 * Math.cos(a), -.002, cz + R * .62 * Math.sin(a)]), .0045, brassDark, {sides: 4, capStart: false, capEnd: false});
      tube([[-R, 0, cz], [R, 0, cz]], .005, brassDark, {sides: 4, capStart: false, capEnd: false});
      tube([[0, 0, cz - R], [0, 0, cz + R]], .005, brassDark, {sides: 4, capStart: false, capEnd: false});
      // Pivoted diagonal alidade pointer & throne suspension ring
      tube([[-R * .86, -.009, cz - R * .42], [R * .86, -.009, cz + R * .42]], .0055, brass, {sides: 4, capStart: true, capEnd: true});
      tube(ringLoop(8, a => [.018 * Math.cos(a), 0, cz + R + .022 + .018 * Math.sin(a)]), .004, brass, {sides: 4, capStart: false, capEnd: false});
    }, {tile: .20}));
    // Pair of stacked leather expedition logbooks beside the astrolabe (x = +0.26)
    put(out, 'cloth', kit.soup(at, ({poly}) => {
      soupBox(poly, [.15, .36], [-.08, .08], [0, .036], leatherA, {skip: ['under'], tile: .30});
      soupBox(poly, [.16, .355], [-.074, .074], [.005, .031], pages, {skip: ['under', 'top', 'back'], tile: .30});
      soupBox(poly, [.16, .35], [-.07, .08], [.036, .068], leatherB, {skip: ['under'], tile: .30});
    }, {tile: .30}));
    return out;
  },
  // Open hardcover leather star atlas & hinged brass pocket compass resting on the observation stool beside the telescope.
  'star-atlas'(kit, e, pal) {
    const at = kit.placed(e), out = {};
    const atlasCol = pal.colour([.96, .95, .93], 0, .012);
    const leather = pal.walnut(1, .05, .90);
    const brass = pal.surface('brass', 2, .04, 1.10);
    const glass = pal.colour([.82, .90, .94], 3, .015);
    put(out, 'wood', kit.soup(at, ({poly}) => {
      soupBox(poly, [-.135, .105], [-.095, .095], [0, .012], leather, {skip: ['under'], tile: .25});
    }, {tile: .25}));
    put(out, 'atlas', kit.soup(at, ({poly}) => {
      // Open left & right pages displaying Northern Star Chart & Field Journal Spread
      atlasQuad(poly, [-.128, -.086, .022], [-.015, -.086, .014], [-.015, .086, .014], [-.128, .086, .022], EXPLORER_UV.starN, atlasCol, [0, 0, 1]);
      atlasQuad(poly, [-.015, -.086, .014], [.098, -.086, .022], [.098, .086, .022], [-.015, .086, .014], EXPLORER_UV.journal, atlasCol, [0, 0, 1]);
      // Pocket compass dial face at [0.095, -0.095]
      atlasDisc(poly, [.095, -.095, .016], .026, [0, 0, 1], [.3125, .0625, .056], atlasCol, 12);
    }, {tile: 1}));
    put(out, 'brass', kit.soup(at, ({tube}) => {
      // Hinged brass pocket compass body + thin open lid angled back at ~65°
      tube([[.095, -.095, 0], [.095, -.095, .015]], [.031, .031], brass, {sides: 12, capStart: true, capEnd: false});
      tube(ringLoop(12, a => [.095 + .030 * Math.cos(a), -.095 + .030 * Math.sin(a), .015]), .0035, brass, {sides: 4, capStart: false, capEnd: false});
      // Thin hinged cover disc standing open at rear hinge (y = -0.064)
      tube([[.095, -.058, .042], [.095, -.053, .040]], [.028, .028], brass, {sides: 12, capStart: true, capEnd: true});
    }, {tile: .20}));
    put(out, 'glass', kit.soup(at, ({poly}) => {
      atlasDisc(poly, [.095, -.095, .018], .027, [0, 0, 1], [.5, .5, .1], glass, 10);
    }, {tile: .20}));
    return out;
  },
  // Expedition steamer trunk topper: brass hurricane storm lantern with blown-glass chimney + coiled natural-hemp expedition rope.
  'expedition-gear'(kit, e, pal) {
    const at = kit.placed(e), out = {};
    const brass = pal.surface('brass', 0, .04, 1.08);
    const brassDark = pal.surface('brass', 1, .04, .76);
    const hemp = pal.colour([.74, .64, .44], 2, .07);
    const glassBody = pal.colour([.86, .92, .94], 3, .014);
    const lx = -.22, ly = -.01;

    // 1. Vintage brass hurricane storm lantern (left)
    put(out, 'brass', kit.soup(at, ({tube}) => {
      // Oil fount reservoir & burner collar
      tube([[lx, ly, 0], [lx, ly, .022], [lx, ly, .062], [lx, ly, .090]], [.082, .086, .072, .044], brass, {sides: 10, capStart: true, capEnd: true});
      // Ventilated brass hood cap & finial ring
      tube([[lx, ly, .240], [lx, ly, .268], [lx, ly, .308]], [.068, .052, .020], brassDark, {sides: 10, capStart: true, capEnd: true});
      // Paired side air-draft tubes flanking the glass chimney
      for (const sx of [-1, 1]) {
        tube([[lx + sx * .068, ly, .052], [lx + sx * .096, ly, .092], [lx + sx * .096, ly, .238], [lx + sx * .054, ly, .268]], .0085, brass, {sides: 4, capStart: false, capEnd: false});
      }
      // Arched brass wire bail handle over top
      const bail = [];
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI * (i / 8);
        bail.push([lx + .094 * Math.cos(a), ly, .245 + .115 * Math.sin(a)]);
      }
      tube(bail, .0038, brass, {sides: 4, capStart: true, capEnd: true});
    }, {tile: .25}));
    put(out, 'glass', kit.turned(at, [lx, ly], [
      [.044, .090], [.060, .135], [.064, .175], [.054, .218], [.044, .244],
    ], glassBody, {segments: 12}));

    // 2. Three-turn coiled natural-hemp expedition rope (right, at [0.18, 0.01])
    put(out, 'cloth', kit.soup(at, ({tube}) => {
      const rx = .18, ry = .01;
      for (const [rad, z] of [[.132, .017], [.098, .017], [.115, .046]]) {
        tube(ringLoop(12, a => [rx + rad * Math.cos(a), ry + rad * Math.sin(a), z]), .017, hemp, {sides: 5, capStart: false, capEnd: false});
      }
    }, {tile: .25}));
    return out;
  },
  // Carved mahogany eight-spoke nautical ship's wheel mounted on the sunlit west gable wall.
  'ships-wheel'(kit, e, pal) {
    const at = kit.moved(kit.placed(e), [0, -.042, mounted(e).z]), out = {};
    const mahog = pal.darkOak(0, .05, .94);
    const walnut = pal.walnut(1, .05, 1.04);
    const brass = pal.surface('brass', 2, .04, 1.08);
    const R = .275, hOut = .372;
    put(out, 'wood', kit.soup(at, ({tube}) => {
      // Laminated mahogany outer rim ring
      tube(ringLoop(16, a => [R * Math.cos(a), 0, R * Math.sin(a)]), .022, mahog, {sides: 5, capStart: false, capEnd: false});
      // Turned central nave hub
      tube([[0, .032, 0], [0, -.026, 0]], [.068, .056], walnut, {sides: 10, capStart: true, capEnd: true});
      // 8 turned radial spokes extending into tapered outer handles
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4, ca = Math.cos(a), sa = Math.sin(a);
        tube([[.052 * ca, 0, .052 * sa], [R * ca, 0, R * sa], [.33 * ca, 0, .33 * sa], [hOut * ca, 0, hOut * sa]],
          [.013, .011, .015, .009], mahog, {sides: 4, capStart: false, capEnd: true});
      }
    }, {tile: .35}));
    put(out, 'brass', kit.soup(at, ({tube}) => {
      // Gleaming brass hub cap & inner rim trim ring
      tube([[0, -.024, 0], [0, -.036, 0]], [.046, .036], brass, {sides: 8, capStart: false, capEnd: true});
      tube(ringLoop(16, a => [(R - .024) * Math.cos(a), -.008, (R - .024) * Math.sin(a)]), .006, brass, {sides: 4, capStart: false, capEnd: false});
    }, {tile: .20}));
    return out;
  },
  // Museum-framed 19th-century oil painting of a three-masted tall ship battling a storm at sea:
  // stepped dark-walnut gallery molding, recessed gilt brass inner slip, and a centered brass nameplate on the bottom rail.
  'storm-painting'(kit, e, pal) {
    const w = mounted(e).along[1] - mounted(e).along[0], h = KINDS[e.kind].height, at = kit.moved(kit.placed(e), [0, 0, mounted(e).z]), out = {};
    const walnut = pal.walnut(0, .05, 1.04);
    const walnutMid = pal.darkOak(1, .05, .88);
    const brass = pal.surface('brass', 2, .04, 1.08);
    const brassDark = pal.surface('brass', 3, .04, .76);
    const atlasCol = pal.colour([.97, .96, .94], 4, .010);
    const fw = .056, stepW = .028, dep = .044, hw = w / 2, hh = h / 2, iw = hw - fw, ih = hh - fw;
    // 1. Stepped dark-walnut gallery frame surround (outer molding + recessed inner cove)
    put(out, 'wood', kit.soup(at, ({poly}) => {
      soupBox(poly, [-hw, hw], [-dep, 0], [hh - stepW, hh], walnut, {skip: ['back'], tile: .35});
      soupBox(poly, [-hw, hw], [-dep, 0], [-hh, -hh + stepW], walnut, {skip: ['back'], tile: .35});
      soupBox(poly, [-hw, -hw + stepW], [-dep, 0], [-hh + stepW, hh - stepW], walnut, {skip: ['back'], tile: .35});
      soupBox(poly, [hw - stepW, hw], [-dep, 0], [-hh + stepW, hh - stepW], walnut, {skip: ['back'], tile: .35});
      // Recessed inner cove step
      const mw = hw - stepW, mh = hh - stepW, depIn = dep - .012;
      soupBox(poly, [-mw, mw], [-depIn, 0], [ih, mh], walnutMid, {skip: ['back'], tile: .35});
      soupBox(poly, [-mw, mw], [-depIn, 0], [-mh, -ih], walnutMid, {skip: ['back'], tile: .35});
      soupBox(poly, [-mw, -iw], [-depIn, 0], [-ih, ih], walnutMid, {skip: ['back'], tile: .35});
      soupBox(poly, [iw, mw], [-depIn, 0], [-ih, ih], walnutMid, {skip: ['back'], tile: .35});
    }, {tile: .35}));
    // 2. Gilt brass inner slip + centered museum brass nameplate on the bottom rail
    put(out, 'brass', kit.soup(at, ({poly}) => {
      const g = .010;
      soupBox(poly, [-iw - g, iw + g], [-.028, -.016], [ih, ih + g], brass, {skip: ['back'], tile: .20});
      soupBox(poly, [-iw - g, iw + g], [-.028, -.016], [-ih - g, -ih], brass, {skip: ['back'], tile: .20});
      soupBox(poly, [-iw - g, -iw], [-.028, -.016], [-ih, ih], brass, {skip: ['back'], tile: .20});
      soupBox(poly, [iw, iw + g], [-.028, -.016], [-ih, ih], brass, {skip: ['back'], tile: .20});
      // Engraved brass gallery plaque centered on bottom rail
      const py = -dep, pz0 = -hh + .007, pz1 = -hh + .026;
      soupBox(poly, [-.078, .078], [py - .005, py], [pz0, pz1], brass, {skip: ['back'], tile: .20});
      soupBox(poly, [-.070, .070], [py - .0065, py - .0048], [pz0 + .004, pz1 - .004], brassDark, {skip: ['back'], tile: .20});
    }, {tile: .20}));
    // 3. Oil-on-linen storm-at-sea tall ship canvas (`explorer-atlas` Region S)
    put(out, 'atlas', kit.soup(at, ({poly}) => {
      atlasQuad(poly, [-iw, -.018, -ih], [iw, -.018, -ih], [iw, -.018, ih], [-iw, -.018, ih], EXPLORER_UV.storm, atlasCol, [0, -1, 0]);
    }, {tile: 1}));
    return out;
  },
  // Matched wall-hung brass Ship's Barometer (left) and Ship's Chronometer (right) with walnut backplates and glass bezels.
  'ship-instruments'(kit, e, pal) {
    const at = kit.moved(kit.placed(e), [0, 0, mounted(e).z]), out = {};
    const walnut = pal.walnut(0, .05, 1.05);
    const brass = pal.surface('brass', 1, .04, 1.10);
    const atlasCol = pal.colour([.96, .95, .93], 2, .012);
    const glass = pal.colour([.82, .90, .94], 3, .015);
    const dials = [
      {x: -.14, r: .155, uv: [.0625, .0625, .056]}, // Ship's Barometer
      {x:  .19, r: .118, uv: [.1875, .0625, .056]}, // Ship's Chronometer
    ];
    put(out, 'wood', kit.soup(at, ({tube}) => {
      for (const d of dials) tube([[d.x, 0, 0], [d.x, -.018, 0]], [d.r + .022, d.r + .016], walnut, {sides: 12, capStart: false, capEnd: true});
    }, {tile: .35}));
    put(out, 'brass', kit.soup(at, ({tube}) => {
      for (const d of dials) {
        tube([[d.x, -.016, 0], [d.x, -.054, 0]], [d.r, d.r * .95], brass, {sides: 12, capStart: false, capEnd: false});
        tube(ringLoop(12, a => [d.x + d.r * .95 * Math.cos(a), -.054, d.r * .95 * Math.sin(a)]), .010, brass, {sides: 4, capStart: false, capEnd: false});
      }
      // Suspension ring atop barometer
      tube(ringLoop(8, a => [-.14 + .024 * Math.cos(a), -.026, .180 + .024 * Math.sin(a)]), .0045, brass, {sides: 4, capStart: false, capEnd: false});
    }, {tile: .20}));
    put(out, 'atlas', kit.soup(at, ({poly}) => {
      for (const d of dials) atlasDisc(poly, [d.x, -.050, 0], d.r * .88, [0, -1, 0], d.uv, atlasCol, 12);
    }, {tile: 1}));
    put(out, 'glass', kit.soup(at, ({poly}) => {
      for (const d of dials) atlasDisc(poly, [d.x, -.057, 0], d.r * .89, [0, -1, 0], [.5, .5, .1], glass, 12);
    }, {tile: .20}));
    return out;
  },
  // Framed celestial star chart or coastal archipelago chart (South Eave Triptych behind the daybed).
  'chart-frame'(kit, e, pal) {
    const uv = e.id.endsWith('-1') ? EXPLORER_UV.starN : e.id.endsWith('-2') ? EXPLORER_UV.starS : EXPLORER_UV.coastal;
    return framedAtlasPiece(kit, e, pal, uv, {frameW: .038, depth: .030, gilt: true});
  },
  // Large double-molded dark walnut framed World & Ocean Chart centered on the tall North Wall.
  'framed-map'(kit, e, pal) {
    return framedAtlasPiece(kit, e, pal, EXPLORER_UV.world, {frameW: .048, depth: .038, gilt: true});
  },
  // Portrait dark walnut framed Botanical or Alpine Peak expedition plate on the North Wall.
  'expedition-plate'(kit, e, pal) {
    const uv = e.id.includes('east') ? EXPLORER_UV.alpine : EXPLORER_UV.botanical;
    return framedAtlasPiece(kit, e, pal, uv, {frameW: .032, depth: .028, gilt: false});
  },
  // Museum framed Butterfly Specimen Case: deep dark-walnut shadowbox, recessed linen pinning board with 6 labeled species, subtle 3D lifted wing reliefs, brass pins, and translucent glass glazing.
  'butterfly-case'(kit, e, pal) {
    const w = mounted(e).along[1] - mounted(e).along[0], h = KINDS[e.kind].height, at = kit.moved(kit.placed(e), [0, 0, mounted(e).z]), out = {};
    const walnut = pal.walnut(0, .05, 1.05);
    const walnutIn = pal.darkOak(1, .05, .82);
    const brass = pal.surface('brass', 2, .04, 1.10);
    const atlasCol = pal.colour([.96, .95, .93], 3, .012);
    const glass = pal.colour([.84, .91, .94], 4, .014);
    const fw = .038, dep = .056, hw = w / 2, hh = h / 2, iw = hw - fw, ih = hh - fw;

    // 1. Deep shadowbox wooden surround (4 rails + back board)
    put(out, 'wood', kit.soup(at, ({poly}) => {
      soupBox(poly, [-hw, hw], [-dep, 0], [ih, hh], walnut, {skip: ['back'], tile: .35});
      soupBox(poly, [-hw, hw], [-dep, 0], [-hh, -ih], walnut, {skip: ['back'], tile: .35});
      soupBox(poly, [-hw, -iw], [-dep, 0], [-ih, ih], walnut, {skip: ['back'], tile: .35});
      soupBox(poly, [iw, hw], [-dep, 0], [-ih, ih], walnut, {skip: ['back'], tile: .35});
      soupBox(poly, [-iw, iw], [-.014, 0], [-ih, ih], walnutIn, {skip: ['back', 'front'], tile: .35});
    }, {tile: .35}));

    // 2. Recessed pinned Lepidoptera mounting board (`explorer-atlas` Region F)
    put(out, 'atlas', kit.soup(at, ({poly}) => {
      atlasQuad(poly, [-iw, -.016, -ih], [iw, -.016, -ih], [iw, -.016, ih], [-iw, -.016, ih], EXPLORER_UV.butterflies, atlasCol, [0, -1, 0]);
    }, {tile: 1}));

    // 3. Subtle 3D gently lifted butterfly wing reliefs inside the shadowbox + tiny brass mounting pin heads
    const wingSpecs = [
      {col: pal.colour([.18, .50, .86], 10, .03)}, // Morpho blue
      {col: pal.colour([.88, .72, .22], 11, .03)}, // Tiger Swallowtail gold
      {col: pal.colour([.86, .42, .14], 12, .03)}, // Monarch orange
      {col: pal.colour([.18, .64, .34], 13, .03)}, // Emerald Birdwing
      {col: pal.colour([.64, .20, .15], 14, .03)}, // Peacock crimson
      {col: pal.colour([.88, .85, .74], 15, .03)}, // Ivory Apollo
    ];
    put(out, 'cloth', kit.soup(at, ({poly}) => {
      wingSpecs.forEach((sp, idx) => {
        const col = idx % 3, row = Math.floor(idx / 3);
        // Align 3×2 reliefs with painted specimen positions inside Region F (512×384)
        const bx = -iw + (iw * 2) * ((92 + col * 164) / 512);
        const bz = ih - (ih * 2) * ((114 + row * 164) / 384);
        const span = iw * .22, up = ih * .15, dn = ih * .14, liftY = -.030;
        for (const s of [-1, 1]) {
          poly([
            [bx, -.020, bz + up * .18], [bx + s * span, liftY, bz + up],
            [bx + s * span * .82, liftY + .003, bz - dn], [bx, -.020, bz - dn * .65],
          ], [[0, 1, 2], [0, 2, 3]], sp.col, {nHint: [0, -1, 0]});
        }
      });
    }, {tile: .20}));
    put(out, 'brass', kit.soup(at, ({tube}) => {
      for (let idx = 0; idx < 6; idx++) {
        const col = idx % 3, row = Math.floor(idx / 3);
        const bx = -iw + (iw * 2) * ((92 + col * 164) / 512);
        const bz = ih - (ih * 2) * ((114 + row * 164) / 384);
        tube([[bx, -.016, bz], [bx, -.029, bz]], [.0022, .0032], brass, {sides: 5, capStart: false, capEnd: true});
      }
      // Subtle brass corner corner-lacing brackets on shadowbox face
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        tube([[sx * (hw - .018), -dep, sz * (hh - .018)], [sx * (hw - .018), -dep - .004, sz * (hh - .018)]], .005, brass, {sides: 6, capStart: false, capEnd: true});
      }
    }, {tile: .20}));

    // 4. Translucent museum glass front pane sealing the shadowbox (`furniture-glass`)
    put(out, 'glass', kit.soup(at, ({poly}) => {
      atlasQuad(poly, [-iw, -dep + .006, -ih], [iw, -dep + .006, -ih], [iw, -dep + .006, ih], [-iw, -dep + .006, ih], [0, 0, 1, 1], glass, [0, -1, 0]);
    }, {tile: .40}));
    return out;
  },
  // Vertical walnut brass instrument panel flanking the Library Nook doorway: 16-point compass rose stacked above a ship's barometer.
  'compass-panel'(kit, e, pal) {
    const w = mounted(e).along[1] - mounted(e).along[0], h = KINDS[e.kind].height, at = kit.moved(kit.placed(e), [0, 0, mounted(e).z]), out = {};
    const walnut = pal.walnut(0, .05, 1.05);
    const brass = pal.surface('brass', 1, .04, 1.10);
    const atlasCol = pal.colour([.96, .95, .93], 2, .012);
    const glass = pal.colour([.82, .90, .94], 3, .015);
    const hw = w / 2, hh = h / 2, r = Math.min(hw - .055, hh * .38);
    const dials = [
      {z:  hh * .44, uv: [.3125, .0625, .056]}, // 16-Point Compass Rose
      {z: -hh * .44, uv: [.0625, .0625, .056]}, // Barometer
    ];
    put(out, 'wood', kit.soup(at, ({poly}) => {
      soupBox(poly, [-hw, hw], [-.024, 0], [-hh, hh], walnut, {skip: ['back'], tile: .35});
    }, {tile: .35}));
    put(out, 'brass', kit.soup(at, ({tube}) => {
      for (const d of dials) {
        tube([[0, -.022, d.z], [0, -.054, d.z]], [r, r * .95], brass, {sides: 12, capStart: false, capEnd: false});
        tube(ringLoop(12, a => [r * .95 * Math.cos(a), -.054, d.z + r * .95 * Math.sin(a)]), .009, brass, {sides: 4, capStart: false, capEnd: false});
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        tube([[sx * (hw - .028), -.024, sz * (hh - .028)], [sx * (hw - .028), -.030, sz * (hh - .028)]], .0055, brass, {sides: 5, capStart: false, capEnd: true});
      }
    }, {tile: .20}));
    put(out, 'atlas', kit.soup(at, ({poly}) => {
      for (const d of dials) atlasDisc(poly, [0, -.050, d.z], r * .88, [0, -1, 0], d.uv, atlasCol, 12);
    }, {tile: 1}));
    put(out, 'glass', kit.soup(at, ({poly}) => {
      for (const d of dials) atlasDisc(poly, [0, -.057, d.z], r * .89, [0, -1, 0], [.5, .5, .1], glass, 12);
    }, {tile: .20}));
    return out;
  }
};
