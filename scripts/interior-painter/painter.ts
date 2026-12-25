import type {Illustrations} from './illustrations.ts';
import {context2d} from '../shared-painter/canvas.ts';
import {hasKey} from '../../shared/guards.ts';
import {INTERIOR_ART} from '../../shared/lakeside-interior-art.ts';
import {paintWallpaperStripe, paintWallpaperBotanical, paintWallpaperSprig, paintWallpaperTrellis} from './wallpapers.ts';
import {paintExplorerAtlas} from './explorer-atlas.ts';

// Deterministic realistic texture generators and plate normalizer for public/assets/lakeside-interior-v1/.
// Runs offline inside headless Chromium (scripts/prepare-interior-assets.ts). Every procedural slot uses a
// fixed seed for byte-identical exports; photorealistic plates under artwork/lakeside-interior-v1/plates/
// are leveled for uniform illumination and wrapped seamlessly before WebP export.

export const SEEDS = {
  plaster: 101,
  floorboards: 103,
  wood: 107,
  porcelain: 109,
  fabric: 113,
  rug: 127,
  hearthstone: 131,
  metal: 137,
  wicker: 139,
  'wallpaper-stripe': 149,
  'wallpaper-botanical': 151,
  'wallpaper-sprig': 157,
  'wallpaper-trellis': 163,
  'explorer-atlas': 167,
};

// Per-slot plate normalization config: targetMean (sRGB 0-255), desat (0-1 neutral pull for tintable surfaces),
// level (0-1 strength of low-frequency flat-field illumination leveling), seamX/seamY (blend widths),
// and `independentSeam` (true for horizontally coursed textures so X-blending shifts only in X and never misaligns plank/stone rows).
const PLATE_CONFIG = {
  plaster:     {targetMean: 236, desat: .55, level: .88, seamX: .16, seamY: .16, contrast: .65, independentSeam: false},
  floorboards: {targetMean: 168, desat: .24, level: .72, seamX: .12, seamY: .025, contrast: .95, independentSeam: true},
  wood:        {targetMean: 202, desat: .20, level: .82, seamX: .18, seamY: .12, contrast: 1.45, independentSeam: false},
  porcelain:   {targetMean: 246, desat: .90, level: .95, seamX: .16, seamY: .16, contrast: .5,  independentSeam: false},
  fabric:      {targetMean: 222, desat: .78, level: .85, seamX: .14, seamY: .14, contrast: 1.22, independentSeam: false},
  rug:         {targetMean: 212, desat: .72, level: .82, seamX: .14, seamY: .14, contrast: 1.05, independentSeam: false},
  hearthstone: {targetMean: 184, desat: .14, level: .76, seamX: .10, seamY: .025, contrast: 1.0, independentSeam: true},
  metal:       {targetMean: 214, desat: .90, level: .90, seamX: .16, seamY: .16, contrast: 1.0, independentSeam: false},
  wicker:      {targetMean: 174, desat: .22, level: .80, seamX: .02, seamY: .025, contrast: .95, independentSeam: true},
  'wallpaper-stripe':    {targetMean: 214, desat: .05, level: .85, seamX: .10, seamY: .10, contrast: 1.0, independentSeam: false},
  'wallpaper-botanical': {targetMean: 196, desat: .05, level: .85, seamX: .12, seamY: .12, contrast: 1.0, independentSeam: false},
  'wallpaper-sprig':     {targetMean: 222, desat: .05, level: .85, seamX: .12, seamY: .12, contrast: 1.0, independentSeam: false},
  'wallpaper-trellis':   {targetMean: 216, desat: .05, level: .85, seamX: .10, seamY: .10, contrast: 1.0, independentSeam: false},
};

const clamp = (v: number, lo = 0, hi = 255) => Math.max(lo, Math.min(hi, v));
const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };

// Tileable integer hash in [0, 1).
function hash2(ix: number, iy: number, seed: number) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Seamless periodic value noise over [0, 1)^2 with integer period (px, py).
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

function makeCanvas(size: number, fillFn: (u: number, v: number, x: number, y: number) => number[]) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = context2d(c, {willReadFrequently: true});
  const img = g.createImageData(size, size), d = img.data;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const [r, gr, b] = fillFn(x / size, v, x, y);
      const i = (y * size + x) * 4;
      d[i] = clamp(Math.round(r)); d[i + 1] = clamp(Math.round(gr)); d[i + 2] = clamp(Math.round(b)); d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

// Crisp glazed white vitreous porcelain: bright luminous white with ultra-fine ceramic smoothness.
function paintPorcelain(size: number, seed: number) {
  return makeCanvas(size, (u, v) => {
    const broad = fbmTile(u, v, 4, 4, 3, seed) - .5;
    const fine = tileNoise(u, v, 32, 32, seed + 31) - .5;
    const micro = tileNoise(u, v, 128, 128, seed + 71) - .5;
    // Ultra-clean white ceramic glaze (~244–251 sRGB, imperceptible warmth variation, zero blotches).
    const base = 247.5 + broad * 3.4 + fine * 1.4 + micro * .8;
    return [base + .4, base + .2, base - .4];
  });
}

// Fine brushed/cast neutral metal micro-grain: clean neutral light grey for cast iron, copper, and brass tinting.
function paintMetal(size: number, seed: number) {
  return makeCanvas(size, (u, v) => {
    const streak = fbmTile(u, v, 6, 48, 3, seed) - .5;
    const fineStreak = tileNoise(u, v, 16, 128, seed + 29) - .5;
    const grain = fbmTile(u, v, 24, 24, 3, seed + 53) - .5;
    const speck = tileNoise(u, v, 128, 128, seed + 89) - .5;
    const base = 216 + streak * 16 + fineStreak * 9 + grain * 10 + speck * 4;
    return [base, base, base + .6];
  });
}

// Fallback procedural generators if a plate is absent.
function paintPlaster(size: number, seed: number) {
  return makeCanvas(size, (u, v) => {
    const trowel = fbmTile(u, v, 6, 6, 4, seed) - .5;
    const sand = fbmTile(u, v, 32, 32, 3, seed + 41) - .5;
    const fine = tileNoise(u, v, 128, 128, seed + 83) - .5;
    const base = 236 + trowel * 14 + sand * 7 + fine * 4;
    return [base + 2, base + .5, base - 2.5];
  });
}

function paintWood(size: number, seed: number, planks = false) {
  const rows = 10;
  return makeCanvas(size, (u, v) => {
    const row = Math.floor(v * rows), localV = v * rows - row;
    const offU = planks ? hash2(row, 3, seed) : 0;
    const toneShift = planks ? (hash2(row, 11, seed) - .5) * 18 : 0;
    const warp = (fbmTile(u + offU, v, 4, 8, 3, seed + 17) - .5) * .12;
    const ring = Math.sin((v * (planks ? 38 : 26) + warp * 18 + fbmTile(u + offU, v, 6, 18, 3, seed) * 2.4) * Math.PI * 2);
    const fiber = fbmTile(u + offU, v, 8, 64, 3, seed + 37) - .5;
    const pore = tileNoise(u + offU, v, 32, 160, seed + 61) - .5;
    let seam = 1;
    if (planks) {
      const edge = Math.min(localV, 1 - localV);
      if (edge < .024) seam *= .42 + .58 * smooth(edge / .024);
      const buttU = ((u + hash2(row, 23, seed)) % 1 + 1) % 1;
      const buttEdge = Math.min(buttU, 1 - buttU);
      if (buttEdge < .0035) seam *= .55 + .45 * smooth(buttEdge / .0035);
    }
    const g = (198 + toneShift + ring * 14 + fiber * 22 + pore * 10) * seam;
    return [g * 1.04, g * .99, g * .92];
  });
}

function paintFabric(size: number, seed: number, coarse = false) {
  if (!coarse) {
    const threads = 76;
    return makeCanvas(size, (u, v) => {
      const tu = u * threads, tv = v * threads;
      const iu = Math.floor(tu), iv = Math.floor(tv);
      const fu = tu - iu, fv = tv - iv;
      const over = (iu + iv) % 2 === 0;
      const warp = Math.sin(fu * Math.PI) * (.86 + .28 * hash2(iu % threads, 1, seed));
      const weft = Math.sin(fv * Math.PI) * (.86 + .28 * hash2(1, iv % threads, seed + 19));
      const weave = over ? warp * .82 + weft * .18 : weft * .82 + warp * .18;
      const slub = (fbmTile(u, v, 12, 12, 3, seed + 43) - .5) * 10;
      const base = 218 + (weave - .62) * 36 + slub;
      return [base + 1, base, base - 2];
    });
  }
  // Tactile woven wool flatweave / kilim rug: heavier horizontal weft ribs, staggered braided warp ridges,
  // natural wool yarn twist, subtle heathered tone variation, and fine fibrous wool fuzz.
  const warps = 48, wefts = 72;
  return makeCanvas(size, (u, v) => {
    const wu = u * warps, wv = v * wefts;
    const iu = Math.floor(wu), iv = Math.floor(wv);
    const fu = wu - iu, fv = wv - iv;
    const stagger = (iu + iv) % 2 === 0;
    // Ribbed flatweave: prominent rounded weft yarn arches alternating over/under tight warp columns.
    const rib = Math.sin(fv * Math.PI);
    const arch = Math.sin((fu + (stagger ? 0 : .5)) * Math.PI);
    const ply = .5 + .5 * Math.sin((fu * 2 + fv * 3 + hash2(iu % warps, iv % wefts, seed + 7) * 2) * Math.PI * 2);
    const yarnTone = (hash2(1, iv % wefts, seed + 13) - .5) * 18 + (hash2(iu % warps, 2, seed + 23) - .5) * 10;
    const heather = (fbmTile(u, v, 16, 16, 3, seed + 37) - .5) * 16;
    const fuzz = (tileNoise(u, v, 160, 160, seed + 71) - .5) * 14 + (tileNoise(u, v, 96, 192, seed + 89) - .5) * 10;
    const weave = (.35 + .65 * rib) * (.55 + .45 * Math.abs(arch)) * (.88 + .12 * ply);
    const base = 174 + weave * 56 + yarnTone + heather + fuzz;
    return [base + 1.5, base + .5, base - 2];
  });
}

function paintHearthstone(size: number, seed: number) {
  const rows = 8;
  return makeCanvas(size, (u, v) => {
    const row = Math.floor(v * rows), lv = v * rows - row;
    const cols = 4 + (row % 2), shift = (row % 2) * .37 + hash2(row, 5, seed) * .15;
    const su = (((u + shift) % 1) + 1) % 1 * cols, col = Math.floor(su), lu = su - col;
    const mortar = Math.min(lv, 1 - lv) < .045 || Math.min(lu, 1 - lu) < .024;
    const stoneTone = (hash2(col % cols, row, seed) - .5) * 28;
    const grain = (fbmTile(u, v, 12, 12, 4, seed + 29) - .5) * 32;
    const base = mortar ? 154 + grain * .4 : 196 + stoneTone + grain;
    return [base * 1.03, base, base * .95];
  });
}

function paintWicker(size: number, seed: number) {
  const cols = 16, rows = 32;
  return makeCanvas(size, (u, v) => {
    const x = u * cols, y = v * rows, ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy, over = (ix + iy) % 2 === 0;
    const strand = over ? Math.sin(fy * Math.PI) * (.7 + .3 * Math.sin(fx * Math.PI)) : Math.sin(fx * Math.PI) * (.7 + .3 * Math.sin(fy * Math.PI));
    const grain = (fbmTile(u, v, 16, 48, 3, seed) - .5) * 18;
    const base = 152 + strand * 84 + grain;
    return [base * 1.08, base * .98, base * .84];
  });
}

export async function paintSlot(slot: string, extra: Illustrations | null = null) {
  if (!hasKey(INTERIOR_ART.surfaces, slot)) throw new Error(`Unknown interior art slot: ${slot}`);
  const {size} = INTERIOR_ART.surfaces[slot], seed = hasKey(SEEDS, slot) ? SEEDS[slot] : 101;
  switch (slot) {
    case 'porcelain':   return paintPorcelain(size, seed);
    case 'metal':       return paintMetal(size, seed);
    case 'plaster':     return paintPlaster(size, seed);
    case 'floorboards': return paintWood(size, seed, true);
    case 'wood':        return paintWood(size, seed, false);
    case 'fabric':      return paintFabric(size, seed, false);
    case 'rug':         return paintFabric(size, seed, true);
    case 'hearthstone': return paintHearthstone(size, seed);
    case 'wicker':      return paintWicker(size, seed);
    case 'wallpaper-stripe':    return paintWallpaperStripe(size, seed);
    case 'wallpaper-botanical': return paintWallpaperBotanical(size, seed);
    case 'wallpaper-sprig':     return paintWallpaperSprig(size, seed);
    case 'wallpaper-trellis':   return paintWallpaperTrellis(size, seed);
    case 'explorer-atlas':      return paintExplorerAtlas(size, seed, extra);
    default: throw new Error(`No generator for ${slot}`);
  }
}

// Normalizes a photorealistic plate to exact `size × size`:
// 1. Center-crops and scales cleanly to `size × size`.
// 2. Applies seamless toroidal edge cross-fade so 2×2 tiling shows no visible edge seams.
// 3. Levels low-frequency lighting gradients across the tile (via wrapped Gaussian blur flat-fielding)
//    so large walls and floors never show repeating dark/bright patches.
// 4. Gently normalizes mean luminance and neutral balance for tintable surfaces.
export function normalizePlate(image: HTMLImageElement, size: number, slot: string) {
  const cfg = hasKey(PLATE_CONFIG, slot) ? PLATE_CONFIG[slot] : {independentSeam: false, targetMean: 210, desat: .2, level: .8, seamX: .14, seamY: .14, contrast: 1};

  // Step 1: Center-crop to square and draw to `size × size`.
  const src = document.createElement('canvas'); src.width = src.height = size;
  const sg = context2d(src, {willReadFrequently: true});
  sg.imageSmoothingEnabled = true; sg.imageSmoothingQuality = 'high';
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  const sx = Math.floor((image.naturalWidth - side) / 2), sy = Math.floor((image.naturalHeight - side) / 2);
  sg.drawImage(image, sx, sy, side, side, 0, 0, size, size);

  // Step 2: Low-frequency illumination leveling using a wrapped 3×3 blurred flat-field reference.
  const blurRadius = Math.max(24, Math.round(size / 8));
  const pad = blurRadius * 2;
  const tiled = document.createElement('canvas'); tiled.width = tiled.height = size + pad * 2;
  const tg = context2d(tiled, {willReadFrequently: true});
  tg.filter = `blur(${blurRadius}px)`;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) tg.drawImage(src, pad + dx * size, pad + dy * size);
  const lowData = tg.getImageData(pad, pad, size, size).data;

  const rawImg = sg.getImageData(0, 0, size, size), raw = rawImg.data;
  const leveled = new Float32Array(size * size * 3);
  let meanR = 0, meanG = 0, meanB = 0;
  for (let i = 0, k = 0; i < raw.length; i += 4, k += 3) {
    meanR += lowData[i]; meanG += lowData[i + 1]; meanB += lowData[i + 2];
  }
  const count = size * size;
  meanR /= count; meanG /= count; meanB /= count;

  for (let i = 0, k = 0; i < raw.length; i += 4, k += 3) {
    const dr = meanR - lowData[i], dg = meanG - lowData[i + 1], db = meanB - lowData[i + 2];
    leveled[k]     = raw[i]     + dr * cfg.level;
    leveled[k + 1] = raw[i + 1] + dg * cfg.level;
    leveled[k + 2] = raw[i + 2] + db * cfg.level;
  }

  // Step 3: Seamless toroidal edge blend at the wrap boundaries.
  // For horizontally coursed surfaces (floorboards, hearthstone, wicker), blend X and Y independently
  // so horizontal plank/stone rows never shift vertically across the X seam.
  const half = size >> 1;
  const edgeWeight = (p: number, width: number) => {
    if (width <= 0) return 1;
    const dist = Math.min(p, 1 - p);
    return smooth(dist / width);
  };
  let seamless;
  if (cfg.independentSeam) {
    const passX = new Float32Array(size * size * 3);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const wx = edgeWeight(x / size, cfg.seamX);
        const sx2 = (x + half) % size;
        const a = (y * size + x) * 3, b = (y * size + sx2) * 3;
        passX[a]     = leveled[a]     * wx + leveled[b]     * (1 - wx);
        passX[a + 1] = leveled[a + 1] * wx + leveled[b + 1] * (1 - wx);
        passX[a + 2] = leveled[a + 2] * wx + leveled[b + 2] * (1 - wx);
      }
    }
    seamless = new Float32Array(size * size * 3);
    const bandY = Math.max(1, Math.round(size * cfg.seamY));
    for (let y = 0; y < size; y++) {
      // Blend top and bottom rows symmetrically toward a shared edge midpoint (blend = 0.5 at y = 0 and y = size - 1,
      // fading smoothly to 0 inside the interior) so the vertical wrap is continuous without shifting plank/stone rows.
      const dist = Math.min(y, size - 1 - y);
      const blend = cfg.seamY > 0 ? .5 * (1 - smooth(dist / bandY)) : 0;
      const sy2 = size - 1 - y;
      for (let x = 0; x < size; x++) {
        const a = (y * size + x) * 3, b = (sy2 * size + x) * 3;
        seamless[a]     = passX[a]     * (1 - blend) + passX[b]     * blend;
        seamless[a + 1] = passX[a + 1] * (1 - blend) + passX[b + 1] * blend;
        seamless[a + 2] = passX[a + 2] * (1 - blend) + passX[b + 2] * blend;
      }
    }
  } else {
    seamless = new Float32Array(size * size * 3);
    for (let y = 0; y < size; y++) {
      const wy = edgeWeight(y / size, cfg.seamY);
      const sy2 = (y + half) % size;
      for (let x = 0; x < size; x++) {
        const wx = edgeWeight(x / size, cfg.seamX);
        const w = wx * wy;
        const sx2 = (x + half) % size;
        const a = (y * size + x) * 3, b = (sy2 * size + sx2) * 3;
        seamless[a]     = leveled[a]     * w + leveled[b]     * (1 - w);
        seamless[a + 1] = leveled[a + 1] * w + leveled[b + 1] * (1 - w);
        seamless[a + 2] = leveled[a + 2] * w + leveled[b + 2] * (1 - w);
      }
    }
  }

  // Step 4: Gentle neutrality pull & target mean luminance normalization.
  let sumL = 0;
  for (let k = 0; k < seamless.length; k += 3) sumL += .299 * seamless[k] + .587 * seamless[k + 1] + .114 * seamless[k + 2];
  const avgL = sumL / count || 128;
  const gain = cfg.targetMean / avgL;

  const out = document.createElement('canvas'); out.width = out.height = size;
  const og = context2d(out, {willReadFrequently: true});
  const outImg = og.createImageData(size, size), od = outImg.data;
  for (let i = 0, k = 0; i < od.length; i += 4, k += 3) {
    let r = seamless[k], gr = seamless[k + 1], b = seamless[k + 2];
    const l = .299 * r + .587 * gr + .114 * b;
    // Softly desaturate tintable surfaces so vertex colors dye them cleanly.
    r  = r  + (l - r)  * cfg.desat;
    gr = gr + (l - gr) * cfg.desat;
    b  = b  + (l - b)  * cfg.desat;
    // Contrast around mean, then scale to target mean luminance.
    r  = (avgL + (r  - avgL) * cfg.contrast) * gain;
    gr = (avgL + (gr - avgL) * cfg.contrast) * gain;
    b  = (avgL + (b  - avgL) * cfg.contrast) * gain;
    od[i] = clamp(Math.round(r)); od[i + 1] = clamp(Math.round(gr)); od[i + 2] = clamp(Math.round(b)); od[i + 3] = 255;
  }
  og.putImageData(outImg, 0, 0);
  return out;
}
