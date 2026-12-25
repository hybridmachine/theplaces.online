// Offline only. See artwork/old-oak-trees-v1/README.md for the source files.
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {atlas, portraits} from '../public/space/oak-portraits.ts';

const dir = process.argv[2];
if (!dir) throw new Error('Supply the directory containing the public-domain originals');
const browser = await chromium.launch({executablePath: process.env.BROWSER_EXECUTABLE});
try {
  const page = await browser.newPage();
  const canvas = await page.evaluateHandle(({size, height}) => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = height;
    return canvas;
  }, atlas.surfaces.trees);
  for (const [i, plate] of portraits.entries()) {
    const bytes = await readFile(join(dir, plate.species));
    const src = 'data:image/' + (bytes[0] === 137 ? 'png' : 'jpeg') + ';base64,' + bytes.toString('base64');
    await page.evaluate(async ({canvas, src, plate, i}) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const c = canvas.getContext('2d', {alpha: false}) ?? (() => { throw new Error('A 2D canvas is required'); })();
      c.save();
      c.translate(i % 4 * 512, Math.floor(i / 4) * 768);
      c.fillStyle = '#faf5e6';
      c.fillRect(0, 0, 512, 768);
      c.strokeStyle = '#ac864e';
      c.lineWidth = 2;
      c.strokeRect(24, 24, 464, 720);
      c.strokeRect(44, 516, 424, 1);
      const scale = Math.min(424 / image.width, 456 / image.height);
      const w = image.width * scale, h = image.height * scale;
      c.imageSmoothingQuality = 'high';
      c.drawImage(image, 256 - w/2, 272 - h/2, w, h);
      c.textAlign = 'center';
      function line(text: string, y: number, font: string, colour = '#212f25') {
        c.font = font;
        c.fillStyle = colour;
        c.fillText(text, 256, y, 430);
      }
      line(plate.name, 562, '42px Georgia, serif');
      line(plate.species, 595, 'italic 28px Georgia, serif');
      line(plate.region, 635, '25px Arial, sans-serif');
      line(plate.fact, 668, '25px Arial, sans-serif');
      line(plate.source + '  ·  ' + plate.status + '  ·  2026', 718, 'bold 25px Arial, sans-serif',
        plate.status === 'Least Concern' ? '#245135' : '#89391d');
      c.restore();
    }, {canvas, src, plate, i});
  }
  const encoded = await canvas.evaluate(c => c.toDataURL('image/webp', .93).split(',')[1]);
  const output = join('public', atlas.base);
  await mkdir(output, {recursive: true});
  await writeFile(join(output, atlas.surfaces.trees.file), Buffer.from(encoded, 'base64'));
} finally {
  await browser.close();
}
