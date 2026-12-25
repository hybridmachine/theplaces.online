// Offline jigsaw pictures: crops each source to the puzzle's shape and encodes a full and a small WebP in headless
// Chromium, at the best quality that fits each size limit, then writes export.json.
// node scripts/prepare-puzzle-assets.ts [--only id] [--grid]
// --only takes one puzzle; run it once for each. --grid also draws the puzzle's cut over its picture, to docs/puzzle-validation/<id>-grid.jpg.
import {createHash} from 'node:crypto';
import {existsSync, realpathSync} from 'node:fs';
import {mkdir, readFile, readdir, rename, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {crc32, inflateSync} from 'node:zlib';
import {PUZZLES, FULL, SMALL} from '../shared/lakeside-puzzles.ts';
import {COUNT, COLS, ROWS, PIECE, cutEdges, outline} from '../shared/jigsaw.ts';

const root = new URL('../', import.meta.url), at = (path: string) => new URL(path, root);
const out = at('public/assets/lakeside-puzzles-v1/'), overlays = at('docs/puzzle-validation/');
export const sourcePath = (id: string) => id === 'cottage' ? 'public/assets/lakeside-day.png' : `artwork/lakeside-puzzles-v1/${id}.png`;
const SIZES = [{size: 'full', suffix: '', dimensions: FULL, limit: 700_000},
  {size: 'small', suffix: '-small', dimensions: SMALL, limit: 160_000}];

// Which puzzles to export. Without --only, every one that has a source; the others are reported.
export function choose(args: string[], has: (id: string) => boolean) {
  const ids = PUZZLES.map(p => p.id), i = args.indexOf('--only');
  const odd = args.find((arg, k) => arg !== '--grid' && k !== i && (i < 0 || k !== i + 1));
  if (odd !== undefined) throw new Error(`${odd} is not understood here. Use [--only id] [--grid]`);
  if (i < 0) return {wanted: ids.filter(has), missing: ids.filter(id => !has(id))};
  const id = args[i + 1];
  if (!ids.includes(id)) throw new Error(`--only takes one of: ${ids.join(', ')}`);
  if (!has(id)) throw new Error(`${id}: source ${sourcePath(id)} is missing`);
  return {wanted: [id], missing: []};
}

const PASSES = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]];   // of an interlaced one: first x and y, then steps

// A PNG's [width, height], once it is known to be whole. A browser would draw what it could of a damaged one and say nothing.
export function pngSize(bytes: Buffer): [number, number] {
  if (bytes.subarray(0, 8).toString('latin1') !== '\x89PNG\r\n\x1a\n') throw new Error('not a PNG');
  const chunks: {type: string; data: Buffer}[] = [];
  for (let i = 8; chunks.at(-1)?.type !== 'IEND';) {
    const end = i + 12 <= bytes.length ? i + 12 + bytes.readUInt32BE(i) : Infinity;
    if (end > bytes.length) throw new Error('cut short');
    if (crc32(bytes.subarray(i + 4, end - 4)) !== bytes.readUInt32BE(end - 4)) throw new Error('damaged');
    chunks.push({type: bytes.toString('latin1', i + 4, i + 8), data: bytes.subarray(i + 8, end - 4)});
    i = end;
  }
  const [{type, data: head}] = chunks;
  if (type !== 'IHDR' || head.length !== 13) throw new Error('damaged');
  const width = head.readUInt32BE(0), height = head.readUInt32BE(4), bits = head[8] * [1, NaN, 3, 1, 2, NaN, 4][head[9]];
  // Every row of every pass is its pixels, in whole bytes, after one byte more.
  const length = (head[12] ? PASSES : [[0, 0, 1, 1]]).reduce((sum, [x, y, dx, dy]) => {
    const w = Math.ceil((width - x) / dx), h = Math.ceil((height - y) / dy);
    return w > 0 && h > 0 ? sum + h * (1 + Math.ceil(w * bits / 8)) : sum;
  }, 0);
  let pixels = null;
  try { pixels = inflateSync(Buffer.concat(chunks.filter(c => c.type === 'IDAT').map(c => c.data)), {maxOutputLength: length + 1}); } catch { /* said below */ }
  if (pixels?.length !== length) throw new Error('damaged');
  return [width, height];
}

// The central [x, y, width, height] of a source that has the full picture's aspect.
export function cropFor(width: number, height: number) {
  if (width < FULL[0] || height < FULL[1]) throw new Error(`${width}×${height} is smaller than ${FULL.join('×')}`);
  if (Math.abs(width / height / (16 / 9) - 1) > .01) throw new Error(`${width}×${height} is more than 1% off 16:9`);
  const aspect = FULL[0] / FULL[1], w = Math.min(width, height * aspect), h = Math.min(height, width / aspect);
  return [(width - w) / 2, (height - h) / 2, w, h];
}

// Writes a file beside its place and then moves it there, so that no one ever finds half of one.
export async function replaceFile(path: URL | string, bytes: Parameters<typeof writeFile>[1]) {
  const half = `${path instanceof URL ? fileURLToPath(path) : path}.${process.pid}.tmp`;
  try { await writeFile(half, bytes); await rename(half, path); } catch (e) { await rm(half, {force: true}).catch(() => {}); throw e; }
}

// Removes what a run that was killed left half written. One still running keeps its own.
export async function clearHalves(folder: URL | string) {
  for (const name of await readdir(folder).catch(() => [])) {
    const id = /\.(?:webp|json|jpg)\.(\d+)\.tmp$/.exec(name)?.[1];
    if (!id) continue;
    try { process.kill(+id, 0); } catch (e) { if (e instanceof Error && 'code' in e && e.code === 'ESRCH') await rm(join(folder instanceof URL ? fileURLToPath(folder) : folder, name), {force: true}); }
  }
}

async function main(args: string[]) {
  const {wanted, missing} = choose(args, id => existsSync(at(sourcePath(id))));
  for (const id of missing) console.log(`${id}: not exported, ${sourcePath(id)} is missing`);
  for (const folder of [out, overlays]) await clearHalves(folder);
  // Every source is judged before anything is written.
  const sources = await Promise.all(wanted.map(async id => {
    const bytes = await readFile(at(sourcePath(id)));
    try { return {id, bytes, crop: cropFor(...pngSize(bytes))}; } catch (e) { throw new Error(`${id}: ${e instanceof Error ? e.message : String(e)}`, {cause: e}); }
  }));

  const {chromium} = await import('playwright');
  const browser = await chromium.launch(process.env.BROWSER_EXECUTABLE ? {executablePath: process.env.BROWSER_EXECUTABLE} : {});
  const results = [];
  try {
    const page = await browser.newPage();
    for (const {id, bytes, crop} of sources) {
      const puzzle = PUZZLES.find(p => p.id === id);
      if (!puzzle) throw new Error('Unknown puzzle ' + id);
      const cut = cutEdges(puzzle.seed);
      // Outlines in full-picture pixels, each a start and then bezier triples.
      const scale = [FULL[0] / (COLS * PIECE[0]), FULL[1] / (ROWS * PIECE[1])];
      const grid = args.includes('--grid') ? Array.from({length: COUNT}, (_, i) => {
        const centre = [(i % COLS + .5) * PIECE[0], (Math.floor(i / COLS) + .5) * PIECE[1]];
        return outline(cut, i).map(point => point.map((v, k) => (v + centre[k]) * scale[k]));
      }) : null;
      const encoded = await page.evaluate(async ({data, crop, full, sizes, grid}) => {
        const image = new Image(); image.src = 'data:image/png;base64,' + data;
        try { await image.decode(); } catch { return null; }
        const draw = (from: CanvasImageSource, rect: readonly number[], [width, height]: readonly number[]) => {
          const canvas = Object.assign(document.createElement('canvas'), {width, height});
          const g = canvas.getContext('2d');
          if (!g) throw new Error('A 2D canvas is required');
          g.imageSmoothingQuality = 'high';
          g.drawImage(from, rect[0], rect[1], rect[2], rect[3], 0, 0, width, height);
          return canvas;
        };
        const encode = async (canvas: HTMLCanvasElement, type: string, quality: number) =>
          new Uint8Array(await (await new Promise<Blob>((ok, fail) => canvas.toBlob(blob => blob ? ok(blob) : fail(new Error('Encoding failed')), type, quality))).arrayBuffer());
        const whole = draw(image, crop, full);
        const pictures = [];
        for (const {dimensions, limit} of sizes) {
          const canvas = dimensions[0] === full[0] ? whole : draw(whole, [0, 0, ...full], dimensions);
          let percent = 99, bytes; // Chromium's WebP at 1 is lossless
          while ((bytes = await encode(canvas, 'image/webp', percent / 100)).length > limit && percent > 50) percent--;
          pictures.push({quality: percent / 100, bytes: [...bytes]});
        }
        if (!grid) return {pictures};
        const g = whole.getContext('2d');
        if (!g) throw new Error('A 2D canvas is required');
        for (const [width, colour] of [[3, 'rgba(0,0,0,.55)'], [1, '#fff']] as const) {
          g.lineWidth = width; g.strokeStyle = colour;
          for (const [start, ...rest] of grid) {
            g.beginPath(); g.moveTo(start[0], start[1]);
            for (let i = 0; i < rest.length; i += 3) g.bezierCurveTo(rest[i][0], rest[i][1], rest[i+1][0], rest[i+1][1], rest[i+2][0], rest[i+2][1]);
            g.stroke();
          }
        }
        return {pictures, overlay: [...await encode(whole, 'image/jpeg', .9)]};
      }, {data: bytes.toString('base64'), crop, full: FULL, sizes: SIZES, grid});
      if (!encoded) throw new Error(`${id}: ${sourcePath(id)} cannot be decoded`);
      results.push({id, source: bytes, ...encoded});
    }
  } finally {
    await browser.close();
  }

  const entries = results.flatMap(({id, source, pictures}) => SIZES.map(({size, suffix, dimensions: [width, height], limit}, k) => {
    const bytes = Buffer.from(pictures[k].bytes), file = `${id}${suffix}.webp`;
    if (bytes.subarray(8, 12).toString('latin1') !== 'WEBP') throw new Error(`${file}: the browser did not encode WebP`);
    if (bytes.length > limit) throw new Error(`${file}: ${bytes.length} bytes is over ${limit}`);
    return {bytes, entry: {id, size, file, width, height, quality: pictures[k].quality, bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      source: sourcePath(id), sourceSha256: createHash('sha256').update(source).digest('hex')}};
  }));
  await mkdir(out, {recursive: true});
  const manifest = new URL('export.json', out);
  const previous: (typeof entries)[number]["entry"][] = existsSync(manifest) ? JSON.parse(await readFile(manifest, 'utf8')).files : [];
  const kept = new Map(previous.filter(f => existsSync(new URL(f.file, out))).map(f => [f.file, f]));
  for (const {bytes, entry} of entries) {
    await replaceFile(new URL(entry.file, out), bytes);
    kept.set(entry.file, entry);
    console.log(`${entry.file}: ${entry.width}×${entry.height}, quality ${entry.quality}, ${entry.bytes} bytes`);
  }
  const order = PUZZLES.flatMap(p => SIZES.map(s => `${p.id}${s.suffix}.webp`));
  await replaceFile(manifest, JSON.stringify({version: 1, files: order.filter(f => kept.has(f)).map(f => kept.get(f))}, null, 2) + '\n');
  for (const result of results) {
    if (!result.overlay) continue;
    const {id, overlay} = result;
    const path = `docs/puzzle-validation/${id}-grid.jpg`;
    await mkdir(overlays, {recursive: true});
    await replaceFile(at(path), Buffer.from(overlay));
    console.log(path);
  }
}

// Run when called as a script; the tests import the rules above without a browser.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url))
  await main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exit(1); });
