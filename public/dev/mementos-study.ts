import {required} from '../../shared/guards.ts';
// The twelve objects on a plain floor, each seen from standing height at the size a visitor sees it in a window this big.
// The form's fields can be given in the address: ?id=bell&light=lamp&floor=shore&far=1.6&zoom=3&sparks=0&edge=1&held=1&at=3&slope=1&spin=1&turn=90,
// and &bare=1 hides the form for a capture. `edge` is what the sparks have by day where the Old Oak lays patches of sun, and nowhere else.
// <html data-drawn> is set once everything has loaded and been drawn.
import * as THREE from '../assets/vendor/three-0.170.0.module.js';
import {MEMENTO_IDS, type MementoId} from '/shared/mementos.js';
import {LAKESIDE_SPACE} from '/shared/lakeside-space.js';
import {MEMENTOS} from '/shared/lakeside-mementos.js';
import {bakeMemento} from '../space/mementos/models.ts';
import {LOOP, createSparks} from '../space/mementos/sparks.ts';
import {verticalFov} from '../space/view-settings.ts';

const asked = new URLSearchParams(location.search);
const canvas = required(document.querySelector<HTMLCanvasElement>('#study'), '#study'), form = required(document.querySelector<HTMLFormElement>('#choices'), '#choices');
const field = (name: string) => required(form.querySelector<HTMLInputElement | HTMLSelectElement>(`[name=${name}]`), name);
const ticked = (name: string) => { const box = field(name); return box instanceof HTMLInputElement && box.checked; };
for (const {id, name} of MEMENTOS) field('id').append(new Option(name, id));
for (const [name, value] of asked) {
  const input = form.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${CSS.escape(name)}"]`);
  if (input instanceof HTMLInputElement && input.type === 'checkbox') input.checked = value !== '0'; else if (input) input.value = value;
}
form.hidden = asked.get('bare') === '1';

const renderer = new THREE.WebGLRenderer({canvas, antialias: true, preserveDrawingBuffer: true});
renderer.setPixelRatio(devicePixelRatio); renderer.setScissorTest(true);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .05, 60);
scene.background = new THREE.Color('#5d6b66');
const day = new THREE.HemisphereLight('#dfe9f2', '#8a7a5e', 1.5), sun = new THREE.DirectionalLight('#fff1d8', 1.7), night = new THREE.HemisphereLight('#4a4660', '#30241a', .5), lamp = new THREE.PointLight('#ffb45e', 7, 0, 2);
sun.position.set(-3, 5, 2); sun.target.position.set(0, 0, 0);
scene.add(day, sun, night, lamp);

const loader = new THREE.TextureLoader(), FLOORS = {boards: '/assets/lakeside-interior-v1/floorboards.webp', shore: '/assets/lakeside-space-v1/shore.webp', meadow: '/assets/lakeside-space-v1/meadow.webp'};
const grounds = new Map(await Promise.all(Object.entries(FLOORS).map(async ([name, url]) => {
  const map = await loader.loadAsync(url);
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(8, 8); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return [name, new THREE.MeshLambertMaterial({map})] as const;
})));
const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2)); scene.add(floor);

const body = new THREE.MeshLambertMaterial({vertexColors: true});
const sparks = createSparks(THREE);
// Each is made as for a sunlit deck, and has its edge or not by how much sun it is told there is.
const models = MEMENTO_IDS.map(id => {
  const {body: solid, glow} = bakeMemento(THREE, id, {place: 'yard', position: [0, 0], yaw: 0}, 0, [0, 0, 1], undefined, 1), group = new THREE.Group(), motes = new THREE.Mesh(glow, sparks.material);
  group.add(new THREE.Mesh(solid, body), motes); scene.add(group);
  return {id, group, motes};
});

function draw(id: MementoId, [x, y, w, h]: readonly number[]) {
  const width = innerWidth, height = innerHeight, far = Number(field('far').value);
  for (const model of models) model.group.visible = model.id === id;
  camera.fov = verticalFov(width / height); camera.aspect = width / height; camera.zoom = Number(field('zoom').value);
  camera.position.set(0, LAKESIDE_SPACE.eyeHeight, far); camera.lookAt(0, .05, 0);
  // The middle of the whole window's view, as much of it as fits here.
  camera.setViewOffset(width, height, (width - w) / 2, (height - h) / 2, w, h);
  renderer.setViewport(x, height - y - h, w, h); renderer.setScissor(x, height - y - h, w, h);
  renderer.render(scene, camera);
}

field('at').setAttribute('max', String(LOOP));
const started = performance.now();
let shown = '';
function frame() {
  const only = MEMENTO_IDS.find(id => id === field('id').value), dark = field('light').value === 'lamp', spin = ticked('spin') ? (performance.now() - started) / 4000 : 0;
  const seconds = ticked('held') ? Number(field('at').value) : (performance.now() - started) / 1000;
  const now = [innerWidth, innerHeight, spin, seconds, ...[...form.elements].map(e => e instanceof HTMLInputElement ? `${e.value}${e.checked}` : e instanceof HTMLSelectElement ? e.value : '')].join();
  requestAnimationFrame(frame);
  if (now === shown) return;
  shown = now;
  sparks.time(seconds, !dark && ticked('edge') ? 1 : 0);
  day.visible = sun.visible = !dark; night.visible = lamp.visible = dark;
  lamp.position.set(-.9, 1.3, .3);
  floor.material = required(grounds.get(field('floor').value), 'floor');
  const slope = new THREE.Euler(.17, 0, .12), tilt = ticked('slope') ? slope : new THREE.Euler();
  floor.rotation.copy(tilt);
  for (const {group, motes} of models) {
    group.rotation.copy(tilt); group.rotateY(Number(field('turn').value) * Math.PI / 180 + spin);
    motes.visible = ticked('sparks');
  }
  renderer.setSize(innerWidth, innerHeight, false);
  const columns = innerWidth > innerHeight ? 4 : 3, rows = 12 / columns, w = innerWidth / columns, h = innerHeight / rows;
  if (only) draw(only, [0, 0, innerWidth, innerHeight]);
  else MEMENTO_IDS.forEach((id, i) => draw(id, [i % columns * w, Math.floor(i / columns) * h, w, h]));
  document.documentElement.dataset.drawn = '1';
}
frame();
