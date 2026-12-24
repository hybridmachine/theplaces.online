import {required} from '../../shared/guards.ts';
// The table on its own, without the room. Any of these can be asked for together:
//   ?boxes=1|2                        only the first box, or the first two
//   ?states=started,closed,finished   the boxes in this order, as if each had been left so. Replaces what this tab kept
//   ?picture=missing, ?small=missing  full or small pictures that aren't there
//   ?storage=0                        a browser that keeps nothing
import {JigsawTable, loadPicture} from '../space/jigsaw/index.ts';
import {JIGSAW_KEY, JigsawMemory} from '../space/jigsaw/memory.ts';
import {COLS, PIECE, pack, tipOut} from '/shared/jigsaw.js';
import {PUZZLES} from '/shared/lakeside-puzzles.js';

const asked = new URLSearchParams(location.search), root = required(document.querySelector<HTMLElement>('#puzzle-table'), '#puzzle-table'), status = required(document.querySelector('#status'), '#status'), away = required(document.querySelector<HTMLElement>('#away'), '#away');
const puzzles = PUZZLES.map((p, i) => ({...p, ready: p.ready && i < Number(asked.get('boxes') ?? PUZZLES.length)}));
const storage = asked.get('storage') === '0' ? null : sessionStorage;

const whole = {order: tipOut(1).order, pieces: Array.from({length: 200}, (_, i) => ({x: 31500 + i % COLS * PIECE[0], y: 17812 + Math.floor(i / COLS) * PIECE[1], turn: 0, group: 0}))};
asked.get('states')?.split(',').forEach((state, i) => {
  const {id} = PUZZLES[i], key = `${JIGSAW_KEY}:${id}`;
  storage?.removeItem(JIGSAW_KEY);
  if (state === 'closed') storage?.removeItem(key);
  else storage?.setItem(key, JSON.stringify(pack(id, state === 'finished' ? whole : tipOut(7 + i), {rev: 1, view: null, done: state === 'finished' ? 1 : null})));
});

function loadImage(url: string) {
  const small = url.includes('-small'), missing = url.includes('puzzles') && asked.get(small ? 'small' : 'picture') === 'missing';
  return loadPicture(missing ? '/assets/missing.webp' : url);
}

const table = new JigsawTable({
  root, puzzles, loadImage, memory: new JigsawMemory({storage, ids: PUZZLES.map(p => p.id)}), reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  onLeave: () => { table.close(); away.inert = false; status.textContent = 'Everything is where you left it.'; required(document.querySelector<HTMLElement>('#sit'), '#sit').focus(); },
});
const sit = () => { away.inert = true; table.begin(); };
required(document.querySelector('#sit'), '#sit').addEventListener('click', sit);
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !root.hidden && !table.back()) table.onLeave(); });
(function frame() { table.render(); requestAnimationFrame(frame); })();
sit();
window.jigsaw = table;
