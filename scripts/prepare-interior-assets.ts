import {previousAssets} from './asset-manifest.ts';
import {hasKey, isRecord} from '../shared/guards.ts';
// Offline realistic texture bundle for the cabin interior: encodes supplied plates (normalized & tiled seamlessly)
// or procedural textures in headless Chromium and writes WebP + export.json + a contact sheet.
// node scripts/prepare-interior-assets.ts [--only slot,slot]
import {chromium} from 'playwright';
import {createHash} from 'node:crypto';
import {existsSync} from 'node:fs';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {INTERIOR_ART, interiorArtFiles} from '../shared/lakeside-interior-art.ts';
import {PICTURES, FRAME_WIDTH, PICTURE_SIZE} from '../shared/lakeside-pictures.ts';
import {LAKESIDE_INTERIOR} from '../shared/lakeside-interior.ts';
import {KINDS} from '../shared/furniture.ts';
import {SEEDS} from './interior-painter/painter.ts';

const root = new URL('../', import.meta.url), at = (path: string) => new URL(path, root);
const out = at('public/assets/lakeside-interior-v1/');
const plates = at('artwork/lakeside-interior-v1/plates/');
const sheetPath = at('docs/interior-validation/art-sheet.png');
const origin = 'http://interior-painter.invalid/';

const all = interiorArtFiles(), known = new Set(all.map(f => f.slot));
const onlyArg = process.argv.indexOf('--only');
const only = onlyArg < 0 ? null : (process.argv[onlyArg + 1] ?? '').split(',').filter(Boolean);
if (only && (!only.length || only.some(s => !known.has(s)))) {
  console.error(`--only takes slot names from: ${[...known].join(', ')}`);
  process.exit(2);
}
const hasPlate = (slot: string) => existsSync(new URL(`${slot}.png`, plates));
const wanted = all.filter(f => (only ? only.includes(f.slot) : true));

// Fit the entire reproduction inside the physical frame. The UV rectangle can have a
// different aspect ratio, so convert the fitted dimensions to pixels on each axis separately.
async function pictureInputs() {
  const dir = at('artwork/lakeside-interior-v1/pictures/');
  const manifest: unknown = JSON.parse(await readFile(new URL('sources.json', dir), 'utf8'));
  if (!isRecord(manifest) || !isRecord(manifest.sources)) throw new Error('Missing picture sources');
  const {sources} = manifest;
  const cells: {left: number; top: number; w: number; h: number; width: number; height: number; object: number; hash: string; data: string}[] = [], used = new Set<number>();
  for (const piece of LAKESIDE_INTERIOR.furniture.filter(e => e.kind === 'picture' || e.kind === 'picture-large')) {
    if (!hasKey(PICTURES, piece.id) || !piece.along) throw new Error('Missing picture layout ' + piece.id);
    const {left, top, w, h, object} = PICTURES[piece.id];
    if (used.has(object) || left < 8 || top < 8 || left + w > PICTURE_SIZE - 8 || top + h > PICTURE_SIZE - 8 ||
        cells.some(c => left < c.left + c.w + 16 && left + w + 16 > c.left && top < c.top + c.h + 16 && top + h + 16 > c.top))
      throw new Error('Invalid picture cell for ' + piece.id);
    used.add(object);
    const data = await readFile(new URL(object + '.jpg', dir));
    const hash = createHash('sha256').update(data).digest('hex');
    const source = sources[object];
    if (!isRecord(source) || source.sha256 !== hash) throw new Error('Unverified picture ' + object);
    const width = piece.along[1] - piece.along[0] - 2 * FRAME_WIDTH, height = KINDS[piece.kind].height - 2 * FRAME_WIDTH;
    cells.push({left, top, w, h, width, height, object, hash, data: data.toString('base64')});
  }
  if (cells.length !== Object.keys(PICTURES).length || used.size !== Object.keys(sources).length) throw new Error('Unassigned picture');
  return cells;
}

function isClamped(slot: string) {
  if (!hasKey(INTERIOR_ART.surfaces, slot)) throw new Error('Unknown slot ' + slot);
  const surface = INTERIOR_ART.surfaces[slot];
  return 'clamp' in surface && surface.clamp;
}

const served = (path: string) => path.startsWith('scripts/interior-painter/') || path.startsWith('scripts/shared-painter/') || path.startsWith('shared/');
const types: Record<string, string> = {js: 'text/javascript', png: 'image/png', html: 'text/html'};

const browser = await chromium.launch({
  ...(process.env.BROWSER_EXECUTABLE ? {executablePath: process.env.BROWSER_EXECUTABLE} : {}),
  args: ['--use-gl=angle'],
});
let failed = false;
try {
  const page = await browser.newPage();
  page.on('pageerror', e => console.error('page error:', e.message));
  await page.route(`${origin}**`, async route => {
    try {
      const path = decodeURIComponent(new URL(route.request().url()).pathname.slice(1));
      if (path === '') return await route.fulfill({contentType: types.html, body: '<!doctype html><meta charset="utf-8"><title>interior-painter</title>'});
      if (!served(path) || path.includes('..') || !existsSync(at(path.endsWith('.js') ? 'dist/' + path : path))) return await route.fulfill({status: 404, body: ''});
      await route.fulfill({contentType: types[path.split('.').pop() ?? ''] ?? 'application/octet-stream', body: await readFile(at(path.endsWith('.js') ? 'dist/' + path : path))});
    } catch { await route.fulfill({status: 404, body: ''}).catch(() => {}); }
  });
  await page.goto(origin);
  await page.evaluate(async () => {
    window.interiorPainter = await import('/scripts/interior-painter/painter.js');
    window.encode = async (canvas, type, quality) => new Uint8Array(await (await new Promise<Blob>((ok, fail) => canvas.toBlob(blob => blob ? ok(blob) : fail(new Error('Encoding failed')), type, quality))).arrayBuffer());
  });

  await mkdir(out, {recursive: true});
  const entries = await previousAssets(out);

  for (const want of wanted) {
    const plate = hasPlate(want.slot);
    const stormPlateRel = 'artwork/lakeside-interior-v1/plates/storm-ship.png';
    const stormPlatePath = new URL('storm-ship.png', plates);
    let stormBytes = null;
    if (want.slot === 'explorer-atlas' && !plate) {
      if (!existsSync(stormPlatePath)) {
        failed = true;
        console.error(`${want.slot}: missing required plate ${stormPlateRel}`);
        continue;
      }
      stormBytes = await readFile(stormPlatePath);
    }
    const stormB64 = stormBytes ? stormBytes.toString('base64') : null;
    try {
      if (!hasKey(INTERIOR_ART.surfaces, want.slot)) throw new Error('Unknown slot ' + want.slot);
      const surface = INTERIOR_ART.surfaces[want.slot];
      const quality = 'quality' in surface ? surface.quality : INTERIOR_ART.quality;
      const pictures = want.slot === 'wall-art' ? await pictureInputs() : null;
      const bytes = Buffer.from(await page.evaluate(async ({slot, width, height, plate: b64, storm: stormData, pictures, quality}) => {
        let canvas;
        if (pictures) {
          canvas = document.createElement('canvas');
          canvas.width = width; canvas.height = height;
          const g = canvas.getContext('2d');
          if (!g) throw new Error('A 2D canvas is required');
          g.fillStyle = '#f4ecd9'; g.fillRect(0, 0, width, height);
          g.imageSmoothingQuality = 'high';
          for (const c of pictures) {
            const image = new Image();
            image.src = 'data:image/jpeg;base64,' + c.data;
            await image.decode();
            const scale = Math.min((c.width - .064) / image.width, (c.height - .064) / image.height);
            const w = image.width * scale * c.w / c.width, h = image.height * scale * c.h / c.height;
            const x = c.left + (c.w - w) / 2, y = c.top + (c.h - h) / 2;
            g.fillStyle = '#bcae94'; g.fillRect(x - 1, y - 1, w + 2, h + 2);
            g.drawImage(image, x, y, w, h);
          }
        } else if (b64) {
          const image = new Image(); image.src = `data:image/png;base64,${b64}`; await image.decode();
          if (image.naturalWidth < width || image.naturalHeight < height) {
            throw new Error(`plate is ${image.naturalWidth}×${image.naturalHeight}, need at least ${width}×${height}`);
          }
          canvas = window.interiorPainter.normalizePlate(image, width, slot);
        } else {
          let extra = null;
          if (stormData) {
            const stormImg = new Image(); stormImg.src = `data:image/png;base64,${stormData}`; await stormImg.decode();
            extra = {stormShip: stormImg};
          }
          canvas = await window.interiorPainter.paintSlot(slot, extra);
        }
        if (canvas.width !== width || canvas.height !== height) throw new Error(`exported ${canvas.width}×${canvas.height}, want ${width}×${height}`);
        return [...await window.encode(canvas, 'image/webp', quality)];
      }, {...want, pictures, plate: plate ? (await readFile(new URL(`${want.slot}.png`, plates))).toString('base64') : null, storm: stormB64, quality}));
      if (bytes.subarray(8, 12).toString('latin1') !== 'WEBP') throw new Error('the browser did not encode WebP');
      await writeFile(new URL(want.file, out), bytes);
      const source = pictures ? 'collection' : plate ? 'plate' : stormBytes ? 'procedural+plate' : 'procedural';
      entries.set(want.slot, {
        ...want,
        seed: pictures || plate ? null : hasKey(SEEDS, want.slot) ? SEEDS[want.slot] : 0,
        source,
        ...(pictures ? {quality, inputs: Object.fromEntries(pictures.map(c => [c.object, c.hash]))} : {}),
        ...(stormBytes ? {plate: stormPlateRel, plateSha256: createHash('sha256').update(stormBytes).digest('hex')} : {}),
        bytes: bytes.length,
        sha256: createHash('sha256').update(bytes).digest('hex'),
      });
      console.log(`${want.slot}: ${source}, ${bytes.length} bytes`);
    } catch (e) {
      failed = true;
      console.error(`${want.slot}: ${(e instanceof Error ? e.message : String(e)).split('\n')[0].replace(/^page\.evaluate: (Error: )?/, '')}`);
    }
  }

  const files = all.map(f => entries.get(f.slot)).filter(f => f !== undefined);
  await writeFile(new URL('export.json', out), JSON.stringify({version: INTERIOR_ART.version, quality: INTERIOR_ART.quality, files}, null, 2) + '\n');
  const total = files.reduce((s, f) => s + f.bytes, 0);
  console.log(`${files.length} files, ${total} bytes of ${INTERIOR_ART.budgetBytes}`);
  if (total > INTERIOR_ART.budgetBytes) { failed = true; console.error('over budget'); }

  // Show clamped atlases once and repeat seamless materials 2×2 to expose seams.
  const sheet = await page.evaluate(async tiles => {
    const cell = 200, box = 2 * cell, pad = 16, label = 22, cols = 3, rows = Math.ceil(tiles.length / cols);
    const c = document.createElement('canvas');
    c.width = cols * (box + pad) + pad;
    c.height = rows * (box + label + pad) + pad;
    const g = c.getContext('2d');
    if (!g) throw new Error('A 2D canvas is required');
    g.fillStyle = '#e8e4da'; g.fillRect(0, 0, c.width, c.height);
    g.font = '14px sans-serif';
    const load = async (t: (typeof tiles)[number]) => { const image = new Image(); image.src = `data:image/webp;base64,${t.data}`; await image.decode(); return image; };
    for (const [k, t] of tiles.entries()) {
      const image = await load(t);
      const x = pad + (k % cols) * (box + pad), y = pad + Math.floor(k / cols) * (box + label + pad);
      if (t.clamp) g.drawImage(image, x, y, box, box);
      else for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) g.drawImage(image, x + i * cell, y + j * cell, cell, cell);
      g.fillStyle = '#222';
      g.fillText(`${t.slot} (${t.width}×${t.height}, ${t.source}, ${(t.bytes / 1024).toFixed(0)} KB)`, x, y + box + 16);
    }
    return [...await window.encode(c, 'image/png')];
  }, await Promise.all(files.map(async f => ({...f, clamp: isClamped(f.slot),
    data: (await readFile(new URL(f.file, out))).toString('base64')}))));
  await mkdir(new URL('.', sheetPath), {recursive: true});
  await writeFile(sheetPath, Buffer.from(sheet));
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
