import {context2d} from '../shared-painter/canvas.ts';
// Deterministic Canvas 2D heritage wallpaper generators for public/assets/lakeside-interior-v1/.
// Runs offline inside headless Chromium (scripts/prepare-interior-assets.ts).
// Every pattern is drawn with exact toroidal wraparound and finished with subtle matte rag-paper grain
// so 2×2 tiling shows zero edge seams and walls read as tactile printed heritage paper under vertex-baked light.

const TAU = Math.PI * 2;
const clamp = (v: number, lo = 0, hi = 255) => Math.max(lo, Math.min(hi, v));
const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };

function hash2(ix: number, iy: number, seed: number) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function tileNoise(u: number, v: number, px: number, py: number, seed: number) {
  const fx = ((u % 1) + 1) % 1 * px, fy = ((v % 1) + 1) % 1 * py;
  const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = smooth(fx - x0), ty = smooth(fy - y0);
  const x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
  const a = hash2(x0 % px, y0 % py, seed), b = hash2(x1, y0 % py, seed);
  const c = hash2(x0 % px, y1, seed), d = hash2(x1, y1, seed);
  return (a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * ty;
}

function fbmTile(u: number, v: number, px: number, py: number, octaves: number, seed: number) {
  let sum = 0, amp = .5, norm = 0, sx = px, sy = py;
  for (let o = 0; o < octaves; o++) {
    sum += amp * tileNoise(u, v, sx, sy, seed + o * 97);
    norm += amp; amp *= .5; sx *= 2; sy *= 2;
  }
  return sum / norm;
}

// Execute a drawing callback across all 9 toroidal wrap offsets so motifs crossing tile borders stay seamlessly periodic.
function drawWrapped(g: CanvasRenderingContext2D, size: number, drawFn: () => void) {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      g.save();
      g.translate(dx * size, dy * size);
      drawFn();
      g.restore();
    }
  }
}

// Overlay subtle matte cotton-rag paper fibers and organic block-print ink breath onto a drawn wallpaper canvas.
function applyPaperGrain(canvas: HTMLCanvasElement, seed: number, {broad = 6.5, fiber = 5.0, laid = 2.4, weave = 0} = {}) {
  const size = canvas.width;
  const g = context2d(canvas, {willReadFrequently: true});
  const img = g.getImageData(0, 0, size, size), d = img.data;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const b = (fbmTile(u, v, 8, 8, 3, seed + 11) - .5) * broad;
      const f = (tileNoise(u, v, 64, 64, seed + 37) - .5) * fiber + (tileNoise(u, v, 192, 192, seed + 71) - .5) * (fiber * .55);
      const l = (tileNoise(u, v, 128, 16, seed + 103) - .5) * laid;
      const w = weave > 0
        ? ((Math.sin(u * size * .7854) * .5 + Math.sin(v * size * .7854) * .5) * weave + (tileNoise(u, v, 96, 12, seed + 131) - .5) * weave * 1.4)
        : 0;
      const delta = b + f + l + w;
      const i = (y * size + x) * 4;
      d[i]     = clamp(Math.round(d[i] + delta));
      d[i + 1] = clamp(Math.round(d[i + 1] + delta * .98));
      d[i + 2] = clamp(Math.round(d[i + 2] + delta * .94));
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return canvas;
}

// 1. Heritage Linen Ticking Stripe (512 × 512, 0.72 m tile = 4 repeats of 18 cm).
// Warm oat-linen rag paper with woven muted sage-slate main bands, twin flanking hairline stripes,
// diagonal twill micro-weave inside the bands, and subtle midpoint stitched pin-stripes.
export function paintWallpaperStripe(size: number, seed: number) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = context2d(c, {willReadFrequently: true});
  const img = g.createImageData(size, size), d = img.data;
  const repeats = 4;
  // Ground: warm oat linen (#ece4d5)
  const bg = [235, 227, 212];
  // Main stripe ink: muted heritage sage-slate (#85928a), accent hairline (#9aa69d)
  const inkMain = [133, 147, 138];
  const inkFine = [156, 168, 160];
  const inkPin  = [178, 185, 177];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const cell = (u * repeats) % 1;
      const dist = Math.min(cell, 1 - cell);            // distance from main band center [0, 0.5]
      const midDist = Math.abs(cell - .5);              // distance from midpoint pin-stripe

      // Subtle woven linen warp/weft thread structure across the whole tile.
      const warp = Math.sin(u * 160 * TAU) * .5 + .5;
      const weft = Math.sin(v * 160 * TAU) * .5 + .5;
      const linen = (warp * .55 + weft * .45 - .5) * 7.5;
      const slub = (fbmTile(u, v, 10, 40, 3, seed + 17) - .5) * 7.0
        + (fbmTile(u, v, 40, 10, 2, seed + 43) - .5) * 4.5;

      // Diagonal twill weave visible inside printed ticking bands.
      const twill = .5 + .5 * Math.sin(((u * 128 + v * 128) % 1) * TAU);
      const inkVar = .90 + .16 * twill + (fbmTile(u, v, 12, 24, 2, seed + 61) - .5) * .12;

      let r = bg[0], gr = bg[1], b = bg[2];

      // Main center ticking band (half-width ~0.072 of repeat ≈ 2.6 cm wide) with crisp woven edge.
      const mainMix = 1 - smooth((dist - .064) / .012);
      // Twin flanking fine stripes at dist ~0.125 and ~0.172.
      const fine1 = 1 - smooth((Math.abs(dist - .126) - .011) / .008);
      const fine2 = 1 - smooth((Math.abs(dist - .175) - .007) / .007);
      // Delicate dashed woven pin-stripe at the midpoint (cell = 0.5).
      const dash = smooth(Math.sin(v * 48 * TAU) * .6 + .55);
      const pinMix = (1 - smooth((midDist - .007) / .006)) * (.35 + .65 * dash);

      const mixColor = (target: number[], amount: number) => {
        const a = Math.max(0, Math.min(1, amount * inkVar));
        r  = r  + (target[0] - r)  * a;
        gr = gr + (target[1] - gr) * a;
        b  = b  + (target[2] - b)  * a;
      };
      if (mainMix > 0) mixColor(inkMain, mainMix * .88);
      if (fine1 > 0)   mixColor(inkFine, fine1 * .78);
      if (fine2 > 0)   mixColor(inkFine, fine2 * .60);
      if (pinMix > 0)  mixColor(inkPin,  pinMix * .52);

      const grain = linen + slub + (tileNoise(u, v, 128, 128, seed + 89) - .5) * 4.5;
      const i = (y * size + x) * 4;
      d[i]     = clamp(Math.round(r  + grain));
      d[i + 1] = clamp(Math.round(gr + grain * .98));
      d[i + 2] = clamp(Math.round(b  + grain * .94));
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

// Draw one slender lanceolate willow leaf along `angle` of length `len` and max width `wid`.
function drawWillowLeaf(g: CanvasRenderingContext2D, x: number, y: number, angle: number, len: number, wid: number, fill: string, vein: string | null) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(len * .28, -wid, len * .74, -wid * .72, len, 0);
  g.bezierCurveTo(len * .74, wid * .72, len * .28, wid, 0, 0);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (vein) {
    g.beginPath();
    g.moveTo(len * .08, 0);
    g.quadraticCurveTo(len * .52, -wid * .08, len * .88, 0);
    g.strokeStyle = vein;
    g.lineWidth = Math.max(1, wid * .14);
    g.lineCap = 'round';
    g.stroke();
  }
  g.restore();
}

// Draw a soft five-petal heritage blossom with a warm stamen center.
function drawBlossom(g: CanvasRenderingContext2D, x: number, y: number, radius: number, petalColor: string, centerColor: string, rot = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.fillStyle = petalColor;
  for (let k = 0; k < 5; k++) {
    const a = k * TAU / 5;
    g.beginPath();
    g.ellipse(Math.cos(a) * radius * .55, Math.sin(a) * radius * .55, radius * .46, radius * .33, a, 0, TAU);
    g.fill();
  }
  g.beginPath();
  g.arc(0, 0, radius * .26, 0, TAU);
  g.fillStyle = centerColor;
  g.fill();
  g.restore();
}

// 2. Arts & Crafts Willow Botanical (1024 × 1024, 0.92 m tile).
// Soft celadon-sage matte paper with layered silhouette foliage, intertwining periodic S-curve willow vines,
// two-tone olive-sage willow leaves with fine light midribs, and delicate cream & dusty-rose woodland buds.
export function paintWallpaperBotanical(size: number, seed: number) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = context2d(c, {willReadFrequently: true});
  const s = size / 1024;

  // Matte celadon-sage ground (#ccd4c4)
  g.fillStyle = '#ccd4c4';
  g.fillRect(0, 0, size, size);

  // Layer 1: Pale background silhouette sprigs for quiet Morris-style depth.
  const ghostVines = [
    {x0: 128, amp: 56, freq: 1, phase: .4},
    {x0: 384, amp: 62, freq: 1, phase: 2.3},
    {x0: 640, amp: 54, freq: 1, phase: 4.1},
    {x0: 896, amp: 60, freq: 1, phase: 1.2},
  ];
  drawWrapped(g, size, () => {
    g.lineCap = 'round';
    for (let vi = 0; vi < ghostVines.length; vi++) {
      const v = ghostVines[vi];
      g.beginPath();
      const steps = 48;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, y = t * size;
        const x = (v.x0 + Math.sin(t * TAU * v.freq + v.phase) * v.amp) * s;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.strokeStyle = 'rgba(222, 229, 214, 0.72)';
      g.lineWidth = 4.5 * s;
      g.stroke();

      for (let k = 0; k < 14; k++) {
        const t = (k + .5) / 14, y = t * size;
        const x = (v.x0 + Math.sin(t * TAU * v.freq + v.phase) * v.amp) * s;
        const dx = Math.cos(t * TAU * v.freq + v.phase) * v.amp * TAU * v.freq;
        const stemAng = Math.atan2(1024, dx);
        const side = k % 2 === 0 ? 1 : -1;
        const leafAng = stemAng + side * (.78 + .18 * hash2(vi, k, seed + 5));
        drawWillowLeaf(g, x, y, leafAng, (56 + 16 * hash2(vi, k, seed + 9)) * s, (13 + 3 * hash2(vi, k, seed + 13)) * s,
          'rgba(218, 226, 210, 0.78)', null);
      }
    }
  });

  // Layer 2 & 3: Primary intertwining willow vines, leaves, and woodland buds.
  const vines = [
    {x0: 145, amp: 74, phase: .2,  tone: '#758864', deep: '#627654'},
    {x0: 400, amp: 82, phase: 3.3, tone: '#6c805d', deep: '#5b6f4e'},
    {x0: 660, amp: 76, phase: 1.7, tone: '#788b68', deep: '#647857'},
    {x0: 915, amp: 78, phase: 4.8, tone: '#6f8260', deep: '#5d7150'},
  ];

  drawWrapped(g, size, () => {
    g.lineCap = 'round';
    for (let vi = 0; vi < vines.length; vi++) {
      const v = vines[vi];
      // Main undulating stem (periodic over y ∈ [0, size]).
      g.beginPath();
      const steps = 64;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, y = t * size;
        const x = (v.x0 + Math.sin(t * TAU + v.phase) * v.amp + Math.sin(t * TAU * 2 + v.phase * 1.3) * 14) * s;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.strokeStyle = '#6c7a5d';
      g.lineWidth = 4.2 * s;
      g.stroke();

      // Willow leaf sprays & curling side shoots along each vine.
      const nodes = 16;
      for (let k = 0; k < nodes; k++) {
        const t = (k + .35) / nodes, y = t * size;
        const x = (v.x0 + Math.sin(t * TAU + v.phase) * v.amp + Math.sin(t * TAU * 2 + v.phase * 1.3) * 14) * s;
        const dx = Math.cos(t * TAU + v.phase) * v.amp * TAU + Math.cos(t * TAU * 2 + v.phase * 1.3) * 28 * TAU;
        const stemAng = Math.atan2(1024, dx);
        const side = (k + vi) % 2 === 0 ? 1 : -1;
        const r1 = hash2(vi, k, seed + 21), r2 = hash2(vi, k, seed + 37);

        // Short side twig
        const twigLen = (36 + 24 * r1) * s;
        const twigAng = stemAng + side * (.68 + .32 * r2);
        const tx = x + Math.cos(twigAng) * twigLen;
        const ty = y + Math.sin(twigAng) * twigLen;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo((x + tx) * .5 + side * 8 * s, (y + ty) * .5 - 6 * s, tx, ty);
        g.strokeStyle = '#718061';
        g.lineWidth = 2.4 * s;
        g.stroke();

        // Pair of primary willow leaves + delicate accent leaf
        const lenA = (62 + 22 * r1) * s, widA = (13.5 + 3.5 * r2) * s;
        drawWillowLeaf(g, x + Math.cos(twigAng) * twigLen * .45, y + Math.sin(twigAng) * twigLen * .45,
          twigAng + side * .38, lenA * .82, widA * .9, v.deep, 'rgba(196, 208, 184, 0.65)');
        drawWillowLeaf(g, tx, ty, twigAng - side * .12, lenA, widA, v.tone, 'rgba(202, 213, 190, 0.7)');
        drawWillowLeaf(g, x, y, stemAng - side * (.62 + .25 * r1), lenA * .72, widA * .82,
          k % 3 === 0 ? v.deep : '#859775', 'rgba(204, 214, 192, 0.55)');

        // Woodland blossoms and small rose buds at every 4th node.
        if ((k + vi * 2) % 4 === 1) {
          const bx = tx + Math.cos(twigAng + side * .45) * 22 * s;
          const by = ty + Math.sin(twigAng + side * .45) * 22 * s;
          g.beginPath();
          g.moveTo(tx, ty); g.lineTo(bx, by);
          g.strokeStyle = '#738263'; g.lineWidth = 1.8 * s; g.stroke();
          drawBlossom(g, bx, by, (14 + 3 * r2) * s, '#f2ead6', '#c59d59', r1 * TAU);
        } else if ((k + vi * 2) % 4 === 3) {
          const bx = x + Math.cos(stemAng - side * 1.15) * 34 * s;
          const by = y + Math.sin(stemAng - side * 1.15) * 34 * s;
          g.beginPath();
          g.moveTo(x, y); g.lineTo(bx, by);
          g.strokeStyle = '#738263'; g.lineWidth = 1.6 * s; g.stroke();
          // Tiny dusty-rose bud
          drawWillowLeaf(g, bx - Math.cos(stemAng - side * 1.15) * 3 * s, by - Math.sin(stemAng - side * 1.15) * 3 * s,
            stemAng - side * 1.15, 16 * s, 6.2 * s, '#c88b7d', '#e4bfb4');
        }
      }
    }
  });

  return applyPaperGrain(c, seed, {broad: 6.5, fiber: 5.2, laid: 2.2});
}

// 3. Meadow Wildflower Sprig (512 × 512, 0.68 m tile).
// Warm cream-parchment matte rag paper with a half-drop staggered grid of delicate cottage wildflower sprigs
// (dusty rose blossoms, pale lake-blue forget-me-nots, slender sage stems/leaves, and ochre seed dots).
export function paintWallpaperSprig(size: number, seed: number) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = context2d(c, {willReadFrequently: true});
  const s = size / 512;

  // Warm cream-parchment rag paper ground (#ede5d6)
  g.fillStyle = '#ede5d6';
  g.fillRect(0, 0, size, size);

  const cols = 4, rows = 4, cellW = size / cols, cellH = size / rows;

  const drawRoseSprig = (cx: number, cy: number, flip: number, rot: number, sc: number) => {
    g.save();
    g.translate(cx, cy);
    g.rotate(rot);
    g.scale(flip * sc, sc);
    // Curved slender stem
    g.beginPath();
    g.moveTo(-4 * s, 30 * s);
    g.bezierCurveTo(-12 * s, 10 * s, 8 * s, -8 * s, 3 * s, -26 * s);
    g.strokeStyle = '#7d9070';
    g.lineWidth = 2.1 * s;
    g.lineCap = 'round';
    g.stroke();
    // Side bud stem
    g.beginPath();
    g.moveTo(-2 * s, 4 * s);
    g.quadraticCurveTo(12 * s, -2 * s, 17 * s, -11 * s);
    g.strokeStyle = '#849677';
    g.lineWidth = 1.6 * s;
    g.stroke();
    // Sage leaves
    drawWillowLeaf(g, -6 * s, 16 * s, -2.35, 22 * s, 5.2 * s, '#859877', '#b2c0a5');
    drawWillowLeaf(g, -3 * s, 8 * s, -.42, 20 * s, 4.8 * s, '#778b6a', '#a9b89c');
    drawWillowLeaf(g, 1 * s, -6 * s, -2.55, 16 * s, 4.0 * s, '#8f9f81', null);
    // Main dusty-rose blossom & side bud
    drawBlossom(g, 3 * s, -26 * s, 10.5 * s, '#c88378', '#e3c079', .35);
    drawBlossom(g, 17 * s, -12 * s, 6.2 * s, '#d49a8f', '#e5c88a', 1.1);
    g.restore();
  };

  const drawBlueSprig = (cx: number, cy: number, flip: number, rot: number, sc: number) => {
    g.save();
    g.translate(cx, cy);
    g.rotate(rot);
    g.scale(flip * sc, sc);
    // Delicate forked meadow stem
    g.beginPath();
    g.moveTo(2 * s, 28 * s);
    g.bezierCurveTo(10 * s, 8 * s, -6 * s, -6 * s, -2 * s, -24 * s);
    g.strokeStyle = '#7c8f72';
    g.lineWidth = 1.9 * s;
    g.lineCap = 'round';
    g.stroke();
    g.beginPath();
    g.moveTo(3 * s, 5 * s);
    g.quadraticCurveTo(-11 * s, -3 * s, -16 * s, -13 * s);
    g.strokeStyle = '#839579';
    g.lineWidth = 1.5 * s;
    g.stroke();
    // Slender leaves
    drawWillowLeaf(g, 5 * s, 15 * s, -.72, 20 * s, 4.4 * s, '#839678', '#b0beaa');
    drawWillowLeaf(g, 2 * s, 6 * s, -2.55, 18 * s, 4.2 * s, '#778a6d', null);
    // Small cluster of pale lake-blue forget-me-not flowers
    drawBlossom(g, -2 * s, -24 * s, 8.2 * s, '#7e97af', '#dfb96b', .2);
    drawBlossom(g, 8 * s, -15 * s, 6.8 * s, '#91a8bd', '#e3c37d', .9);
    drawBlossom(g, -16 * s, -13 * s, 6.4 * s, '#859db3', '#dfb96b', 1.7);
    // Tiny ochre meadow seed dots
    g.fillStyle = '#cfa964';
    for (const [dx, dy] of [[14, -4], [-11, 2], [9, -27]]) {
      g.beginPath(); g.arc(dx * s, dy * s, 1.9 * s, 0, TAU); g.fill();
    }
    g.restore();
  };

  drawWrapped(g, size, () => {
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        // Half-drop offset pattern: odd columns drop half a cell vertically.
        const jitterX = (hash2(col, row, seed + 13) - .5) * 14 * s;
        const jitterY = (hash2(col, row, seed + 29) - .5) * 14 * s;
        const cx = (col + .5) * cellW + jitterX;
        const cy = ((row + .5 + (col % 2) * .5) % rows) * cellH + jitterY;
        const flip = (row + col) % 2 === 0 ? 1 : -1;
        const rot = (hash2(col, row, seed + 47) - .5) * .22;
        const sc = .92 + .15 * hash2(col, row, seed + 61);
        if ((row + col) % 2 === 0) drawRoseSprig(cx, cy, flip, rot, sc);
        else drawBlueSprig(cx, cy, flip, rot, sc);
      }
    }
  });

  return applyPaperGrain(c, seed, {broad: 5.5, fiber: 4.8, laid: 2.6});
}

// 4. Cottage Block-Print Diamond Trellis (512 × 512, 0.64 m tile = 3 × 3 diamonds of ~21 cm).
// Warm chalk-cream paper with hand-printed muted dusty lake-blue diagonal lattice ribbons,
// four-leaf clover intersection rosettes, and centered botanical medallions with subtle block-print grain.
export function paintWallpaperTrellis(size: number, seed: number) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = context2d(c, {willReadFrequently: true});
  const s = size / 512;

  // Warm chalk-cream matte ground (#ebe5d8)
  g.fillStyle = '#ebe5d8';
  g.fillRect(0, 0, size, size);

  const cells = 3, step = size / cells;
  const inkBlue = '#748da1';
  const inkSoft = '#8ca2b4';
  const inkSage = '#8b9d86';

  // Pass 1: Draw all wrapped diagonal lattice ribbons, rails, and center stitch before stamping any rosettes
  // so no later wrap iteration can overdraw rails on top of corner rosettes.
  drawWrapped(g, size, () => {
    g.lineCap = 'butt';
    for (let k = -cells; k <= cells * 2; k++) {
      const x0 = k * step;
      for (const dir of [1, -1]) {
        const x1 = x0 + dir * size;
        // Soft tinted ribbon backing
        g.beginPath(); g.moveTo(x0, 0); g.lineTo(x1, size);
        g.strokeStyle = 'rgba(138, 160, 178, 0.20)';
        g.lineWidth = 10.5 * s;
        g.stroke();

        // Twin fine block-print rails
        const off = 4.2 * s * Math.SQRT1_2;
        for (const side of [-1, 1]) {
          g.beginPath();
          g.moveTo(x0 + side * off * dir, -side * off);
          g.lineTo(x1 + side * off * dir, size - side * off);
          g.strokeStyle = inkBlue;
          g.lineWidth = 1.85 * s;
          g.stroke();
        }
        // Dashed center stitch
        g.save();
        g.setLineDash([4.5 * s, 5.5 * s]);
        g.beginPath(); g.moveTo(x0, 0); g.lineTo(x1, size);
        g.strokeStyle = inkSoft;
        g.lineWidth = 1.45 * s;
        g.stroke();
        g.restore();
      }
    }
  });

  // Pass 2: Stamp all wrapped intersection rosettes (with warm ground halos) and centered diamond medallions on top.
  const drawRosette = (cx: number, cy: number) => {
    g.save();
    g.translate(cx, cy);
    g.beginPath(); g.arc(0, 0, 11.5 * s, 0, TAU);
    g.fillStyle = '#ebe5d8'; g.fill();
    g.fillStyle = '#688296';
    for (let a = 0; a < 4; a++) {
      const ang = a * Math.PI / 2 + Math.PI / 4;
      g.beginPath();
      g.ellipse(Math.cos(ang) * 5.8 * s, Math.sin(ang) * 5.8 * s, 5.6 * s, 3.6 * s, ang, 0, TAU);
      g.fill();
    }
    g.beginPath(); g.arc(0, 0, 2.7 * s, 0, TAU);
    g.fillStyle = '#ebe5d8'; g.fill();
    g.restore();
  };

  const drawMedallion = (cx: number, cy: number) => {
    g.save();
    g.translate(cx, cy);
    for (let a = 0; a < 4; a++) {
      const ang = a * Math.PI / 2;
      drawWillowLeaf(g, Math.cos(ang) * 3.5 * s, Math.sin(ang) * 3.5 * s, ang, 20 * s, 5.4 * s, inkSoft, '#dce2e6');
    }
    for (let a = 0; a < 4; a++) {
      const ang = a * Math.PI / 2 + Math.PI / 4;
      drawWillowLeaf(g, Math.cos(ang) * 4 * s, Math.sin(ang) * 4 * s, ang, 13 * s, 3.6 * s, inkSage, null);
    }
    g.beginPath(); g.arc(0, 0, 4.4 * s, 0, TAU);
    g.fillStyle = inkBlue; g.fill();
    g.beginPath(); g.arc(0, 0, 1.9 * s, 0, TAU);
    g.fillStyle = '#ebe5d8'; g.fill();
    g.restore();
  };

  drawWrapped(g, size, () => {
    for (let j = 0; j < cells; j++) {
      for (let i = 0; i < cells; i++) {
        drawRosette(i * step, j * step);
        drawRosette((i + .5) * step, (j + .5) * step);
        drawMedallion((i + .5) * step, j * step);
        drawMedallion(i * step, (j + .5) * step);
      }
    }
  });

  // Apply woodblock ink-density breath + matte rag-paper grain.
  return applyPaperGrain(c, seed, {broad: 6.5, fiber: 5.4, laid: 2.0, weave: 1.2});
}
