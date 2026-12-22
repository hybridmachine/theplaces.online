// The table on its own, without the room. ?picture=missing tries a picture that isn't there, and ?storage=0 a browser that keeps nothing.
import {JigsawTable, loadPicture} from '../space/jigsaw/index.js';
import {JigsawMemory} from '../space/jigsaw/memory.js';
import {PUZZLES, available} from '/shared/lakeside-puzzles.js';

const asked = new URLSearchParams(location.search), root = document.querySelector('#puzzle-table'), status = document.querySelector('#status');
const memory = new JigsawMemory({storage: asked.get('storage') === '0' ? null : sessionStorage, ids: PUZZLES.map(p => p.id)});
const table = new JigsawTable({
  root, memory, puzzles: PUZZLES, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  loadImage: url => loadPicture(asked.get('picture') === 'missing' && url.includes('puzzles') ? '/assets/missing.webp' : url),
  onLeave: () => { table.close(); status.textContent = 'Everything is where you left it.'; },
});
const sit = () => table.open(memory.open ?? available()[0].id).catch(error => { status.textContent = `${root.querySelector('.puzzle-line').textContent} (${error.message})`; });
document.querySelector('#sit').addEventListener('click', sit);
(function frame() { table.render(); requestAnimationFrame(frame); })();
sit();
window.jigsaw = table;
