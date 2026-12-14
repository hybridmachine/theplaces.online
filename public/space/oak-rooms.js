import {entrance, flightA, FORK, oakFittings, oakRooms} from '../../shared/oak-rooms.js';
import {mergeGeometries, sheet, tube, toThree} from './geometry.js';
import {createInteriorLight} from './interior/light.js';

const timber = [.74, .54, .39], pale = [1.18, 1.02, .82], dark = [.23, .17, .14];
const brass = [2.1, 1.31, .46], glass = [4, 2.7, 1.35];
const lamps = [[-3, -8.76, 6.49], [-3, -5.2, 6.95], [0, -2.61, 6.59], [3.35, -2.25, 6.85], [-5, .92, 6.48], [5.35, 3.35, 8.8], [0, 4.9, 6.54]];
const scale = (rgb, n) => rgb.map(c => c * n);

export function pickOak(hit) {
  if (!hit) return null;
  if (hit.object.name.startsWith('oak-door')) return {point: [-3, -10.2], heading: Math.PI};
  if (hit.object.name !== 'oak-floor' || hit.face.normal.y < .5) return null;
  return {point: [hit.point.x, -hit.point.z], height: hit.point.y};
}

// The hall has its own daylight and lantern field but uses the cabin's vertex
// shader and shares the yard's textures. Nothing here owns the textures.
export function buildOakRooms(THREE, {art, interiorArt, bare = false} = {}) {
  const scene = new THREE.Scene(), batches = new Map(), skipped = [];
  const maps = {oak: interiorArt?.surfaces?.wood ?? art?.surfaces?.hills, bark: art?.surfaces?.bark};
  let light;
  try { light = createInteriorLight(THREE, {rooms: 1}); } catch { light = null; }

  function lit(g, colour, name = 'joinery') {
    const {position: p, normal, color: colours} = g.attributes;
    const weights = new Float32Array(p.count * 4), spill = new Float32Array(p.count * 2);
    const colors = colours ?? new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = -p.getZ(i), z = p.getY(i);
      const toward = (a, b, h) => {
        const u = a - x, v = b - y, w = h - z, d = Math.hypot(u, v, w);
        const facing = (u * normal.getX(i) - v * normal.getZ(i) + w * normal.getY(i)) / (d || 1);
        return (.52 + .48 * Math.max(0, facing)) / (1 + .18 * d * d);
      };
      const day = y < -5.5 ? toward(-2, -10, 5.3) : toward(3.6, -5.5, 5.94);
      let warmth = 0;
      for (const lamp of lamps) warmth += toward(...lamp);
      const tint = colour ?? [1, 1, 1];
      const shade = .84 + .15 * normal.getY(i) + .08 * normal.getX(i);
      for (let j = 0; j < 3; j++) colors.array[i * 3 + j] *= shade * tint[j];
      weights[4 * i] = .48 + day;
      weights[4 * i + 1] = .27 + warmth;
      spill[2 * i + 1] = -1;
    }
    g.setAttribute('color', colors);
    g.setAttribute('light', new THREE.BufferAttribute(weights, 4));
    g.setAttribute('spill', new THREE.BufferAttribute(spill, 2));
    if (!batches.has(name)) batches.set(name, []);
    batches.get(name).push(g);
  }

  // All planar pieces share a world-scale grain. Use a finer grid across walls
  // and decks to carry the falloff between lamps without adding scene lights.
  function face(origin, u, v, outward, colour, name) {
    const n = axis => Math.ceil(Math.hypot(...axis) / .78);
    lit(sheet(THREE, (s, t) => origin.map((q, i) => q + s * u[i] + t * v[i]), {
      ns: n(u), nt: n(v), outward, tile: 1.2,
      uvOffset: [(origin[0] + origin[1]) / 1.2, origin[2] / 1.2],
    }), colour, name);
  }
  function box(x, y, z, w, d, h, colour = timber, name) {
    const g = new THREE.BoxGeometry(w, h, d);
    const {position: p, normal: n, uv} = g.attributes;
    for (let i = 0; i < p.count; i++) {
      uv.setXY(i, n.getX(i) ? p.getZ(i) : p.getX(i), n.getY(i) ? p.getZ(i) : p.getY(i));
    }
    g.translate(...toThree([x, y, z]));
    lit(g, colour, name);
  }
  function rod(points, colour = timber, name, sides = 8) {
    lit(tube(THREE, points, {sides}), colour, name);
  }
  function floor(w, e, s, n, z, colour = timber, name = 'oak-floor') {
    const count = Math.ceil((n - s) / .24), step = (n - s) / count;
    for (let i = 0; i < count; i++) {
      const y = s + i * step;
      const plank = scale(colour, .97 + .075 * Math.sin(i * 9 + s));
      face([w, y, z], [e - w, 0, 0], [0, step - .008, 0], [0, 0, 1], plank, name);
      face([w, y + step - .008, z], [e - w, 0, 0], [0, .008, 0], [0, 0, 1], dark, name);
    }
  }
  function side(room, edge, horizontal, fixed, start, end, sign) {
    const {base, top} = room;
    const p = (u, z, offset = 0) => horizontal ? [u, fixed + offset * sign, z] : [fixed + offset * sign, u, z];
    const size = (width, depth, h) => horizontal ? [width, depth, h] : [depth, width, h];
    const beam = (u, z, width, h, tint = timber, inset = .05, depth = .10) =>
      box(...p(u, z, inset), ...size(width, depth, h), tint);
    const wall = (a, b, low = base, high = top) => {
      if (b - a < .001 || high - low < .001) return;
      face(p(a, low), size(b - a, 0, 0), [0, 0, high - low], size(0, sign, 0), pale);
      if (low === base) {
        beam((a + b) / 2, base + .13, b - a, .26, dark, .02, .04);
        const count = Math.ceil((b - a) / 1.8);
        for (let i = 1; i < count; i++) beam(a + i * (b - a) / count, (base + top) / 2, .13, top - base);
      }
    };
    let cursor = start;
    for (const [u, width, kind] of room[edge] ?? []) {
      const a = u - width / 2, b = u + width / 2;
      const low = kind === 'door' ? 3.6 : kind === 'lake' ? 4.88 : FORK;
      const high = kind === 'lake' ? 7 : kind === 'door' ? low + 2.2 : low + 2.28;
      wall(cursor, a);
      wall(a, b, base, low);
      wall(a, b, high);
      for (const q of [a - .065, b + .065]) beam(q, (low + high) / 2, .13, high - low, dark, .07, .14);
      beam(u, high + .085, width + .36, .17, dark, .075, .15);
      if (kind === 'lake') beam(u, low - .055, width + .38, .11, timber, .11, .22);
      if (kind === 'closed') {
        const name = 'joinery';
        box(...p(u, (low + high) / 2, -.045), ...size(width, .09, high - low), dark, name);
        for (let i = 0; i < 7; i++) {
          box(...p(a + (i + .5) * width / 7, (low + high) / 2, .018),
            ...size(width / 7 - .009, .036, high - low), i === 3 ? pale : timber, name);
        }
        for (const z of [low + .35, high - .35]) box(...p(u, z, .055), ...size(width, .045, .12), dark, name);
        box(...p(u + .42, low + 1, .1), ...size(.08, .08, .17), brass, name);
      }
      cursor = b;
    }
    wall(cursor, end);
  }
  for (const room of oakRooms) {
    const [w, e, s, n] = room.bounds;
    if (room.base === entrance.floor) {
      const {start, run, count, floor: z, rise} = entrance;
      floor(w, e, s, start, z);
      for (let i = 1; i <= count; i++) {
        const y = start + (i - 1) * run, h = z + i * rise;
        floor(w, e, y, y + run, h, i === 2 ? pale : timber);
        face([w, y, h - rise], [e - w, 0, 0], [0, 0, rise], [0, -1, 0], dark);
      }
      floor(w, e, start + count * run, n, FORK);
      for (const x of [w + .12, e - .12]) {
        rod([[x, s, z + .93, .055], [x, start, z + .93, .055], [x, start + count * run, FORK + .93, .055]], pale);
      }
    } else floor(w, e, s, n, room.base);
    face([w, s, room.top], [e - w, 0, 0], [0, n - s, 0], [0, 0, -1], timber);
    side(room, 'west', false, w, s, n, 1);
    side(room, 'east', false, e, s, n, -1);
    side(room, 'south', true, s, w, e, 1);
    side(room, 'north', true, n, w, e, -1);
  }

  // The fork holds up the high crossing. Its waist leaves both walks clear.
  rod([[0, 0, FORK, 2.4], [0, 0, 6.7, 2.33], [-.27, .1, 9.2, 1.89], [-.6, .55, 13.1, 1.6]], [2, 1.68, 1.22], 'bark', 40);
  rod([[.5, 0, 6.3, 1], [2, -1.36, 7.9, .75], [3.4, -1.9, 9.27, .52], [6.8, -1.95, 10.5, .31]], [2, 1.68, 1.22], 'bark', 16);
  box(0, -2.415, FORK + .96, 1.3, .14, 1.92, dark);
  for (let i = -3; i <= 3; i++) {
    const h = 1.56 + Math.sqrt(.36 - (.17 * i) ** 2);
    box(.17 * i, -2.51, FORK + h / 2, .16, .07, h, timber);
  }
  const arch = [[-.64, -2.51, FORK, .09]];
  for (let i = 0; i <= 14; i++) arch.push([-.64 * Math.cos(i * Math.PI / 14), -2.51, FORK + 1.56 + .64 * Math.sin(i * Math.PI / 14), .09]);
  rod([...arch, [.64, -2.51, FORK, .09]], pale);

  function rail(x, y, u, v, z, rise = 0) {
    const n = Math.ceil(Math.hypot(u, v) / .65);
    for (let i = 0; i <= n; i++) box(x + u * i / n, y + v * i / n, z + .51 + rise * i / n, .072, .072, 1.02);
    for (const h of [.45, 1]) rod([[x, y, z + h, .05], [x + u, y + v, z + h + rise, .05]], pale);
  }
  // The rim is open over an eight by six metre void. The stair arrives
  // through its own cut in the east deck.
  const a = flightA, y0 = a.y - a.length / 2, y1 = y0 + a.length;
  const gallery = FORK + a.rises * a.rise;
  for (const [w, e, s, n] of [[-7, -4, -5.5, 5.5], [-4, 4, -5.5, -3], [-4, 4, 3, 5.5],
    [4, 7, -5.5, y0], [4, 7, y1, 5.5], [4, 4.55, y0, y1], [6.15, 7, y0, y1]]) {
    box((w + e) / 2, (s + n) / 2, gallery - .11, e - w, n - s, .22);
  }
  for (const sign of [-1, 1]) {
    rail(4 * sign, -3, 0, 6, gallery);
    rail(-4, 3 * sign, 8, 0, gallery);
    rail(a.x + sign * .75, y0, 0, a.length, FORK, gallery - FORK);
    rail(-7, -1.95 + sign * .78, 14, 0, 10.56);
  }
  box(0, -1.95, 10.44, 14, 1.6, .24, dark);
  const run = a.length / (a.rises - 1);
  for (let i = 1; i < a.rises; i++) {
    const h = i * a.rise;
    box(a.x, y0 + (i - .5) * run, FORK + h / 2, a.width, run, h, i === 4 ? pale : timber);
  }
  rail(a.x - .75, y0, 1.5, 0, FORK);
  for (let i = -3; i <= 3; i++) box(a.x + i * .19, y0, FORK + .46, .16, .08, .9, dark);

  for (const [x, y, h] of lamps) {
    const ceiling = y < -5.5 ? 6.7 : h < 7 && (Math.abs(x) >= 4 || Math.abs(y) >= 3) ? gallery : 13.08;
    rod([[x, y, h, .018], [x, y, ceiling, .018]], dark);
    box(x, y, h, .19, .29, .27, glass);
    for (const z of [h - .16, h + .16]) box(x, y, z, .27, .36, .05, brass);
  }
  for (const [id, [x, y, w, d]] of Object.entries(oakFittings)) {
    if (bare) { skipped.push(id); continue; }
    if (id === 'shelves') {
      for (let i = 0; i < 6; i++) {
        const h = FORK + .13 + i * .36;
        box(x, y, h, w, d, .055, dark);
        if (i === 5) break;
        for (let j = 0; j < 20; j++) {
          const height = .21 + .065 * Math.sin(j * i + j);
          box(x, y - d / 2 + .13 + j * .111, h + .03 + height / 2, .34, .10, height, [dark, [.5, .72, .56], [.92, .33, .21], pale][(j + i) % 4]);
        }
      }
      for (const sign of [-1, 1]) box(x, y + sign * (d / 2 - .03), FORK + .98, w, .06, 1.96);
    } else {
      const h = id === 'table' ? .76 : .44;
      box(x, y, FORK + h - .05, w, d, .1, pale);
      for (const i of [-1, 1]) for (const j of [-1, 1]) {
        box(x + i * (w / 2 - .09), y + j * (d / 2 - .09), FORK + h / 2, .09, .09, h, dark);
      }
      if (id === 'chair') for (let i = -2; i <= 2; i++) box(x - .28, y + i * .12, FORK + .7, .07, .105, .61);
      else {
        box(x, y, FORK + h + .016, .54, d, .032, [.52, .86, .69]);
        for (const i of [-1, 1]) box(x + i * .51, y, FORK + h + .02, .3, .29, .04, [1.94, 1.88, 1.75]);
      }
    }
  }

  // A01's four folding leaves, with dark backing beyond their full travel.
  box(-3, -10.87, 4.7, 1.22, .08, 2.22, [.18, .13, .1], 'oak-door-recess');
  for (const sign of [-1, 1]) box(-3 + .62 * sign, -10.69, 4.7, .045, .38, 2.2, dark, 'oak-door-recess');
  for (const z of [3.58, 5.82]) box(-3, -10.69, z, 1.24, .38, .04, dark, 'oak-door-recess');
  for (let i = 0; i < 4; i++) {
    const name = 'oak-door-' + i, x = -3.45 + .30 * i;
    box(x, -10.5, 4.7, .296, .034, 2.2, timber, name);
    for (const z of [3.94, 5.45]) box(x, -10.47, z, .293, .035, .1, dark, name);
    if (i === 1 || i === 2) box(x, -10.45, 4.62, .045, .07, .2, brass, name);
  }
  const ring = Array.from({length: 25}, (_, i) => [-3 + .245 * Math.cos(i * Math.PI / 12), -10.455, 6.21 + .245 * Math.sin(i * Math.PI / 12), .03]);
  rod(ring, dark);
  for (let i = 0; i < 12; i += 6) rod([ring[i], ring[i + 12]], timber);
  lit(new THREE.CircleGeometry(.245, 24).translate(-3, 6.21, 10.48), [2.1, 2.1, 2.1], 'round-glass');
  const flat = map => new THREE.MeshBasicMaterial({map, vertexColors: true});
  const meshes = [];
  for (const [name, batch] of batches) {
    const map = (name === 'bark' ? maps.bark : maps.oak) ?? null;
    const material = light ? light.material({map}) : flat(map);
    const mesh = new THREE.Mesh(mergeGeometries(THREE, batch), material);
    mesh.name = name;
    meshes.push(mesh);
    scene.add(mesh);
  }
  const leaves = Array.from({length: 4}, (_, i) => {
    const mesh = scene.getObjectByName('oak-door-' + i);
    mesh.geometry.translate(3.45 - .30 * i, 0, -10.5);
    return mesh;
  });
  const setDoor = open => {
    const angle = Math.max(0, Math.min(1, open)) * 1.5;
    leaves.forEach((leaf, i) => {
      const sign = i < 2 ? -1 : 1, outer = i === 0 || i === 3;
      leaf.position.set(-3 + sign * (.6 - (outer ? .15 : .45) * Math.cos(angle)), 0, 10.5 + .15 * Math.sin(angle));
      leaf.rotation.y = sign * (outer ? angle : -angle);
    });
  };
  setDoor(0);
  function setLight({calendar}) {
    const sun = calendar.light;
    light?.set({day: [.95, .98, 1].map(c => c * sun), lamps: [1 - .72 * sun], fill: [.28, .26, .24], fire: 0});
  }
  setLight({calendar: {light: 1}});
  return {scene, skipped, get lit() { return !!light; }, setLight,
    setDoor,
    setSky({horizon}) { scene.getObjectByName('round-glass').material.color.setRGB(...horizon, THREE.SRGBColorSpace); },
    fallBack() {
      if (!light) return;
      for (const mesh of meshes) mesh.material = flat(mesh.material.map);
      light.dispose();
      light = null;
    },
    dispose() {
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    }};
}
