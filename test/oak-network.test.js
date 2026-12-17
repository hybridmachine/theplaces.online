import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {niches, spiralPoint} from '../shared/oak-heartwood.js';
import {oakNext, oakRooms, upperRooms, oakFlights, oakFittings, upperFittings, canopyFittings, crownFittings, canopyRooms, crownRooms, oakEye} from '../shared/oak-rooms.js';
import {furnishUpper, hollowDoor, furnishCanopy} from '../public/space/oak-details.js';
import {forkFurniture} from '../public/space/oak-fittings.js';
import {trailingIvy, carvingFrame, oldLatch} from '../public/space/oak-old-walks.js';
import {tube} from '../public/space/geometry.js';

const radius = .45;
const entry = {surface: '01', position: [4, -10]};
const links = [
  ['02','05','07','08','09','10','01','02'], ['02','10','11'],
  ['02','29','30:0','30:1','30:2','31'], ['30:0','green'], ['30:0','listening'],
  ['30:1','knothole'], ['30:2','keeper'],
  ['02','13','16','04','03','02'], ['01','04'], ['13','14'], ['02','17'],
  ['21','13b','15','19','18','20','06','21'], ['21','18'], ['21','12'],
  ['landing','crossing','22','25','24','23','landing','27','crossing'], ['27','26'],
];
const pair = (a,b) => a < b ? a + ':' + b : b + ':' + a;
const key = ({surface, position}) => surface + ':' + position;

// Use the walker's actual 10 cm substeps. Check every new step and every doorway in both directions. Include the
// surface in the key: crossing a stair footprint on a different floor cannot finish the flood.
function flood(start, skipped, allowed = null) {
  const queue = [start], seen = new Set([key(start)]), edges = new Set();
  for (let i = 0; i < queue.length; i++) {
    const from = queue[i], [x,y] = from.position;
    for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const p = [(x * 10 + dx) / 10, (y * 10 + dy) / 10];
      const surface = oakNext(from, p, skipped, radius);
      if (!surface || (allowed && !allowed.has(surface))) continue;
      const next = {surface, position: p};
      const id = key(next), crossed = surface !== from.surface;
      if (crossed || !seen.has(id)) {
        const reverse = oakNext(next, from.position, skipped, radius);
        if (reverse !== from.surface) assert.fail('one-way step ' + key(from) + ' to ' + id);
      }
      if (crossed) {
        const change = Math.abs(oakEye(next, 0)[2] - oakEye(from, 0)[2]);
        if (!(change < .1)) assert.fail('height jump of ' + change + ' on ' + key(from) + ' to ' + id);
        edges.add(pair(from.surface, surface));
      }
      if (seen.has(id)) continue;
      seen.add(id);
      queue.push(next);
    }
  }
  return {queue, edges};
}

function checkLinks(edges, paths) {
  for (const sequence of paths) for (let i = 1; i < sequence.length; i++) {
    const link = pair(sequence[i-1], sequence[i]);
    assert.ok(edges.has(link), 'no clear passage through ' + link);
  }
}

for (const bare of [false, true]) test('90 cm round trip to every room and flight, ' + (bare ? 'bare' : 'furnished'), () => {
  const skipped = bare ? [...Object.keys(oakFittings), ...Object.keys(upperFittings), ...Object.keys(canopyFittings), ...Object.keys(crownFittings)] : [];
  const {queue, edges} = flood(entry, skipped);
  for (const room of [...oakRooms, ...upperRooms, ...canopyRooms, ...crownRooms]) {
    const [w,e,s,n] = room.bounds;
    assert.ok(queue.some(({surface, position: [x,y]}) => surface === room.id && x > w && x < e && y > s && y < n),
      'unreachable ' + room.id + ' at ' + room.bounds);
  }
  checkLinks(edges, links);
  const stops = [...niches.map(({id, step}) => [id, spiralPoint(step, 3)]), ['31', [0,-3.2]], ['31', [0,-4.2]]];
  for (const [id, [x,y]] of stops) {
    assert.ok(queue.some(({surface, position: [a,b]}) => surface === id && Math.hypot(x-a, y-b) < .08),
      'unreachable stop ' + id + ' at ' + [x,y]);
  }
  const visited = new Set(queue.map(p => p.surface.split(':')[0]));
  for (let i = 1; i <= 31; i++) assert.ok(visited.has(String(i).padStart(2, '0')), 'room ' + i);
  assert.ok(visited.has('13b'));
  assert.deepEqual(oakFlights.map(f => f.id), [...'ABCDEFGH']);
  for (const f of oakFlights) {
    checkLinks(edges, [[f.from, f.id, f.to]]);
    const steps = queue.filter(s => s.surface === f.id);
    const bins = new Set(steps.map(s => Math.round((oakEye(s, 0)[2] - f.base) / f.rise)));
    for (let i = 1; i < f.rises; i++) assert.ok(bins.has(i), 'skipped tread ' + f.id + i);
  }
  // Prove 21 can reach each stair head and the old hollows without going downstairs first.
  const upper = new Set(upperRooms.map(r => r.id));
  const top = flood(queue.find(s => s.surface === '21'), skipped, upper);
  checkLinks(top.edges, links.filter(path => upper.has(path[0])));
  const canopy = new Set(canopyRooms.map(r => r.id));
  const loop = flood(queue.find(s => s.surface === 'landing'), skipped, canopy);
  checkLinks(loop.edges, links.filter(path => canopy.has(path[0])));
});

test('the room fittings respect their solid footprints and the old door stays shallow', () => {
  const vertices = [];
  const kit = {
    THREE,
    lit(g) {
      const p=g.attributes.position;
      for(let i=0;i<p.count;i++) vertices.push([p.getX(i),-p.getZ(i),p.getY(i)]);
      g.dispose();
    },
    box(x,y,z,w,d,h) { vertices.push([x-w/2,y-d/2,z-h/2], [x+w/2,y+d/2,z+h/2]); },
    // Use the actual ring vertices for sloping roots, drawer pulls and tripod feet.
    rod(points,colour,name,sides=8) { kit.lit(tube(THREE,points,{sides})); },
  };
  const lower=Object.fromEntries(Object.keys(forkFurniture).map(id=>[id,oakFittings[id]]));
  for (const [pieces, build, base] of [[lower, (kit,id,rect,z)=>forkFurniture[id](kit,rect,z), 4.08],
    [upperFittings, furnishUpper, 7.32], [canopyFittings, furnishCanopy, 10.56],
    [crownFittings, furnishCanopy, 13.8]]) for (const [id, footprint] of Object.entries(pieces)) {
    vertices.length = 0;
    const [x,y,w,d] = footprint;
    build(kit,id,footprint,base);
    assert.ok(vertices.length, id);
    if (id==='roots') {
      const ceiling=upperRooms.find(r=>r.id==='19'&&!r.connector).top;
      assert.equal(Math.fround(Math.max(...vertices.map(p=>p[2]))),Math.fround(ceiling));
    }
    for (const [u,v,h] of vertices) {
      // The lathed chair feet and the floor meet at the same Float32 height.
      assert.ok(Math.abs(u-x) <= w/2 + 1e-6 && Math.abs(v-y) <= d/2 + 1e-6
        && Math.fround(h) >= Math.fround(base), id + ' at ' + [u,v,h]);
    }
  }
  // Exercise the same hardware on a west wall, with depth along +x.
  vertices.length = 0;
  oldLatch(kit, (u,h,d) => [2+d,u,h], (w,d,h) => [d,w,h], 4, 7);
  assert.ok(vertices.length);
  for (const [x,y,z] of vertices) {
    assert.ok(x > 2 && x < 2.13 && Math.abs(y-4) < .62 && z > 7 && z < 9.28);
  }
  for (const id of ['18','20']) {
    vertices.length = 0;
    const room = upperRooms.find(r => r.id === id && !r.connector);
    const [w,e,,n]=room.bounds;
    if(id==='20') {
      hollowDoor(kit,room);
      carvingFrame(kit,(w+e)/2,n,room.base);
    } else {
      oldLatch(kit, (u,h,d) => [u,n-d,h], (w,d,h) => [w,d,h], (w+e)/2, room.base);
      trailingIvy(kit,(w+e)/2,n,room.base);
    }
    assert.ok(vertices.length);
    // The camera can walk within 0.23 m of the wall and needs 0.10 m of near-plane clearance.
    for (const [,y] of vertices) assert.ok(Math.abs(y-room.bounds[3]) < .13, id + ' at ' + y);
  }
});
