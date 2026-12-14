import {OAK_PANES} from '../../shared/window-views.js';
import {entrance, flightA, FORK, oakFittings, oakRooms} from '../../shared/oak-rooms.js';
import {mergeGeometries, sheet, tube, toThree} from './geometry.js';
import {createInteriorLight} from './interior/light.js';

const timber = [.74, .54, .39], pale = [1.18, 1.02, .82], dark = [.23, .17, .14];
const brass = [2.1, 1.31, .46], glass = [4, 2.7, 1.35];
const lamps = [[-3, -8.76, 6.49], [-3, -5.2, 6.95], [0, -2.61, 6.59], [3.35, -2.25, 6.85], [-5, .92, 6.48], [5.35, 3.35, 8.8], [0, 4.9, 6.54]];
const scale = (rgb, n) => rgb.map(c => c * n);

const contains = ({bounds: [w,e,s,n]}, [x,y]) => w <= x && x <= e && s <= y && y <= n;

// Connect the actual rectangular cuts, including short throats sharing a room ID.
// Sight is conservative: ignore furniture, widen every opening, and carry the
// overlap of its horizontal angles through successive doors, in either direction.
function sightLines(rooms) {
  const links = new Map(rooms.map(r => [r, []]));
  for (const room of rooms) {
    const [w,e,s,n] = room.bounds;
    for (const [edge, fixed, horizontal, sign] of [['west',w,false,-1], ['east',e,false,1], ['south',s,true,-1], ['north',n,true,1]]) {
      for (const [u,width,kind] of room[edge] ?? []) {
        if (kind) continue;
        const at = (offset, depth) => horizontal ? [u + offset, fixed + depth] : [fixed + depth, u + offset];
        const next = rooms.find(r => contains(r, at(0, sign * .01)));
        if (next) links.get(room).push({next, a: at(-width/2 - .1, 0), b: at(width/2 + .1, 0), fixed, horizontal});
      }
    }
  }
  return ([x,y]) => {
    const visible = new Set(), path = new Set();
    const angle = p => Math.atan2(p[1] - y, p[0] - x);
    const wrap = d => Math.atan2(Math.sin(d), Math.cos(d));
    function through(room, aperture) {
      path.add(room);
      visible.add(room.id);
      for (const {next, a,b, fixed, horizontal} of links.get(room)) {
        if (path.has(next)) continue;
        if (Math.abs(fixed - (horizontal ? y : x)) < .1) { through(next, aperture); continue; }
        const start = angle(a), turn = wrap(angle(b) - start);
        const mid = start + turn / 2, half = Math.abs(turn) / 2;
        if (!aperture) { through(next, {mid, half}); continue; }
        const delta = wrap(mid - aperture.mid);
        const lo = Math.max(-aperture.half, delta - half), hi = Math.min(aperture.half, delta + half);
        if (hi >= lo) through(next, {mid: aperture.mid + (lo + hi) / 2, half: (hi - lo) / 2});
      }
      path.delete(room);
    }
    for (const room of rooms) if (contains(room, [x,y])) through(room);
    return visible;
  };
}
const seenFrom = sightLines(oakRooms);

export function pickOak(hit) {
  if (!hit) return null;
  if (hit.object.name.startsWith('oak-door')) return {point: [-3, -10.2], heading: Math.PI};
  if (hit.object.name !== 'oak-floor' || hit.face.normal.y < .5) return null;
  return {point: [hit.point.x, -hit.point.z], height: hit.point.y};
}

// The hall has its own daylight and lantern field but uses the cabin's vertex
// shader and shares the yard's textures. Nothing here owns the textures.
export function buildOakRooms(THREE, {art, interiorArt, bare = false} = {}) {
  const scene = new THREE.Scene(), batches = new Map(), skipped = bare ? Object.keys(oakFittings) : [];
  let lights = lamps, pane = null, dim = false;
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
      const day = pane ? toward(...pane.centre) : y < -5.5 ? toward(-2, -10, 5.3) : toward(3.6, -5.5, 5.94);
      let warmth = 0;
      for (const lamp of lights) warmth += toward(...lamp);
      const tint = colour ?? [1, 1, 1];
      const shade = .84 + .15 * normal.getY(i) + .08 * normal.getX(i);
      for (let j = 0; j < 3; j++) colors.array[i * 3 + j] *= shade * tint[j];
      weights[4 * i] = (dim ? .16 : .48) + day;
      weights[4 * i + 1] = (dim ? .12 : .27) + warmth;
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
        const count = high === top ? Math.ceil((b - a) / 1.8) : 1;
        for (let i = 1; i < count; i++) beam(a + i * (b - a) / count, (base + top) / 2, .13, top - base);
      }
    };
    let cursor = start;
    for (const [u, width, kind] of room[edge] ?? []) {
      const a = u - width / 2, b = u + width / 2;
      const window = OAK_PANES[kind];
      const low = window ? window.centre[2] - window.half[1] : kind === 'door' ? 3.6 : Math.max(base, FORK);
      const high = window ? window.centre[2] + window.half[1] : low + (kind === 'door' ? 2.2 : 2.28);
      wall(cursor, a);
      wall(a, b, base, low);
      wall(a, b, high);
      for (const q of [a - .065, b + .065]) beam(q, (low + high) / 2, .13, high - low, dark, .05, .10);
      beam(u, high + .085, width + .36, .17, dark, .075, .15);
      if (window) beam(u, low - .055, width + .38, .11, timber, .11, .22);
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
  function buildRoom(room) {
    const [w, e, s, n] = room.bounds;
    const x = (w + e) / 2, y = (s + n) / 2;
    if (room.id !== '01' && room.id !== '02') {
      pane = Object.values(OAK_PANES).find(p => p.room === room.id);
      dim = room.id === '08' || room.id === '09';
      const z = Math.min(room.top - .25, room.base + 2.55);
      lights = room.connector ? [] : [[x, y, z]];
      if (!room.connector) {
        // Each branch rests on its own paired rafters and pegged knees.
        for (const offset of [-1, 1]) {
          const t = y + offset * (n - s) * .29;
          box(x, t, room.top - .095, e - w, .16, .19, dark);
          for (const sign of [-1, 1]) {
            const a = x + sign * (e - w) / 2;
            rod([[a, t, room.top - .45, .065], [a - sign * .6, t, room.top - .12, .075]], timber);
          }
        }
        rod([[x, y, z, .016], [x, y, room.top, .016]], dark);
        lamp(x, y, z);
      }
    }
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

  for (const room of oakRooms) if (room.id === '01' || room.id === '02') buildRoom(room);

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

  function lamp(x, y, h) {
    box(x, y, h, .19, .29, .27, glass);
    for (const z of [h - .16, h + .16]) box(x, y, z, .27, .36, .05, brass);
  }
  for (const [x, y, h] of lamps) {
    const ceiling = y < -5.5 ? 6.7 : h < 7 && (Math.abs(x) >= 4 || Math.abs(y) >= 3) ? gallery : 13.08;
    rod([[x, y, h, .018], [x, y, ceiling, .018]], dark);
    lamp(x, y, h);
  }
  if (!bare) for (const id of ['table', 'chair', 'shelves']) {
    const [x, y, w, d] = oakFittings[id];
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

  // Everything here sits inside an authored solid footprint, with the same
  // centre and local floor as collision. Small details share the joinery batch.
  function furnish(id, [x, y, w, d], z) {
    const sage = [.45, .84, .63], blue = [.34,.6,.85], clay = [1.15,.43,.28], paper = [1.9,1.75,1.35];
    const block = (a,b,h,width,depth,height,tint) => box(x+a,y+b,z+h,width,depth,height,tint);
    const post = (a,b,h,r,top,tint,r2 = r) => rod([[x+a,y+b,z+h,r],[x+a,y+b,z+top,r2]],tint);
    const bench = (h, tint) => {
      block(0,0,h-.052,w,d,.104,tint);
      for (const a of [-1,1]) for (const b of [-1,1]) block(a*(w/2-.07),b*(d/2-.07),h/2,.08,.08,h,dark);
    };
    if (id === 'counter' || id === 'workbench') {
      bench(.86, pale);
      block(0,0,.37,w-.07,d-.07,.7,timber);
      if (id === 'counter') {
        for (let i = -2; i <= 2; i++) {
          block(w/2-.026,i*.5,.4,.04,.46,.62,sage);
          block(w/2,i*.5+.13,.57,.036,.055,.06,brass);
          post(0,i*.49,.86,.07,1.05+.05*(i%2),i%2 ? clay : paper,.14);
        }
      } else {
        for (const a of [-.52,0,.52]) {
          block(a,-.2,.94,.42,.26,.16,dark);
          block(a,-.2,1.03,.34,.19,.025,pale);
        }
        for (const a of [-.5,.12]) post(a,.15,.86,.09,1.27,clay);
        rod([[x-.5,y+.15,z+1.27,.1],[x+.12,y+.15,z+1.27,.1]],brass);
      }
    } else if (id === 'tea') {
      bench(.73, timber);
      block(0,0,.74,w,.38,.02,blue);
      for (const a of [-.37,.37]) {
        post(a,0,.75,.12,.78,paper);
        post(a,0,.78,.06,.88,paper,.078);
        post(a,0,.88,.078,.89,brass);
      }
      post(0,0,.75,.09,.94,sage,.14);
      post(0,0,.94,.14,1.03,sage,.06);
      post(0,0,1.03,.038,1.08,brass);
      rod([[x-.1,y,z+.88,.042],[x-.22,y,z+.98,.025]],sage);
    } else if (id === 'scope') {
      for (let i=0;i<3;i++) {
        const t=i*Math.PI*2/3;
        rod([[x+.24*Math.cos(t),y+.24*Math.sin(t),z,.021],[x,y,z+1.24,.035]],dark);
      }
      block(0,0,1.25,.14,.12,.13,brass);
      rod([[x-.24,y,z+1.3,.044],[x+.2,y,z+1.38,.09]],brass);
      rod([[x+.19,y,z+1.38,.098],[x+.255,y,z+1.39,.098]],dark);
    } else if (id === 'sketchbook') {
      bench(.77, sage);
      block(0,0,.79,.36,.57,.04,clay);
      for (const sign of [-1,1]) {
        block(0,sign*.13,.82,.32,.25,.035,paper);
        for (let i=-2;i<=2;i++) block(.028*i,sign*.13,.84,.006,.15+.02*i,.007,dark);
      }
      block(-.2,0,.782,.019,.28,.019,brass);
    } else if (id === 'ferns') {
      block(0,0,.25,w,d,.5,clay);
      block(0,0,.52,w,d,.05,dark);
      for (let i=0;i<7;i++) for (let j=-2;j<=2;j++) {
        const b=(i-3)*.36, height=.46+.1*Math.cos(i+j);
        rod([[x,y+b,z+.54,.015],[x+j*.05,y+b+.04*j,z+.54+height,.065],
          [x+j*.067,y+b+.11*j,z+.65+height-.11*Math.abs(j),.006]], j%2 ? sage : [.32,.58,.24], 'joinery', 5);
      }
    } else if (id === 'display') {
      bench(.83,dark);
      for (const a of [-.88,0,.88]) {
        // Small sailing craft, each with a triangular canvas sail.
        block(a,0,.92,.66,.24,.18,blue);
        post(a,0,1,.014,1.69,dark);
        for (const sign of [-1,1]) lit(sheet(THREE,(s,t)=>[x+a+sign*.29*(1-t)*s,y,z+1.06+t*.59],
          {outward:[0,1,0]}), sign>0?paper:clay);
      }
    } else if (id === 'bench' || id === 'armchair') {
      bench(.44,dark);
      block(0,0,.51,w-.06,d-.04,.14,id==='bench'?blue:clay);
      block(-w/2+.06,0,.8,.12,d,.76,timber);
      for (const b of [-1,1]) block(0,b*(d/2-.06),.64,w,.12,.25,pale);
      block(-w/2+.15,0,.82,.14,d*.65,.46,sage);
    } else if (id === 'books') {
      block(0,.18,1.05,w,.06,2.1,dark);
      for (const a of [-1,1]) block(a*(w/2-.04),0,1.05,.08,d,2.1,timber);
      for (let i=0;i<6;i++) {
        const h=.12+i*.38;
        block(0,0,h,w,d,.058,timber);
        if (i===5) break;
        for (let j=-9;j<=9;j++) {
          const height=.24+.05*Math.sin(i+j);
          block(.115*j,0,h+.03+height/2,.106,.35,height,[blue,clay,sage,brass][(j+i+12)%4]);
        }
      }
    } else if (id === 'lantern') {
      post(0,0,0,.14,1.1,dark,.065);
      lamp(x,y,z+1.28);
      post(0,0,1.45,.13,1.65,brass,.018);
    } else if (id === 'antique') {
      block(0,0,.91,w-.09,d-.18,1.82,dark);
      for (const h of [.1,1.82]) block(0,0,h,w,d,.16,pale);
      block(.32,0,1.41,.043,.61,.61,brass);
      block(.35,0,1.41,.014,.52,.52,paper);
      for (const a of [1.1,3.7]) rod([[x+.36,y,z+1.41,.015],[x+.36,y+.2*Math.cos(a),z+1.41+.2*Math.sin(a),.012]],dark);
      post(.336,0,.42,.02,1.08,brass);
      block(.334,0,.4,.05,.2,.2,brass);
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
  const meshes = [], built = new Set(['01', '02']);
  let visible = new Set(built);
  function flush(id) {
    for (const [name, batch] of batches) {
      const map = (name === 'bark' ? maps.bark : maps.oak) ?? null;
      const material = light ? light.material({map}) : flat(map);
      const mesh = new THREE.Mesh(mergeGeometries(THREE, batch), material);
      mesh.name = name;
      mesh.userData.room = id;
      meshes.push(mesh);
      scene.add(mesh);
      for (const g of batch) g.dispose();
    }
    batches.clear();
  }
  flush(null); // Keep the entrance and hall together.
  function update({position, surface}) {
    visible = seenFrom(position);
    visible.add(surface);
    for (const id of visible) {
      if (built.has(id)) continue;
      for (const room of oakRooms) {
        if (room.id !== id) continue;
        buildRoom(room);
        if (!room.connector && !bare) {
          for (const [key, footprint] of Object.entries(oakFittings)) {
            if (contains(room, footprint)) furnish(key, footprint, room.base);
          }
        }
      }
      flush(id);
      built.add(id);
    }
    for (const mesh of meshes) {
      const id = mesh.userData.room;
      mesh.visible = id ? visible.has(id) : visible.has('01') || visible.has('02');
    }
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
  return {scene, skipped, update, visible: id => visible.has(id), get lit() { return !!light; }, setLight,
    setDoor,
    setSky({horizon}) { scene.getObjectByName('round-glass').material.color.setRGB(...horizon, THREE.SRGBColorSpace); },
    fallBack() {
      if (!light) return;
      for (const mesh of meshes) mesh.material = flat(mesh.material.map);
      light.dispose();
      light = null;
    },
    dispose() {
      for (const batch of batches.values()) for (const g of batch) g.dispose();
      batches.clear();
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    }};
}
