import type {Recipes, Colour, PolygonTools} from './model.ts';
import {BOTTLE_PROFILE, BOTTLE_SCALE, SHIP_MASTS, SHIP_RECIPE, SHIP_SCALE, SHIP_STATIONS, bottleRadiusAt, mastX, squareSail} from '../../../shared/lakeside-ship.ts';
import {STONE_TILE, put} from './furniture-materials.ts';
import {ringLoop, soupBox} from './furniture-details.ts';

export const bottleRecipes: Recipes = {
  // A 60 cm ship in a bottle resting on carved wooden cradle chocks: spun translucent antique blown-glass bottle (0.600 m long),
  // sculpted glossy Prussian-teal ocean waves with white foam wake, three-masted full-rigged tall ship with billowing cream linen sails,
  // standing rigging, crimson pennants, gilded brass stern/bow trim, and a wax-sealed cork stopper.
  'ship-in-a-bottle'(kit, e, pal) {
    const baseAt = kit.placed(e), S = BOTTLE_SCALE;
    const at = Object.assign((x: number, y: number, z: number) => baseAt(x * S, y * S, z * S), {room: baseAt.room}), out = {};
    const zc = SHIP_RECIPE.axis; // horizontal bottle centerline height above pedestal top
    const walnut = pal.walnut(0, .05, 1.05);
    const darkOak = pal.darkOak(1, .05, .86);
    // The model is smaller than one brush stroke. Sample each pigment
    // once on the deck, retaining the room's light at every vertex.
    const sample=at(-.045,0,.073);
    const paint=(rgb: readonly number[],key: number,depth: number)=>pal.colour(rgb,key,depth)(sample);
    const sparWood = paint([.56, .39, .22], 2, .05);
    const teak = paint([.54, .38, .22], 3, .05);
    const hullDark = paint([.025, .078, .16], 4, .018);
    const hullStripe = paint([1.32, .61, .13], 5, .03);
    const copperHull = paint([.54, .20, .13], 6, .04);
    const corkCol = paint([.64, .48, .30], 7, .06);
    const brass = pal.surface('brass', 8, .04, 1.08);
    const brassDark = pal.surface('brass', 9, .04, .78);
    const waxCol = paint([.56, .10, .10], 10, .03);
    const seaDeep = paint([.03, .14, .22], 11, .03);
    const seaMid = paint([.06, .24, .34], 12, .03);
    const seaFoam = paint([.76, .83, .86], 13, .02);
    const sailLight = paint([.94, .90, .80], 14, .02);
    const sailShade = paint([.76, .71, .61], 15, .02);
    const rigging = paint([.17, .14, .11], 16, .03);
    const pennant = paint([.97, .055, .042], 17, .03);
    const glassBody = pal.colour([.82, .93, .90], 18, .012);
    const glassThick = pal.colour([.68, .85, .81], 19, .012);

    // 1. Carved wooden cradle (beveled plinth, two stretcher rails, and two crescent-notched saddle chocks hugging R = 0.057 m)
    put(out, 'wood', kit.soup(at, ({poly}) => {
      soupBox(poly, [-.122, .062], [-.046, .046], [0, .011], walnut, {skip: ['under'], tile: .30});
      soupBox(poly, [-.096, .030], [-.035, -.025], [.011, .023], darkOak, {skip: ['under'], tile: .30});
      soupBox(poly, [-.096, .030], [.025, .035], [.011, .023], darkOak, {skip: ['under'], tile: .30});
      const rCradle = .057, nArc = 10, ySpan = .043, chockT = .007;
      for (const cx of [-.094, .028]) {
        const x0 = cx - chockT, x1 = cx + chockT;
        const arc = [];
        for (let i = 0; i <= nArc; i++) {
          const y = -ySpan + (2 * ySpan * i) / nArc;
          const z = zc - Math.sqrt(Math.max(1e-6, rCradle * rCradle - y * y));
          arc.push([y, z]);
        }
        // front (-x) and back (+x) crescent faces
        for (const [x, nHint] of [[x0, [-1, 0, 0]], [x1, [1, 0, 0]]] as const) {
          const pts = [], uvs = [], tris = [];
          for (let i = 0; i <= nArc; i++) {
            const [y, z] = arc[i];
            pts.push([x, y, .011], [x, y, z]);
            uvs.push([y / .25, .011 / .25], [y / .25, z / .25]);
          }
          for (let i = 0; i < nArc; i++) {
            const a = 2 * i, b = a + 1, c = a + 3, d = a + 2;
            tris.push([a, b, c], [a, c, d]);
          }
          poly(pts, tris, walnut, {nHint, uvs});
        }
        // top concave saddle cradle ribbon
        const sadPts = [], sadUvs = [], sadTris = [];
        for (let i = 0; i <= nArc; i++) {
          const [y, z] = arc[i];
          sadPts.push([x0, y, z], [x1, y, z]);
          sadUvs.push([0, i / nArc], [.08, i / nArc]);
        }
        for (let i = 0; i < nArc; i++) {
          const a = 2 * i, b = a + 1, c = a + 3, d = a + 2;
          sadTris.push([a, b, c], [a, c, d]);
        }
        poly(sadPts, sadTris, darkOak, {nHint: [0, 0, 1], uvs: sadUvs});
        // left (-y) and right (+y) vertical horn cheeks
        const zHorn = arc[0][1];
        soupBox(poly, [x0, x1], [-ySpan - .002, -ySpan], [.011, zHorn], walnut, {skip: ['under', 'right'], tile: .25});
        soupBox(poly, [x0, x1], [ySpan, ySpan + .002], [.011, zHorn], walnut, {skip: ['under', 'left'], tile: .25});
      }
    }, {tile: .30}));

    // 2. Sculpted glossy Prussian-teal ocean waves + crimson wax seal cap on porcelain bucket
    put(out, 'china', kit.soup(at, ({poly, tube}) => {
      const nx = 15, ny = 8, xStart = -.139, xEnd = .056, zSeaBase = SHIP_RECIPE.water;
      const waveZ = (x: number, y: number) => {
        const swell = .0026 * Math.sin(x * 76 + y * 44) + .0016 * Math.cos(x * 134 - y * 68);
        const bowDist = Math.hypot((x - .022) * 1.1, y * 2.2);
        const bowWave = .0038 * Math.exp(-(bowDist * bowDist) / .00028);
        return zSeaBase + swell + bowWave;
      };
      const seaColor = (x: number, y: number, z: number) => {
        const bowDist = Math.hypot((x - .022) * 1.0, y * 1.9);
        const hullDist = Math.abs(y) - .0155;
        const alongHull = x >= -.112 && x <= .026 && Math.abs(hullDist) < .0045;
        const sternWake = x < -.106 && Math.abs(y) < .014 + (-.106 - x) * .35;
        if (bowDist < .015 || (alongHull && z > zSeaBase + .0004) || (sternWake && z > zSeaBase + .0016) || z > zSeaBase + .0033) return seaFoam;
        return z > zSeaBase + .0002 ? seaMid : seaDeep;
      };
      const topPts = [], topUvs = [], topCols = [], topTris = [];
      const botPts = [], botUvs = [], botTris = [];
      const colCount = ny + 1;
      for (let ix = 0; ix <= nx; ix++) {
        const x = xStart + (xEnd - xStart) * (ix / nx);
        const rIn = bottleRadiusAt(x) - .0034;
        const maxDz = Math.max(.004, zc - zSeaBase);
        const halfW = Math.sqrt(Math.max(1e-6, rIn * rIn - maxDz * maxDz));
        for (let iy = 0; iy <= ny; iy++) {
          const u = -1 + 2 * (iy / ny), y = u * halfW;
          const edgeFade = 1 - u * u;
          const zMaxAllowed = zc - Math.sqrt(Math.max(1e-6, rIn * rIn - y * y));
          const zTop = Math.max(zMaxAllowed + .0015, zSeaBase + (waveZ(x, y) - zSeaBase) * (.35 + .65 * edgeFade));
          const zBot = Math.min(zTop - .0008, zc - Math.sqrt(Math.max(1e-6, rIn * rIn - y * y)));
          topPts.push([x, y, zTop]);
          topUvs.push([x / STONE_TILE, y / STONE_TILE]);
          topCols.push(seaColor(x, y, zTop));
          // Only the shoulder and heel change the radius under the sea.
          if (ix<=1 || ix>=nx-1) {
            botPts.push([x, y, zBot]);
            botUvs.push([x / STONE_TILE, y / STONE_TILE]);
          }
        }
      }
      for (let ix = 0; ix < nx; ix++) {
        for (let iy = 0; iy < ny; iy++) {
          const a = ix * colCount + iy, b = a + 1, c = a + colCount + 1, d = a + colCount;
          topTris.push([a, b, c], [a, c, d]);
          if (ix < 3) botTris.push([a, c, b], [a, d, c]);
        }
      }
      poly(topPts, topTris, topCols, {nHint: [0, 0, 1], uvs: topUvs});
      poly(botPts, botTris, seaDeep, {nHint: [0, 0, -1], uvs: botUvs});
      // close aft (-x) and forward (+x) curved ocean end caps
      for (const [ix, nHint] of [[0, [-1, 0, 0]], [nx, [1, 0, 0]]] as const) {
        const capPts = [], capUvs = [], capTris = [];
        for (let iy = 0; iy <= ny; iy++) {
          const tp = topPts[ix * colCount + iy], bp = botPts[(ix ? 3 : 0) * colCount + iy];
          capPts.push(bp, tp);
          capUvs.push([bp[1] / STONE_TILE, bp[2] / STONE_TILE], [tp[1] / STONE_TILE, tp[2] / STONE_TILE]);
        }
        for (let iy = 0; iy < ny; iy++) {
          const a = 2 * iy, b = a + 1, c = a + 3, d = a + 2;
          capTris.push([a, b, c], [a, c, d]);
        }
        poly(capPts, capTris, seaDeep, {nHint, uvs: capUvs});
      }
      // Glossy crimson wax seal dome capping the outer end of the cork (x = +0.149..+0.157)
      tube([[.148, 0, zc], [.153, 0, zc], [.157, 0, zc]], [.0162, .0172, .0125], waxCol, {sides: 10, capStart: true, capEnd: true});
    }, {tile: STONE_TILE}));

    // 3. Three-masted full-rigged tall ship hull, deckhouses, masts, yards, bowsprit, spanker spars & cork stopper (wood)
    // Braced ~35° (classic ship-in-a-bottle broad-reach trim) so all 8 square sails open their billowing sunlit bellies toward the viewer.
    const brace = SHIP_RECIPE.brace, cb = Math.cos(brace), sb = Math.sin(brace);
    const masts = SHIP_MASTS;

    // Split the colour boundaries at the same stations. A shared row
    // interpolates away the navy band under the knot in the macro view.
    const stations=SHIP_STATIONS, zKeel=.056;
    put(out,'china',kit.soup(at,({poly})=>{
      const rows=[[0,.62],[.32,.88],[.46,1],[.94,.93],[1,.92]];
      for(const side of [-1,1]) {
        for(const [j,paint] of [copperHull,hullStripe,hullDark,hullStripe].entries()) {
          const pts=[],tris=[];
          for(const [x,beam,sheer] of stations) {
            for(const [height,width] of [rows[j],rows[j+1]]) {
              pts.push([x,side*beam*width,zKeel+(sheer-zKeel)*height]);
            }
            const a=pts.length-4;
            if(a>=0) tris.push([a,a+1,a+3],[a,a+3,a+2]);
          }
          poly(pts,tris,paint,{nHint:[0,side,.12]});
        }
      }
    },{tile:STONE_TILE}));

    put(out, 'wood', kit.soup(at, ({poly, tube}) => {
      // Honey-teak deck top & raised stern transom plate
      const deckPts = [], deckUvs = [], deckTris = [];
      for (let i = 0; i < stations.length; i++) {
        const [x, beam, sheer] = stations[i], w = beam * SHIP_RECIPE.deckFraction, zd = sheer - SHIP_RECIPE.deckInset;
        deckPts.push([x, -w, zd], [x, w, zd]);
        deckUvs.push([x / .20, -w / .20], [x / .20, w / .20]);
      }
      for (let i = 0; i < stations.length - 1; i++) {
        const a = 2 * i, b = a + 1, c = a + 3, d = a + 2;
        deckTris.push([a, b, c], [a, c, d]);
      }
      poly(deckPts, deckTris, teak, {nHint: [0, 0, 1], uvs: deckUvs});
      const [sx0, sb0, sz0] = stations[0];
      poly([[sx0, -sb0 * .85, zKeel], [sx0, sb0 * .85, zKeel], [sx0, sb0 * .92, sz0], [sx0, -sb0 * .92, sz0]],
        [[0, 1, 2], [0, 2, 3]], hullDark, {nHint: [-1, 0, 0]});
      // Miniature deckhouses / cabin hatches
      soupBox(poly, [-.072, -.058], [-.006, .006], [.071, .077], teak, {skip: ['under'], tile: .20});
      soupBox(poly, [-.036, -.024], [-.0055, .0055], [.071, .076], teak, {skip: ['under'], tile: .20});
      soupBox(poly, [-.108, -.094], [-.007, .007], [.075, .080], darkOak, {skip: ['under'], tile: .20});

      // Bowsprit, jibboom & dolphin striker reaching into bottle shoulder
      tube(SHIP_RECIPE.bowsprit, [.0024, .0017, .0010], sparWood, {sides: 5, capStart: false, capEnd: true});
      tube([[.036, 0, .081], [.038, 0, .071]], [.0010, .0007], sparWood, {sides: 4, capStart: false, capEnd: true});

      // Three tapered masts, fighting tops, and braced square yards
      for (const m of masts) {
        tube([[m.x0, 0, m.z0], [m.xTop, 0, m.zTop]], [m.r0, m.r1], sparWood, {sides: 6, capStart: false, capEnd: true});
        const tx = mastX(m, m.topZ);
        soupBox(poly, [tx - .004, tx + .004], [-.0065, .0065], [m.topZ - .0015, m.topZ + .001], darkOak, {tile: .20});
        for (const [yz, hw] of m.yards) {
          const cx = mastX(m, yz);
          // Yard runs from port-aft (-sb, -cb) to starboard-fwd (+sb, +cb) so the sail belly opens toward (+cb, -sb)
          const pL = [cx - hw * sb, -hw * cb, yz], pR = [cx + hw * sb, hw * cb, yz];
          tube([pL, [cx, 0, yz], pR], [.0008, .0014, .0008], sparWood, {sides: 4, capStart: true, capEnd: true});
        }
      }
      // Mizzen spanker boom and gaff
      tube([[mastX(masts[2], .082), 0, .082], [-.118, 0, .084]], [.0013, .0009], sparWood, {sides: 4, capStart: false, capEnd: true});
      tube([[mastX(masts[2], .101), 0, .101], [-.114, 0, .112]], [.0012, .0008], sparWood, {sides: 4, capStart: false, capEnd: true});

      // Natural cork stopper seated inside the bottle neck (x = +0.118..+0.153)
      tube([[SHIP_RECIPE.cork, 0, zc], [.140, 0, zc], [.152, 0, zc]], [SHIP_RECIPE.corkRadius, .0152, .0160], corkCol, {sides: 10, capStart: true, capEnd: true});
    }, {tile: .25}));

    // 4. Billowing cream-linen square sails, jibs, spanker, crimson pennants, and standing rigging (cloth, DoubleSide)
    put(out, 'cloth', kit.soup(at, ({poly, tube}) => {
      // Billowing square sails hanging from each braced yard, bellies curving forward & toward viewer (+cb, -sb)
      const addSquareSail = (cx: number, yz: number, hw: number, drop: number) => {
        const nu = 4, nv = 3, colsCount = nu + 1;
        const pts = [], uvs = [], cols = [], tris = [];
        for (let iv = 0; iv <= nv; iv++) {
          const v = iv / nv;
          for (let iu = 0; iu <= nu; iu++) {
            const u = -1 + 2 * (iu / nu);
            pts.push(squareSail(cx, yz, hw, drop, u, v, sb, cb));
            uvs.push([(iu / nu) * .15, v * .15]);
            cols.push(v > .16 && v < .84 && Math.abs(u) < .78 ? sailLight : sailShade);
          }
        }
        for (let iv = 0; iv < nv; iv++) {
          for (let iu = 0; iu < nu; iu++) {
            const a = iv * colsCount + iu, b = a + 1, c = a + colsCount + 1, d = a + colsCount;
            tris.push([a, b, c], [a, c, d]);
          }
        }
        poly(pts, tris, cols, {nHint: [cb, -sb, 0], uvs});
      };
      for (const m of masts) {
        for (const [yz, hw, drop] of m.yards) addSquareSail(mastX(m, yz), yz, hw * .92, drop);
      }

      // Two triangular head-sails (inner jib & flying jib) billowing softly between foremast and bowsprit
      const addTriSail = (pTop: readonly number[], pFwd: readonly number[], pAft: readonly number[], billowY = -.004) => {
        const mid = [
          (pTop[0] + pFwd[0] + pAft[0]) / 3 + .0015,
          (pTop[1] + pFwd[1] + pAft[1]) / 3 + billowY,
          (pTop[2] + pFwd[2] + pAft[2]) / 3,
        ];
        const pts = [pTop, pFwd, pAft, mid];
        const tris = [[0, 1, 3], [1, 2, 3], [2, 0, 3]];
        poly(pts, tris, [sailShade, sailShade, sailShade, sailLight], {nHint: [0, -1, 0]});
      };
      addTriSail([mastX(masts[0], .108), 0, .108], [.038, 0, .082], [.008, -.002, .081], -.0045);
      addTriSail([mastX(masts[0], .122), 0, .122], [.058, 0, .087], [.026, -.002, .081], -.0040);

      // Trapezoidal aft spanker sail between mizzen gaff and boom
      const sp0 = [mastX(masts[2], .101), 0, .101], sp1 = [-.113, -.001, .1115];
      const sp2 = [-.116, -.003, .084], sp3 = [mastX(masts[2], .082), 0, .082];
      const spMid = [(sp0[0] + sp1[0] + sp2[0] + sp3[0]) / 4, -.0045, (sp0[2] + sp1[2] + sp2[2] + sp3[2]) / 4];
      poly([sp0, sp1, sp2, sp3, spMid], [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]],
        [sailShade, sailShade, sailShade, sailShade, sailLight], {nHint: [0, -1, 0]});

      // Crimson commissioning pennant at the mainmast truck and ensign flag off the spanker gaff peak
      poly([
        [masts[1].xTop, 0, .1368], [masts[1].xTop, 0, .1324],
        [masts[1].xTop - .014, -.0025, .1358], [masts[1].xTop - .027, .001, .1345],
      ], [[0, 1, 2], [1, 3, 2]], pennant, {nHint: [0, -1, 0]});
      poly([
        [-.114, -.001, .1125], [-.114, -.001, .1040],
        [-.128, -.0035, .1052], [-.128, -.0035, .1135],
      ], [[0, 1, 2], [0, 2, 3]], pennant, {nHint: [0, -1, 0]});

      // Standing rigging: jib stays, inter-mast stays, and port/starboard shrouds
      const stayR = .00075;
      tube([[mastX(masts[0], .126), 0, .126], [.060, 0, .087]], stayR, rigging, {sides: 3, capStart: false, capEnd: false});
      tube([[mastX(masts[0], .110), 0, .110], [.038, 0, .0815]], stayR, rigging, {sides: 3, capStart: false, capEnd: false});
      tube([[mastX(masts[1], .131), 0, .131], [mastX(masts[0], .097), 0, .097]], stayR, rigging, {sides: 3, capStart: false, capEnd: false});
      tube([[mastX(masts[1], .100), 0, .100], [mastX(masts[0], .074), 0, .074]], stayR, rigging, {sides: 3, capStart: false, capEnd: false});
      tube([[mastX(masts[2], .122), 0, .122], [mastX(masts[1], .100), 0, .100]], stayR, rigging, {sides: 3, capStart: false, capEnd: false});
      tube([[mastX(masts[2], .124), 0, .124], [-.110, 0, .079]], stayR, rigging, {sides: 3, capStart: false, capEnd: false});
      for (const m of masts) {
        const tx = mastX(m, m.topZ);
        for (const side of [-1, 1]) {
          for (const dx of [-.005, .003]) {
            tube([[tx, side * .003, m.topZ], [m.x0 + dx, side * .0145, .0735]], .00065, rigging, {sides: 3, capStart: false, capEnd: false});
          }
        }
      }
    }, {tile: .20}));

    // 5. Gilded brass ship accents, cradle studs, and braided neck collar band (metal)
    put(out, 'brass', kit.soup(at, ({poly, tube}) => {
      // Bow figurehead scroll
      tube([[.021, 0, .074], [.027, 0, .0775]], [.0018, .0011], brass, {sides: 5, capStart: false, capEnd: true});
      // Tiny cathead anchors on port & starboard bow
      for (const side of [-1, 1]) {
        tube([[.009, side * .0115, .0755], [.009, side * .0128, .0685]], [.0009, .0008], brassDark, {sides: 4, capStart: false, capEnd: true});
      }
      // Cradle chock front decorative brass pins
      for (const cx of [-.094, .028]) {
        tube([[cx, -.043, .026], [cx, -.0465, .026]], [.0022, .0016], brass, {sides: 5, capStart: false, capEnd: true});
      }
      // Gleaming braided brass collar ring hugging the bottle neck just behind the lip
      const collarR = .0204, segs = 14, cPts = [];
      for (let i = 0; i <= segs; i++) {
        const a = 2 * Math.PI * i / segs;
        cPts.push([.130, collarR * Math.cos(a), zc + collarR * Math.sin(a)]);
      }
      tube(cPts, .0018, brass, {sides: 4, capStart: false, capEnd: false});
    }, {tile: .20}));

    // Keep the thread anchored to the same rail as the full-scale pull. The
    // little free end moves without rebuilding the merged furniture mesh.
    const unit=BOTTLE_SCALE*SHIP_SCALE, datum=SHIP_STATIONS[4][2]-SHIP_RECIPE.deckInset;
    const xKnot=SHIP_STATIONS[0][0]+17.8/unit;
    const [x0,b0]=SHIP_STATIONS[3],[x1,b1]=SHIP_STATIONS[4];
    const beamAtKnot=b0+(b1-b0)*(xKnot-x0)/(x1-x0);
    const knot=[xKnot,-beamAtKnot*SHIP_RECIPE.deckFraction,datum+.98/unit];
    const [kx,ky,kz]=knot;
    const part=(name: string,surface: string,build: (tools: PolygonTools) => void)=>{
      const [g]=kit.soup(at,build,{tile:.20});
      g.userData.celestial={name,knot:at(...knot as [number, number, number])};
      put(out,surface,[g]);
    };
    part('knot','cloth',({tube})=>{
      const loop=ringLoop(16,a=>[kx+.00048*(a-Math.PI),ky+.0017*Math.cos(a*2),kz+.0017*Math.sin(a*2)]);
      tube(loop,.00086,pennant,{sides:5});
    });
    part('thread','cloth',({tube})=>{
      tube([[kx,ky-.001,kz],[kx+.002,ky-.003,kz-.002],[kx+.001,ky-.004,kz-.006],[kx+.004,ky-.005,kz-.009]],.00072,pennant,{sides:5});
    });
    // A projecting gallery wraps around both quarters. Fit each arch to
    // the next, returning the frame into the opening to meet the glass.
    const gilt=pal.colour([1.65,.81,.19],21,.05), lapis=pal.colour([.022,.072,.14],22,.025);
    const quad=[[0,1,2],[0,2,3]], lights: {pane: number[][]; nHint: readonly number[]}[]=[];
    put(out,'brass',kit.soup(at,({poly,tube})=>{
      const star=(at: (x: number, z: number, d: number) => number[],nHint: readonly number[])=>{
        const rays=[at(0,0,.0008)],tris=[];
        for(let i=0;i<16;i++){
          const a=i*Math.PI/8,r=i%2?.32:i%4?.66:1;
          rays.push(at(r*Math.cos(a),r*Math.sin(a),0));
          tris.push([0,i+1,(i+1)%16+1]);
        }
        poly(rays,tris,gilt,{nHint});
      };
      const [[stern,end],[,width]]=SHIP_RECIPE.transom;
      function gallery(at: (x: number, z: number, d?: number) => number[],start: number,stop: number,count: number,nHint: readonly number[]) {
        const step=(stop-start)/count;
        const bar=(z0: number,z1: number,paint: Colour,d0=0,d1=0)=>{
          const row=(z: number,d: number)=>[at(start-d,z,d),at(nHint[0]?stop+d:stop,z,d)];
          poly([...row(z0,d0),...row(z1,d1).reverse()],quad,paint,{nHint});
        };
        bar(.062,.063,gilt,-.002,-.0016);
        bar(.063,.067,lapis,-.0016,0);
        bar(.067,.0682,gilt,0,.00065);
        bar(.0682,.0692,brassDark,.00065,0);
        bar(.077,.078,gilt,0,.0009);
        bar(.078,.0795,brass,.0009,0);
        for(let j=0;j<count;j++){
          const c=start+(j+.5)*step, h=step*.5;
          const w=h-.00094;
          const pane=[at(c-w,.0701,-.00055),at(c+w,.0701,-.00055),
            at(c+w,.075,-.00055),at(c+w*.57,.0763,-.00055),
            at(c-w*.57,.0763,-.00055),at(c-w,.075,-.00055)];
          const frame=[at(c-h,.0692),at(c+h,.0692),at(c+h,.075),
            at(c+h,.077),at(c-h,.077),at(c-h,.075)];
          const tris=[];
          for(let i=0;i<6;i++){
            const k=(i+1)%6;
            tris.push([i,k,k+6],[i,k+6,i+6]);
          }
          poly([...frame,...pane],tris,[...frame.map(()=>gilt),...pane.map(()=>brassDark)],{nHint});
          lights.push({pane,nHint});
        }
        // Emboss the star into the sloping apron, matching the taper of
        // the two gold bands so its points seat flush against the blue.
        star((x,y,d)=>at((start+stop)/2+x*.0028,.065+y*.00195,(y*.00195-.002)*.4+d),nHint);
      }
      gallery((y,z,d=0)=>[stern-d,y,z],-width,width,5,[-1,0,0]);
      for(const side of [-1,1]){
        const nHint=[0,side,0];
        gallery((x,z,d=0)=>[x,side*(width+d),z],stern,end,3,nHint);
        // Close the forward cheeks back into the hull.
        const cheek=[[.062,-.002],[.067,0],[.0682,.00065],[.0692,0],[.077,0],[.078,.0009],[.0795,0]];
        const pts=cheek.flatMap(([z,d])=>[[end,side*.011,z],[end,side*(width+d),z]]);
        const tris=cheek.slice(1).flatMap((_,j)=>[[2*j,2*j+1,2*j+3],[2*j,2*j+3,2*j+2]]);
        poly(pts,tris,brass,{nHint:[1,0,0]});
        // A turned rail carries the red knot above the painted bulwark.
        const rail=stations.slice(1,7).map(([x,r,h])=>[x,side*r*SHIP_RECIPE.deckFraction,h-SHIP_RECIPE.deckInset+.98/unit]);
        tube(rail,.00075,gilt,{sides:5,capStart:true});
        for(const [x,y,z] of rail)
          tube([[x,y,z-.98/unit],[x,y,z]],.00066,brass,{sides:4,capEnd:false});
      }
      poly([[stern,-width,.0795],[end,-width,.0795],[end,width,.0795],[stern,width,.0795]],quad,lapis,{nHint:[0,0,1]});
      // Fit a second compass star to the navy belt by the knot.
      star((x,y,d)=>{
        const u=kx+.013+x*.0035,z=.06795+y*.00355,t=(u-x1)/(stations[5][0]-x1);
        const beam=b1+(stations[5][1]-b1)*t,sheer=stations[4][2]+(stations[5][2]-stations[4][2])*t;
        return [u,-beam*(1-.07*((z-zKeel)/(sheer-zKeel)-.46)/.48)-d,z];
      },[0,-1,0]);
    }));
    part('stern','china',({poly})=>{
      const amber=[6,.94,.059], honey=[12,2.95,.29], shade=[3.6,.61,.022];
      for(const {pane,nHint} of lights)
        poly(pane,[[0,1,2],[0,2,5],[5,2,3],[5,3,4]],[amber,amber,honey,shade,shade,honey],{nHint});
    });
    // 6. Spun 60 cm translucent blown-glass bottle shell (base x = -0.150..+0.150 scaled by BOTTLE_SCALE, routed to `furniture-glass`)
    const segs = 22, profile = BOTTLE_PROFILE;
    const spans = profile.slice(1).map(([r, x], k) => {
      const [r0, x0] = profile[k], l = Math.hypot(r - r0, x - x0);
      return l < 1e-9 ? null : [(x - x0) / l, -(r - r0) / l];
    });
    const flatN = profile.map((_, k) => {
      const [p, q] = [spans[k - 1], spans[k]], m = p && q ? [p[0] + q[0], p[1] + q[1]] : p || q || [1, 0], l = Math.hypot(...m) || 1;
      return [m[0] / l, m[1] / l];
    });
    const ring = (f: (angle: number) => number[]) => Array.from({length: segs + 1}, (_, i) => f(2 * Math.PI * i / segs));
    const rows = profile.map(([r, x]) => ring((a) => [x, r * Math.cos(a), zc + r * Math.sin(a)]));
    const normals = flatN.map(([nr, nx]) => ring((a) => [nx, nr * Math.cos(a), nr * Math.sin(a)]));
    const glassCol = (p: number[], k: number) => (k <= 3 || k >= 13 ? glassThick : glassBody)(p);
    put(out, 'glass', [kit.grid(at, rows, normals, glassCol, .35)]);
    return out;
  }
};
