import {previousAssets} from './asset-manifest.ts';
import {hasKey} from '../shared/guards.ts';
// Offline art bundle for the walkable yard: paints (or takes a supplied plate for) each slot in headless Chromium and writes WebP.
// node scripts/prepare-space-assets.ts [--only slot,slot]
import {chromium} from 'playwright';
import {createHash} from 'node:crypto';
import {existsSync} from 'node:fs';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {SPACE_ART, artFiles} from '../shared/lakeside-space-art.ts';
import {SEEDS} from './space-painter/painter.ts';

const root = new URL('../', import.meta.url), at = (path: string) => new URL(path, root);
const out = at('public/assets/lakeside-space-v1/'), plates = at('artwork/lakeside-space-v1/plates/'), sheetPath = at('docs/space-validation/art-sheet.png');
const origin = 'http://painter.invalid/';

const all = artFiles(), known = new Set(all.map(f => f.slot));
const onlyArg = process.argv.indexOf('--only');
const only = onlyArg < 0 ? null : (process.argv[onlyArg + 1] ?? '').split(',').filter(Boolean);
if (only && (!only.length || only.some(s => !known.has(s)))) { console.error(`--only takes slot names from: ${[...known].join(', ')}`); process.exit(2); }
const hasPlate = (slot: string) => existsSync(new URL(`${slot}.png`, plates));
// Without --only, every slot that has a plate or a painter; slots with neither are left for later.
const wanted = all.filter(f => only ? only.includes(f.slot) : hasPlate(f.slot) || f.slot in SEEDS);
for (const f of all) if (!only && !wanted.includes(f)) console.log(`skip ${f.slot}: no plate and no painter yet`);

// The page may load only the painter, the shared slot table and the day painting.
const served = (path: string) => path.startsWith('scripts/space-painter/') || path.startsWith('scripts/shared-painter/') || path.startsWith('shared/') || path === 'public/assets/lakeside-day.png';
const types: Record<string, string> = {js: 'text/javascript', png: 'image/png', html: 'text/html'};

const browser = await chromium.launch({args: ['--use-gl=angle']});
let failed = false;
try {
  const page = await browser.newPage();
  page.on('pageerror', e => console.error('page error:', e.message));
  await page.route(`${origin}**`, async route => {
    try {
      const path = decodeURIComponent(new URL(route.request().url()).pathname.slice(1));
      if (path === '') return await route.fulfill({contentType: types.html, body: '<!doctype html><meta charset="utf-8"><title>painter</title>'});
      if (!served(path) || path.includes('..') || !existsSync(at(path.endsWith('.js') ? 'dist/' + path : path))) return await route.fulfill({status: 404, body: ''});
      await route.fulfill({contentType: types[path.split('.').pop() ?? ''] ?? 'application/octet-stream', body: await readFile(at(path.endsWith('.js') ? 'dist/' + path : path))});
    } catch { await route.fulfill({status: 404, body: ''}).catch(() => {}); }
  });
  await page.goto(origin);
  await page.evaluate(async () => {
    const image = new Image(); image.src = '/public/assets/lakeside-day.png'; await image.decode();
    const c = document.createElement('canvas'); c.width = image.naturalWidth; c.height = image.naturalHeight;
    const g = c.getContext('2d', {willReadFrequently: true});
    if (!g) throw new Error('A 2D canvas is required'); g.drawImage(image, 0, 0);
    window.painting = g.getImageData(0, 0, c.width, c.height);
    window.spacePainter = await import('/scripts/space-painter/painter.js');
    window.encode = async (canvas, type, quality) => new Uint8Array(await (await new Promise<Blob>((ok, fail) => canvas.toBlob(blob => blob ? ok(blob) : fail(new Error('Encoding failed')), type, quality))).arrayBuffer());
  });

  await mkdir(out, {recursive: true});
  const entries = await previousAssets(out);
  for (const want of wanted) {
    const plate = hasPlate(want.slot);
    try {
      const bytes = Buffer.from(await page.evaluate(async ({slot, width, height, alpha, plate, quality}) => {
        let canvas;
        if (plate) {
          const image = new Image(); image.src = `data:image/png;base64,${plate}`; await image.decode();
          if (image.naturalWidth !== width || image.naturalHeight !== height) throw new Error(`plate is ${image.naturalWidth}×${image.naturalHeight}, want ${width}×${height}`);
          canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
          const g = canvas.getContext('2d', {willReadFrequently: true});
          if (!g) throw new Error('A 2D canvas is required'); g.drawImage(image, 0, 0);
          if (alpha) { const d = g.getImageData(0, 0, width, height).data; let clear = false; for (let i = 3; i < d.length && !clear; i += 4) clear = d[i] === 0;
            if (!clear) throw new Error('plate has no transparent pixel'); }
        } else canvas = await window.spacePainter.paintSlot(slot, window.painting);
        if (canvas.width !== width || canvas.height !== height) throw new Error(`painted ${canvas.width}×${canvas.height}, want ${width}×${height}`);
        return [...await window.encode(canvas, 'image/webp', quality)];
      }, {...want, plate: plate ? (await readFile(new URL(`${want.slot}.png`, plates))).toString('base64') : null, quality: SPACE_ART.quality}));
      if (bytes.subarray(8, 12).toString('latin1') !== 'WEBP') throw new Error('the browser did not encode WebP');
      await writeFile(new URL(want.file, out), bytes);
      entries.set(want.slot, {...want, seed: plate ? null : hasKey(SEEDS, want.slot) ? SEEDS[want.slot] : 0, source: plate ? 'plate' : 'painted', bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex')});
      console.log(`${want.slot}: ${plate ? 'plate' : 'painted'}, ${bytes.length} bytes`);
    } catch (e) { failed = true; console.error(`${want.slot}: ${(e instanceof Error ? e.message : String(e)).split('\n')[0].replace(/^page.evaluate: (Error: )?/, '')}`); }
  }

  const files = all.map(f => entries.get(f.slot)).filter(f => f !== undefined);
  await writeFile(new URL('export.json', out), JSON.stringify({version: SPACE_ART.version, quality: SPACE_ART.quality, files}, null, 2) + '\n');
  const total = files.reduce((s, f) => s + f.bytes, 0);
  console.log(`${files.length} files, ${total} bytes of ${SPACE_ART.budgetBytes}`);
  if (total > SPACE_ART.budgetBytes) { failed = true; console.error('over budget'); }

  // Contact sheet: each surface tiled 2 × 2 so seams show, each panel once, and the card atlas over a mid-grey and a sky-blue ground.
  const sheet = await page.evaluate(async tiles => {
    const cell = 80, box = 2 * cell, atlas = 400, pad = 10, label = 18, cols = 5;
    const small = tiles.filter(t => !t.alpha), cards = tiles.filter(t => t.alpha), rows = Math.ceil(small.length / cols);
    const c = document.createElement('canvas'); c.width = Math.max(cols * (box + pad), cards.length * 2 * (atlas + pad)) + pad;
    c.height = rows * (box + label + pad) + (cards.length ? atlas + label + pad : 0) + pad;
    const g = c.getContext('2d');
    if (!g) throw new Error('A 2D canvas is required'); g.fillStyle = '#e8e4da'; g.fillRect(0, 0, c.width, c.height); g.font = '13px sans-serif';
    const load = async (t: (typeof tiles)[number]) => { const image = new Image(); image.src = `data:image/webp;base64,${t.data}`; await image.decode(); return image; };
    const caption = (t: (typeof tiles)[number], x: number, y: number, more = '') => { g.fillStyle = '#222'; g.fillText(`${t.slot} ${t.width}×${t.height} ${t.source}${more}`, x, y); };
    for (const [k, t] of small.entries()) {
      const image = await load(t), x = pad + (k % cols) * (box + pad), y = pad + Math.floor(k / cols) * (box + label + pad);
      if (t.panel) { const s = box / Math.max(t.width, t.height); g.drawImage(image, x, y, t.width * s, t.height * s); }
      else for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) g.drawImage(image, x + i * cell, y + j * cell, cell, cell);
      caption(t, x, y + box + 14);
    }
    for (const [k, t] of cards.entries()) { // cut at alpha 0.5, as the scene draws cards
      const cut = document.createElement('canvas'); cut.width = cut.height = atlas; const cg = cut.getContext('2d', {willReadFrequently: true});
      if (!cg) throw new Error('Cannot create the transparency mask');
      cg.drawImage(await load(t), 0, 0, atlas, atlas); const d = cg.getImageData(0, 0, atlas, atlas);
      for (let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] >= 128 ? 255 : 0; cg.putImageData(d, 0, 0);
      for (const [q, [ground, name]] of [['#808080', 'grey'], ['#9fb8d0', 'sky']].entries()) {
        const x = pad + (2 * k + q) * (atlas + pad), y = pad + rows * (box + label + pad);
        g.fillStyle = ground; g.fillRect(x, y, atlas, atlas); g.drawImage(cut, x, y); caption(t, x, y + atlas + 14, ` over ${name}, cut at 0.5`);
      }
    }
    return [...await window.encode(c, 'image/png')];
  }, await Promise.all(files.map(async f => ({...f, panel: f.slot in SPACE_ART.panels, data: (await readFile(new URL(f.file, out))).toString('base64')}))));
  await mkdir(new URL('.', sheetPath), {recursive: true});
  await writeFile(sheetPath, Buffer.from(sheet));
} finally { await browser.close(); }
process.exit(failed ? 1 : 0);
