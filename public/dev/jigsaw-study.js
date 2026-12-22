// The table on its own, without the room. Any of these can be asked for together:
//   ?boxes=2|3                        more boxes, with stand-ins for the pictures that aren't painted yet
//   ?states=started,closed,finished   the boxes in this order, as if each had been left so. Replaces what this tab kept
//   ?picture=missing, ?small=missing  full or small pictures that aren't there
//   ?storage=0                        a browser that keeps nothing
import {JigsawTable, loadPicture} from '../space/jigsaw/index.js';
import {JIGSAW_KEY, JigsawMemory} from '../space/jigsaw/memory.js';
import {COLS, PIECE, pack, tipOut} from '/shared/jigsaw.js';
import {FULL, PUZZLES, pictureUrl} from '/shared/lakeside-puzzles.js';

const asked = new URLSearchParams(location.search), root = document.querySelector('#puzzle-table'), status = document.querySelector('#status'), away = document.querySelector('#away');
const puzzles = PUZZLES.map((p, i) => ({...p, ready: p.ready || i < Number(asked.get('boxes'))}));
const storage = asked.get('storage') === '0' ? null : sessionStorage;

const whole = {order: tipOut(1).order, pieces: Array.from({length: 200}, (_, i) => ({x: 31500 + i % COLS * PIECE[0], y: 17812 + Math.floor(i / COLS) * PIECE[1], turn: 0, group: 0}))};
asked.get('states')?.split(',').forEach((state, i) => {
  const {id} = PUZZLES[i], key = `${JIGSAW_KEY}:${id}`;
  storage?.removeItem(JIGSAW_KEY);
  if (state === 'closed') storage?.removeItem(key);
  else storage?.setItem(key, JSON.stringify(pack(id, state === 'finished' ? whole : tipOut(7 + i), {rev: 1, view: null, done: state === 'finished' ? 1 : null})));
});

// The cottage by night for the lanterns, and by day in other colours for the bottle.
const STAND_INS = {'sealed-sea': ['/assets/lakeside-day.png', 'hue-rotate(150deg)'], lanterns: ['/assets/lakeside-night.png', 'none']};
async function standIn([url, filter]) {
  const image = await loadPicture(url), canvas = Object.assign(document.createElement('canvas'), {width: FULL[0], height: FULL[1]}), g = canvas.getContext('2d');
  g.filter = filter; g.drawImage(image, 0, 0, ...FULL);
  return loadPicture(URL.createObjectURL(await new Promise(done => canvas.toBlob(done, 'image/jpeg'))));
}
function loadImage(url) {
  const small = url.includes('-small'), missing = url.includes('puzzles') && asked.get(small ? 'small' : 'picture') === 'missing';
  const other = PUZZLES.find(p => !p.ready && [pictureUrl(p.id), pictureUrl(p.id, true)].includes(url));
  return missing ? loadPicture('/assets/missing.webp') : other ? standIn(STAND_INS[other.id]) : loadPicture(url);
}

const table = new JigsawTable({
  root, puzzles, loadImage, memory: new JigsawMemory({storage, ids: PUZZLES.map(p => p.id)}), reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  onLeave: () => { table.close(); away.inert = false; status.textContent = 'Everything is where you left it.'; document.querySelector('#sit').focus(); },
});
const sit = () => { away.inert = true; table.begin(); };
document.querySelector('#sit').addEventListener('click', sit);
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !root.hidden && !table.back()) table.onLeave(); });
(function frame() { table.render(); requestAnimationFrame(frame); })();
sit();
window.jigsaw = table;
