import {supportingPiece} from './furniture-materials.ts';
import type {Recipes, Colour} from './model.ts';
import {STONE_TILE, halves, put} from './furniture-materials.ts';
import {V} from '../geometry.ts';
import {hash} from '../scene/noise.ts';
import {lined} from './furniture-forms.ts';
import {polylineLength, sampleSpline} from './furniture-details.ts';

export const plantsRecipes: Recipes = {
  // A lush potted English ivy (Hedera helix) standing on the left of the floor cabinet, spilling trailing shoots over its
  // terracotta pot rim and sending organic leafy vines climbing up the back wall behind it.
  'potted-ivy'(kit, e, pal) {
    const [, hy] = e.parent ? halves(supportingPiece(e)) : [.61, .175];
    const at = kit.placed(e), out = {};
    const cx = -.35, cy = .02, wallY = hy; // wall inner face sits at y = +hy
    // Warm terracotta pot with classic rolled collar rim (porcelain mesh) and dark humus soil (wood mesh).
    const clay = pal.colour([.68, .35, .21], 0, .05);
    const soil = pal.colour([.17, .12, .09], 1, .08);
    const potProf = [
      [0, 0], [.072, 0], [.072, 0], [.078, .022], [.098, .135], [.106, .142],
      [.106, .166], [.094, .166], [.089, .144], [0, .144],
    ];
    put(out, 'enamel', kit.turned(at, [cx, cy], potProf, lined(clay, 7), {segments: 10, tile: STONE_TILE}));
    // Rim-to-center profile faces upward (nz > 0) and sits strictly above the pot's 0.144 m inner ceramic bottom across its full radius.
    put(out, 'wood', kit.turned(at, [cx, cy], [[.088, .147], [.055, .152], [0, .155]], soil, {segments: 8}));

    // Climbing vines, trailing shoots, and lush 5-lobed ivy leaves in one light-weighed cloth (DoubleSide) BufferGeometry.
    const stemDark = pal.colour([.12, .24, .09], 2, .08);
    const stemYoung = pal.colour([.18, .33, .12], 3, .08);
    const leafTones = [
      pal.colour([.08, .22, .08], 4, .07),
      pal.colour([.11, .28, .10], 5, .07),
      pal.colour([.15, .34, .12], 6, .07),
      pal.colour([.20, .39, .14], 7, .07),
      pal.colour([.27, .46, .17], 8, .07), // fresh young shoot tips
    ];
    const wy = wallY - .013; // vines cling ~1.3 cm proud of the plaster wall
    // Organic, asymmetrical wall-climbing composition: lush upward and leftward sweep over the left half of the wall,
    // with one high graceful arch drifting gently right ABOVE the white orchid (keeping the orchid's sage backdrop calm and uncluttered).
    const climbVines = [
      // 1. Tall main S-curving vine weaving up above the terracotta pot
      {pts: [[cx, cy + .03, .145], [cx - .02, wy - .022, .25], [cx - .09, wy, .44], [cx - .02, wy, .70],
        [cx - .12, wy, .98], [cx - .05, wy, 1.24], [cx + .04, wy, 1.42]], r0: .0048, r1: .0020, step: .062},
      // 1a. High overarching tendril curving gracefully rightward ABOVE the white orchid's blooms
      {pts: [[cx - .08, wy, .90], [cx + .06, wy, 1.04], [cx + .22, wy, 1.15], [cx + .38, wy, 1.19], [cx + .48, wy, 1.12]], r0: .0034, r1: .0018, step: .058},
      // 1b. Upper-left offshoot fanning out from the tall main stem
      {pts: [[cx - .05, wy, .66], [cx - .20, wy, .78], [cx - .35, wy, .94], [cx - .44, wy, 1.12]], r0: .0034, r1: .0018, step: .058},
      // 2. Wide left-sweeping sinuous climber across the open sage wall left of the cabinet
      {pts: [[cx - .05, cy + .02, .148], [cx - .15, wy - .018, .24], [cx - .30, wy, .36], [cx - .46, wy, .54],
        [cx - .56, wy, .76], [cx - .64, wy, .96], [cx - .58, wy, 1.15]], r0: .0045, r1: .0020, step: .062},
      // 2a. Soft drooping side shoot on the far left
      {pts: [[cx - .44, wy, .52], [cx - .57, wy, .56], [cx - .68, wy - .008, .48], [cx - .73, wy - .014, .37]], r0: .0030, r1: .0018, step: .055},
      // 3. Mid-height leftward vine filling the lower-left transition off the pot
      {pts: [[cx - .04, cy + .03, .146], [cx - .14, wy - .012, .20], [cx - .28, wy, .25], [cx - .42, wy, .34], [cx - .50, wy, .44]], r0: .0036, r1: .0018, step: .055},
      // 4. Inner-right vertical climber rising neatly behind the pot's right shoulder (clear of the white orchid at x = +0.08)
      {pts: [[cx + .04, cy + .03, .145], [cx + .08, wy - .018, .26], [cx + .13, wy, .48], [cx + .08, wy, .72], [cx + .16, wy, .94]], r0: .0040, r1: .0018, step: .060},
    ];
    // 3 lush trailing shoots spilling over the terracotta pot rim and draping softly past the cabinet's front-left lip
    const trailVines = [
      {pts: [[cx - .03, cy - .03, .152], [cx - .08, cy - .095, .174], [cx - .11, -hy + .01, .112],
        [cx - .13, -hy - .014, .020], [cx - .14, -hy - .018, -.095]], r0: .0038, r1: .0018, step: .048},
      {pts: [[cx + .02, cy - .03, .152], [cx + .05, cy - .100, .170], [cx + .07, cy - .128, .095],
        [cx + .06, cy - .132, .025]], r0: .0035, r1: .0018, step: .048},
      {pts: [[cx - .05, cy, .152], [cx - .110, cy - .015, .170], [cx - .155, cy - .025, .095],
        [cx - .175, cy - .032, .022]], r0: .0035, r1: .0018, step: .048},
    ];

    put(out, 'cloth', kit.soup(at, ({poly, tube}) => {
      let leafId = 1;
      const rng = (k: number) => hash(pal.seed * 41 + k, 29);
      const addIvyLeaf = (pos: readonly number[], dir: readonly number[], outHint: readonly number[], size: number, tone: Colour, maxY = wallY - .004) => {
        const up = V.len(dir) > 1e-6 ? V.norm(dir) : [0, 0, 1];
        const ref = V.len(outHint) > 1e-6 ? V.norm(outHint) : [0, -1, 0];
        let right = V.cross(up, ref);
        if (V.len(right) < 1e-4) right = V.cross(up, [1, 0, 0]);
        right = V.norm(right);
        const fwd = V.norm(V.cross(right, up));
        // Classic 5-lobed English ivy (Hedera helix) star-heart silhouette with concave sinuses between lobe tips and subtle midrib fold
        const raw = [
          [0, .38, -.05],        // 0: midrib center (gently cupped)
          [0, .06, .01],         // 1: cordate base notch
          [-.42, .06, .05],      // 2: lower-left basal lobe tip
          [-.26, .28, .02],      // 3: left lower sinus (indented)
          [-.58, .54, .08],      // 4: upper-left lateral lobe tip
          [-.22, .64, .01],      // 5: left upper sinus (indented)
          [0, 1.04, -.06],       // 6: pointed central apex tip
          [.22, .64, .01],       // 7: right upper sinus (indented)
          [.58, .54, .08],       // 8: upper-right lateral lobe tip
          [.26, .28, .02],       // 9: right lower sinus (indented)
          [.42, .06, .05],       // 10: lower-right basal lobe tip
        ];
        const pts = raw.map(([u, v, w]) => {
          const p = V.add(V.add(V.add(pos, right, u * size), up, v * size), fwd, w * size);
          if (p[1] > maxY) p[1] = maxY; // never clip into the plaster wall
          return p;
        });
        const uvs = raw.map(([u, v]) => [(u + .6) * size / .3, v * size / .3]);
        const tris = [
          [0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 5], [0, 5, 6],
          [0, 6, 7], [0, 7, 8], [0, 8, 9], [0, 9, 10], [0, 10, 1],
        ];
        poly(pts, tris, tone, {nHint: [0, -1, .2], uvs});
      };

      const drawVine = (v: typeof climbVines[number], isWall: boolean) => {
        const samples = sampleSpline(v.pts, isWall ? 2 : 2);
        const radii = samples.map((_, i) => v.r0 + (v.r1 - v.r0) * (i / Math.max(1, samples.length - 1)));
        tube(samples, radii, isWall ? stemDark : stemYoung, {sides: 3, capStart: false, capEnd: true});
        let acc = .018, side = 1;
        const totalLen = polylineLength(samples);
        let walked = 0;
        for (let i = 1; i < samples.length; i++) {
          const seg = V.sub(samples[i], samples[i - 1]), sl = V.len(seg);
          if (sl < 1e-6) continue;
          const tan = V.scale(seg, 1 / sl);
          let distInSeg = acc;
          while (distInSeg <= sl) {
            const k = leafId++ * 13;
            const frac = (walked + distInSeg) / Math.max(totalLen, .01);
            const p = V.add(samples[i - 1], tan, distInSeg);
            const sgn = side; side = -side;
            const spread = .46 + .36 * rng(k + 1);
            const outward = isWall ? -.32 - .24 * rng(k + 2) : -.50 - .22 * rng(k + 2);
            const lDir = isWall
              ? V.norm([tan[0] * .62 + sgn * spread, outward, tan[2] * .62 + (rng(k + 3) - .42) * .36])
              : V.norm([tan[0] * .38 + sgn * .66, outward, tan[2] * .55 - .30]);
            const anchor = V.add(p, lDir, .005);
            const mature = 1 - .40 * frac;
            // Fuller, lusher mature ivy leaves (5–8 cm) tapering cleanly toward young shoots
            const size = (.050 + .030 * rng(k + 4)) * mature;
            const toneIdx = frac > .80 ? 4 : Math.min(3, Math.floor(rng(k + 5) * 4));
            addIvyLeaf(anchor, lDir, [sgn * .18, -1, .24], size, leafTones[toneIdx]);
            distInSeg += v.step * (.82 + .34 * rng(k + 6));
          }
          acc = distInSeg - sl;
          walked += sl;
        }
        const last = samples[samples.length - 1], prev = samples[samples.length - 2];
        const tipTan = V.norm(V.sub(last, prev));
        addIvyLeaf(last, V.norm([tipTan[0], -.30, tipTan[2]]), [0, -1, .22], .038, leafTones[4]);
      };

      for (const v of climbVines) drawVine(v, true);
      for (const v of trailVines) drawVine(v, false);

      // Lush bushy crown of leaves tucked densely around the terracotta pot rim
      for (let i = 0; i < 18; i++) {
        const k = (leafId++ * 17) + 99;
        const ang = (i / 18) * Math.PI * 2 + (rng(k) - .5) * .28;
        const r = .026 + .056 * rng(k + 1);
        const pos = [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, .150 + .028 * rng(k + 2)];
        const dir = V.norm([Math.cos(ang) * .85, Math.sin(ang) * .85, .28 + .42 * rng(k + 3)]);
        const size = .052 + .024 * rng(k + 4);
        addIvyLeaf(pos, dir, [Math.cos(ang) * .2, Math.sin(ang) * .2 - .5, .85], size, leafTones[Math.floor(rng(k + 5) * 4)]);
      }
    }, {tile: .35}));
    return out;
  },
  // A potted Phalaenopsis moth orchid on the right side of the floor cabinet: glazed ceramic cachepot, arching basal rosette
  // of broad glossy leaves, slender bamboo support stake, gracefully curving flower spike, sculptural 5-petal moth-shaped
  // blossoms with contrasting central labellum, and unopened buds. White (`study-orchid-white`) or light purple (`study-orchid-purple`).
  'moth-orchid'(kit, e, pal) {
    const isPurple = /purple/i.test(e.id) || (!/white/i.test(e.id) && (e.index || 0) % 2 === 1);
    const cx = isPurple ? .40 : .09, cy = isPurple ? -.01 : .01, rot = isPurple ? .18 : -.12;
    const baseAt = kit.moved(kit.placed(e), [cx, cy, 0], {turn: rot}), out = {};

    // Sleek glazed ceramic cachepot (soft celadon stoneware for white orchid, warm cream-linen glaze for purple orchid)
    const potCol = isPurple ? pal.colour([.92, .90, .85], 0, .025) : pal.colour([.75, .81, .78], 0, .025);
    const barkCol = pal.colour([.20, .14, .10], 1, .08);
    const stakeCol = pal.colour([.60, .50, .30], 2, .05);
    const potProf = [
      [0, 0], [.054, 0], [.054, 0], [.066, .028], [.072, .085], [.073, .122],
      [.066, .125], [.062, .112], [0, .112],
    ];
    put(out, 'enamel', kit.turned(baseAt, [0, 0], potProf, lined(potCol, 6), {segments: 10, tile: STONE_TILE}));
    put(out, 'wood', [
      // Rim-to-center profile faces upward (nz > 0) and sits strictly above the pot's 0.112 m inner ceramic bottom across its full radius.
      ...kit.turned(baseAt, [0, 0], [[.061, .114], [.040, .117], [0, .119]], barkCol, {segments: 8}),
      // slender bamboo support stake rising behind the lower flower spike
      ...kit.roll(baseAt, [-.008, .014, .114], [-.005, .018, isPurple ? .36 : .34], .0030, stakeCol, {sides: 4}),
    ]);

    // Botanical palette for leaves, stems, petals, contrasting labellum (lip), and buds
    const leafDark = pal.colour([.12, .29, .11], 3, .06);
    const leafMid = pal.colour([.16, .35, .14], 4, .06);
    const spikeCol = pal.colour([.14, .29, .12], 5, .06);
    const petalOuter = isPurple ? pal.colour([.83, .60, .93], 6, .035) : pal.colour([.98, .97, .95], 6, .016);
    const petalInner = isPurple ? pal.colour([.70, .46, .84], 7, .035) : pal.colour([.92, .91, .87], 7, .016);
    const lipCol = isPurple ? pal.colour([.58, .15, .54], 8, .04) : pal.colour([.96, .74, .12], 8, .04);
    const throatCol = isPurple ? pal.colour([.94, .78, .28], 9, .04) : pal.colour([.88, .42, .38], 9, .04);
    const budCol = isPurple ? pal.colour([.66, .48, .74], 10, .04) : pal.colour([.86, .91, .82], 10, .03);

    put(out, 'cloth', kit.soup(baseAt, ({poly, tube}) => {
      // 1. Basal rosette of 5 broad, fleshy, arching oblong Phalaenopsis leaves with crisp V-fold midrib
      const leaves = isPurple
        ? [[-2.35, .175, .054, .34], [-1.05, .190, .058, .28], [.22, .185, .056, .26], [1.55, .165, .050, .36], [2.75, .145, .046, .44]]
        : [[-2.60, .165, .052, .36], [-1.35, .188, .058, .27], [-.05, .182, .056, .28], [1.22, .168, .052, .34], [2.42, .142, .046, .42]];
      leaves.forEach(([ang, len, maxW, lift], li) => {
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const rx = -sa, ry = ca;
        const segs = 4, pts = [], uvs = [], tris = [];
        for (let s = 0; s <= segs; s++) {
          const t = s / segs;
          const reach = .010 + len * Math.sin(t * Math.PI * .54);
          const archZ = .112 + lift * len * Math.sin(t * Math.PI * .78) - .042 * t * t;
          const w = maxW * .5 * Math.sin(Math.pow(t, .72) * Math.PI);
          const vDip = .008 * Math.sin(t * Math.PI);
          const cx0 = ca * reach, cy0 = sa * reach;
          pts.push(
            [cx0 - rx * w, cy0 - ry * w, archZ + vDip],
            [cx0, cy0, archZ],
            [cx0 + rx * w, cy0 + ry * w, archZ + vDip],
          );
          uvs.push([0, t * len / .3], [.5 * maxW / .3, t * len / .3], [maxW / .3, t * len / .3]);
          if (s > 0) {
            const p = (s - 1) * 3, c = s * 3;
            tris.push([p, p + 1, c + 1], [p, c + 1, c], [p + 1, p + 2, c + 2], [p + 1, c + 2, c + 1]);
          }
        }
        poly(pts, tris, li % 2 === 0 ? leafDark : leafMid, {nHint: [0, 0, 1], uvs});
      });

      // 2. Sculptural 5-petal moth orchid blossom (3 sepals + 2 wide moth-wing lateral petals + 3-lobed central labellum)
      const addBloom = (pos: readonly number[], forward: readonly number[], upRef: readonly number[], scale: number) => {
        const fwd = V.norm(forward);
        let right = V.cross(fwd, upRef);
        if (V.len(right) < 1e-4) right = V.cross(fwd, [0, 0, 1]);
        right = V.norm(right);
        const up = V.norm(V.cross(right, fwd));
        const atBloom = (u: number, v: number, w: number) => V.add(V.add(V.add(pos, right, u * scale), up, v * scale), fwd, w * scale);

        // Lean 7-vertex / 5-triangle rounded oval/wing petal with soft forward cup
        const addPetal = (angle: number, len: number, wid: number, cup: number, zBack: number, cols: Colour[]) => {
          const ca = Math.cos(angle), sa = Math.sin(angle);
          const pu = (x: number, y: number) => x * ca - y * sa, pv = (x: number, y: number) => x * sa + y * ca;
          const local = [
            [0, .04, zBack],                           // 0: narrow base
            [-wid * .85, len * .38, zBack + cup * .7], // 1: mid-left
            [-wid * .62, len * .88, zBack + cup * .8], // 2: upper-left
            [0, len, zBack + cup * .5],                // 3: rounded apex
            [wid * .62, len * .88, zBack + cup * .8],  // 4: upper-right
            [wid * .85, len * .38, zBack + cup * .7],  // 5: mid-right
            [0, len * .48, zBack + cup * .2],          // 6: petal heart
          ];
          const pts = local.map(([x, y, z]) => atBloom(pu(x, y), pv(x, y), z));
          const uvs = local.map(([x, y]) => [(x + 1) * scale / .25, y * scale / .25]);
          const vertCols = local.map((_, i) => i === 0 || i === 6 ? cols[1] : cols[0]);
          const tris = [[6, 0, 1], [6, 1, 2], [6, 2, 3], [6, 3, 4], [6, 4, 5], [6, 5, 0]];
          poly(pts, tris, vertCols, {nHint: fwd, uvs});
        };

        // Dorsal sepal (top upright) + 2 lower lateral sepals (behind the wide moth wings)
        addPetal(0, .92, .44, .12, -.05, [petalOuter, petalInner]);
        addPetal(2.44, .84, .38, .10, -.07, [petalOuter, petalInner]);
        addPetal(-2.44, .84, .38, .10, -.07, [petalOuter, petalInner]);
        // 2 wide rounded "moth-wing" lateral petals (iconic Phalaenopsis silhouette, slightly forward of sepals)
        addPetal(1.36, 1.02, .68, .18, .03, [petalOuter, petalInner]);
        addPetal(-1.36, 1.02, .68, .18, .03, [petalOuter, petalInner]);

        // Protruding 3-lobed central labellum (lip) + bright throat crest
        const lipPts = [
          atBloom(0, .02, .05),
          atBloom(-.23, -.04, .22),
          atBloom(-.14, -.34, .26),
          atBloom(0, -.54, .18),
          atBloom(.14, -.34, .26),
          atBloom(.23, -.04, .22),
          atBloom(0, -.18, .30),
        ];
        poly(lipPts, [[6, 0, 1], [6, 1, 2], [6, 2, 3], [6, 3, 4], [6, 4, 5], [6, 5, 0]], lipCol, {nHint: fwd});
        const thPts = [
          atBloom(0, .14, .16), atBloom(-.10, -.02, .20), atBloom(0, -.12, .24), atBloom(.10, -.02, .20),
        ];
        poly(thPts, [[0, 1, 2], [0, 2, 3]], throatCol, {nHint: fwd});
      };

      // Plump unopened teardrop bud near the arching spike tip
      const addBud = (pos: readonly number[], dir: readonly number[], size: number) => {
        const d = V.norm(dir);
        const r1 = V.norm(V.cross(d, Math.abs(d[2]) < .9 ? [0, 0, 1] : [1, 0, 0]));
        const r2v = V.norm(V.cross(d, r1));
        const base = pos, tip = V.add(pos, d, size * 1.45), mid = V.add(pos, d, size * .62), rad = size * .52;
        const ring = [0, 1, 2, 3].map(k => {
          const a = k * Math.PI / 2;
          return V.add(V.add(mid, r1, Math.cos(a) * rad), r2v, Math.sin(a) * rad);
        });
        const pts = [base, ...ring, tip], tris = [];
        for (let k = 0; k < 4; k++) { const kn = (k + 1) % 4; tris.push([0, 1 + kn, 1 + k], [5, 1 + k, 1 + kn]); }
        poly(pts, tris, budCol);
      };

      // 3. Gracefully arching main flower spike (and secondary branch on the light purple orchid)
      const drawSpike = (ctrl: readonly (readonly number[])[], bloomTs: readonly (readonly number[])[], budTs: readonly (readonly number[])[], archSign: number) => {
        const samples = sampleSpline(ctrl, 3);
        const radii = samples.map((_, i) => .0038 - .0019 * (i / Math.max(1, samples.length - 1)));
        tube(samples, radii, spikeCol, {sides: 4, capStart: false, capEnd: true});
        const sampleAt = (t: number) => {
          const f = Math.max(0, Math.min(1, t)) * (samples.length - 1);
          const i = Math.min(samples.length - 2, Math.floor(f)), a = f - i;
          const p = V.add(samples[i], V.sub(samples[i + 1], samples[i]), a);
          const tan = V.norm(V.sub(samples[i + 1], samples[i]));
          return {p, tan};
        };
        bloomTs.forEach(([t, side, sc], bi) => {
          const {p} = sampleAt(t);
          const pedDir = V.norm([side * .50 + archSign * .12, -.82, .12 - bi * .03]);
          const bPos = V.add(p, pedDir, .022);
          tube([p, bPos], [.0020, .0015], spikeCol, {sides: 3, capStart: false, capEnd: false});
          const faceFwd = V.norm([side * .30 + archSign * .08, -.94, -.14 - .025 * bi]);
          addBloom(bPos, faceFwd, [0, 0, 1], sc);
        });
        budTs.forEach(([t, side, sz]) => {
          const {p, tan} = sampleAt(t);
          const dir = V.norm([tan[0] * .6 + side * .35, -.55, tan[2] * .6 - .25]);
          const bPos = V.add(p, dir, .012);
          tube([p, bPos], [.0016, .0012], spikeCol, {sides: 3, capStart: false, capEnd: false});
          addBud(bPos, dir, sz);
        });
      };

      if (!isPurple) {
        // White moth orchid: graceful fountain arch leaning gently left-forward, 6 crisp blooms + 2 buds
        drawSpike(
          [[0, .008, .112], [-.004, .012, .27], [-.014, .006, .41], [-.048, -.032, .495], [-.108, -.072, .505], [-.162, -.100, .462]],
          [[.46, 1, .044], [.55, -1, .045], [.64, 1, .044], [.73, -1, .042], [.82, 1, .040], [.90, -1, .037]],
          [[.95, 1, .015], [.99, -.4, .011]],
          -1,
        );
      } else {
        // Light purple moth orchid: slightly taller arch leaning gently right-forward, 6 main blooms + 2 side-branch blooms + 3 buds
        drawSpike(
          [[0, .008, .112], [.005, .014, .28], [.018, .008, .44], [.058, -.026, .535], [.122, -.068, .548], [.178, -.098, .502]],
          [[.44, -1, .045], [.53, 1, .046], [.62, -1, .045], [.71, 1, .043], [.80, -1, .041], [.89, 1, .038]],
          [[.95, -1, .015], [.99, .3, .011]],
          1,
        );
        // Short graceful secondary branch off the mid-stem with 2 extra lavender blooms + 1 bud
        drawSpike(
          [[.012, .010, .36], [-.032, -.018, .420], [-.078, -.048, .435], [-.108, -.068, .410]],
          [[.52, -1, .040], [.78, 1, .037]],
          [[.96, -.4, .012]],
          -1,
        );
      }
    }, {tile: .30}));
    return out;
  }
};
