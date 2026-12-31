// How well the captain's chess pieces can be told from their squares and from each other, for check-chess-browser.ts --captures: in four lights, at two sizes, and as a colour-blind visitor sees them.
import {writeFile} from 'node:fs/promises';
import {shot, type VisitPage} from './puzzle-visitor.ts';
import {openBox, press, spots, wait, type Kit} from './chess-visitor.ts';

const POSITION = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 a7a6', LIGHT = 'a1 c1 g1 h2 b1 d1 f1 d3 e4'.split(' '), DARK = 'd6 g7 f6 d8 a6 b7 h7 a8 e8'.split(' ');   // nobody stands in front of these
const PALE = (square: string) => (square.charCodeAt(0) + Number(square[1])) % 2 === 1;   // a1 is a dark square
// What is seen without one of the three kinds of cone (Machado, Oliveira and Fernandes 2009, at their full strength), for linear light.
const VISIONS = {'all colours': [1, 0, 0, 0, 1, 0, 0, 0, 1], 'no red': [.152286, 1.052583, -.204868, .114503, .786281, .099216, -.003882, -.048116, 1.051998], 'no green': [.367322, .860646, -.227968, .280085, .672501, .047413, -.01182, .04294, .968881], 'no blue': [1.255528, -.076749, -.178779, -.078411, .930809, .147602, .004733, .691367, .3039]} as const;
/** `edge` is how a piece contrasts with what is seen right beside its outline, and `tone` how light its body is. */
interface Pair {square: string; pair: string; vision: string; edge: number; tone: number}

/** Takes the pieces off the picture, or puts them back. Their shadows and the darkness at their feet stay, being no part of them. */
const pieces = (page: VisitPage, there: boolean) => page.evaluate(async there => {
  const {Mesh, Material} = await import('/assets/vendor/three-0.170.0.module.js');
  window.chessScene?.getObjectByName('pieces')?.traverse(node => { if (node instanceof Mesh && node.name !== 'contact') for (const made of [node.material].flat()) if (made instanceof Material) { made.colorWrite = there; made.depthWrite = there; } });
}, there);

export function readable(kit: Kit) {
  const {check, come, gone, browser, dir, measured} = kit;
  async function legible() {
    const all: (Pair & {size: string; light: string})[] = [], bench = await browser.newPage(), tiles: {name: string; image: string}[] = [];
    await bench.setContent('<canvas></canvas>');
    for (const [size, options] of [['portrait', {width: 390, height: 844, touch: true, density: 2}], ['small phone', {width: 320, height: 568, touch: true, density: 2}]] as const) for (const light of ['day', 'dusk', 'night', 'rain']) {
      const page = await come({...options, light, still: true, tier: 'light', game: {moves: POSITION}}); await openBox(page); await press(page, 'Carry on');
      await page.evaluate(async () => { const {Object3D} = await import('/assets/vendor/three-0.170.0.module.js'), was = Object3D.prototype.onBeforeRender; Object3D.prototype.onBeforeRender = function (...all) { if (this.name === 'chess') window.chessScene = this; was.apply(this, all); }; }); await wait(900);
      const squares = [...LIGHT, ...DARK], feet = await spots(page, squares), heads = await spots(page, squares, true), withThem = await shot(page); await pieces(page, false); await wait(500); const without = await shot(page); await pieces(page, true);
      const rows = await bench.evaluate(async ({images, boxes, visions}) => {
        const [there, bare] = await Promise.all(images.map(async data => { const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), canvas = new OffscreenCanvas(bitmap.width, bitmap.height), ctx = canvas.getContext('2d'); if (!ctx) throw new Error('No canvas'); ctx.drawImage(bitmap, 0, 0); return ctx.getImageData(0, 0, bitmap.width, bitmap.height); }));
        const linear = (v: number) => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, middle = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0, against = (a: number, b: number) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
        return boxes.flatMap(({square, pair, x, y, width, height}) => visions.map(([vision, m]) => {
          const seen = (d: Uint8ClampedArray, i: number) => { const [r, g, b] = [linear(d[i]), linear(d[i + 1]), linear(d[i + 2])]; return [0, 3, 6].map(k => Math.min(1, Math.max(0, m[k] * r + m[k + 1] * g + m[k + 2] * b))); }, bright = ([r, g, b]: number[]) => .2126 * r + .7152 * g + .0722 * b;
          const body: number[] = [], edges: number[] = [], is = (px: number, py: number) => { const i = (py * there.width + px) * 4; return Math.abs(there.data[i] - bare.data[i]) + Math.abs(there.data[i + 1] - bare.data[i + 1]) + Math.abs(there.data[i + 2] - bare.data[i + 2]) > 18; };
          for (let py = Math.round(y); py < y + height; py++) for (let px = Math.round(x); px < x + width; px++) { if (!is(px, py)) continue; body.push(bright(seen(there.data, (py * there.width + px) * 4))); for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1]]) if (!is(px + dx, py + dy) && !is(px + dx * 3, py + dy * 3) && is(px - dx * 2, py - dy * 2)) edges.push(against(bright(seen(there.data, ((py - dy * 2) * there.width + px - dx * 2) * 4)), bright(seen(there.data, ((py + dy * 3) * there.width + px + dx * 3) * 4)))); }
          return {square, pair, vision, edge: +middle(edges).toFixed(2), tone: +middle(body).toFixed(4)};
        }));
      }, {images: [withThem, without].map(b => b.toString('base64')), visions: Object.entries(VISIONS).map(([name, m]) => [name, [...m]] as const), boxes: squares.map((square, i) => { const {x, y} = feet[i], tall = y - heads[i].y, wide = options.width / 8 * .62; return {square, pair: `${LIGHT.includes(square) ? 'light' : 'dark'} on ${PALE(square) ? 'light' : 'dark'}`, x: (x - wide / 2) * 2, y: (y - tall * 1.15) * 2, width: wide * 2, height: (tall * 1.15 + wide * .22) * 2}; })});
      all.push(...rows.map(row => ({size, light, ...row}))); if (size === 'portrait') tiles.push({name: light, image: withThem.toString('base64')}); await gone(page, `readable ${size} ${light}`);
    }
    // For each pair, light and kind of eye: the middle piece, which 104 judges, and the worst, which nothing does. Light pawns on light squares come to about 1.1.
    const table: Record<string, unknown> = {}, key = ({pair, size, light, vision}: typeof all[number]) => `${pair}, ${size}, ${light}, ${vision}`, mid = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1];
    for (const name of new Set(all.map(key))) { const of = all.filter(row => key(row) === name), worst = of.reduce((a, b) => b.edge < a.edge ? b : a); table[name] = {outline: mid(of.map(r => r.edge)), worst: worst.edge, at: worst.square}; } measured.readable = table;
    const sides: Record<string, number> = {}, nearest: Record<string, number> = {}; for (const row of all) { const where = `${row.size}, ${row.light}, ${row.vision}`; if (where in sides) continue; const tone = (side: string) => all.filter(r => `${r.size}, ${r.light}, ${r.vision}` === where && r.pair.startsWith(side)).map(r => r.tone), pale = tone('light').sort((a, b) => a - b), dark = tone('dark').sort((a, b) => a - b), between = (out: number) => +((pale[out] + .05) / (dark[dark.length - 1 - out] + .05)).toFixed(2); sides[where] = between(1); nearest[where] = between(0); } measured.sides = {'leaving out one of each': sides, 'all of them': nearest};
    check(103, 'Leaving out the darkest light piece and the lightest dark one, the bodies of the two sides are at least 3:1 apart, in every light, on both phones and with any colour blindness. With those two there is no limit', Object.values(sides).every(ratio => ratio >= 3), sides);
    const faint = Object.entries(table).filter(([, row]) => (row as {outline: number}).outline < 1.25); check(104, 'Of the light and of the dark pieces on either kind of square, the one in the middle shows by a quarter at least across its outline. For the worst there is no limit, and it is written down', !faint.length, Object.fromEntries(faint));
    // One picture of it all: the middle of the board in each light, as each kind of eye sees it.
    const sheet = await bench.evaluate(async ({tiles, visions}) => {
      const W = 330, H = 248, canvas = document.querySelector('canvas'), ctx = canvas?.getContext('2d'); if (!canvas || !ctx) throw new Error('No canvas'); canvas.width = W * tiles.length + 70; canvas.height = H * visions.length + 26; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = '#222'; ctx.font = '15px sans-serif';
      const linear = (v: number) => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, coded = (v: number) => 255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055);
      for (const [t, {name, image}] of tiles.entries()) { ctx.fillText(name, 70 + t * W + 8, 18); const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${image}`)).blob()); for (const [v, [vision, m]] of visions.entries()) { if (!t) ctx.fillText(vision, 2, 26 + v * H + 20, 66); ctx.drawImage(bitmap, 60, 236, 660, 496, 70 + t * W, 26 + v * H, W, H); const area = ctx.getImageData(70 + t * W, 26 + v * H, W, H), {data} = area; for (let i = 0; i < data.length; i += 4) { const c = [linear(data[i]), linear(data[i + 1]), linear(data[i + 2])]; for (const k of [0, 1, 2]) data[i + k] = coded(Math.min(1, Math.max(0, m[k * 3] * c[0] + m[k * 3 + 1] * c[1] + m[k * 3 + 2] * c[2]))); } ctx.putImageData(area, 70 + t * W, 26 + v * H); } }
      return canvas.toDataURL('image/jpeg', .84).split(',')[1];
    }, {tiles, visions: Object.entries(VISIONS).map(([name, m]) => [name, [...m]] as const)}); await writeFile(`${dir}/readable.jpg`, Buffer.from(sheet, 'base64')); await bench.close();
  }
  return [legible];
}
