import {portraits} from './oak-portraits.js';
import {isHeart} from '../../shared/oak-heartwood.js';
import {buildHeartwood, forkCollar, heartLights} from './oak-heartwood.js';
import {overcast} from '../../shared/sky.js';
import {pathLightLevel} from '../../shared/path-lights.js';
import {createParticleLayer, lanternBreath, entranceArrival} from './oak-atmosphere.js';
import {forkStair, stairGallery, forkVault, forkWindows, panelBay, forkIvy, hallLamp, setForkTable, finishFork, galleryEdge, forkFrame, forkBreeze} from './great-fork.js';
import {guards, crossing, lanternBeam, gardenRibs, bridgeBoughs, crownBoughs, gardenMobile, bridgeLanterns, crownDetails} from './oak-decks.js';
import {furnishUpper, furnishCanopy, gateFlowers, hollowDoor, rootDoor, nestReveal, fieldBook} from './oak-details.js';
import {forkFurniture, teaPanel, lakeStudies, nookPanels, hallShelves, hallChair, kitchenCeiling, rainChain} from './oak-fittings.js';
import {walkLantern, lanternFrames, oldLatch, rootMounts, trailingIvy, carvingFrame, passageCraft} from './oak-old-walks.js';
import {nightWeaving, loftCeilingStars} from './oak-lofts.js';
import {roomLamp, connectorLintel, acornFinial} from './oak-lamps.js';
import {OAK_PANES} from '../../shared/window-views.js';
import {outdoors, oakEye, entrance, FORK, oakFittings, oakRooms, upperRooms, upperFittings, oakFlights, flightA, galleryVoid, canopyRooms, crownRooms, canopyFittings, crownFittings, CANOPY, CROWN} from '../../shared/oak-rooms.js';
import {mergeGeometries, sheet, tube} from './geometry.js';
import {createInteriorLight} from './interior/light.js';

const timber = [.74, .54, .39], pale = [1.18, 1.02, .82], dark = [.23, .17, .14];
// Neighbouring rooms share a boundary. Keep the lining in front of flush
// panel backs, rafter ends and the 2 mm outer skin on exposed walls.
const wallInset = .004;
const apronLift = .004;
const brass = [2.1, 1.31, .46], glass = [4, 2.7, 1.35];
const lamps = [[entrance.x, -8.76, 6.82], [entrance.x, -5.2, 6.95], [0, -2.61, 6.59], [...oakFittings.table.slice(0,2), 7.12], [-5, .92, 6.48], [flightA.x, 3.75, 9.95], [0, 4.9, 6.54]];
const scale = (rgb, n) => rgb.map(c => c * n);

const contains = ({bounds: [w,e,s,n]}, [x,y]) => w <= x && x <= e && s <= y && y <= n;

const rooms = [...oakRooms, ...upperRooms, ...canopyRooms, ...crownRooms];
// The two tall arches beside A pass through the gallery floor.
const stairBay = {south:-2.42, north:2.98, sill:FORK+.39, east:upperRooms.find(r=>r.id==='21').bounds[1]};
const highIds = new Set([...canopyRooms, ...crownRooms].map(room => room.id));
const flights = oakFlights.map(f => {
  const below = rooms.find(room => room.id === f.from && !room.connector);
  return {...f, ceiling: Math.min(below.top, f.base + f.rises * f.rise - .22)};
});
const stairHole = ({x,y,ns,width,length}) => {
  const dx = (ns ? width + .1 : length) / 2, dy = (ns ? length : width + .1) / 2;
  return [x-dx,x+dx,y-dy,y+dy];
};

// Split a deck or ceiling at each void, never spanning a cut with a floor pick.
function panels(bounds, cuts) {
  let parts = [bounds];
  for (const [w,e,s,n] of cuts) {
    parts = parts.flatMap(([l,r,b,t]) => {
      if (l >= e || r <= w || b >= n || t <= s) return [[l,r,b,t]];
      const a = Math.max(l,w), c = Math.min(r,e);
      return [[l,a,b,t],[c,r,b,t],[a,c,b,s],[a,c,n,t]].filter(([x,X,y,Y]) => X-x>.001 && Y-y>.001);
    });
  }
  return parts;
}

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
        const next = rooms.find(r => Math.max(FORK, r.base) === Math.max(FORK, room.base) && contains(r, at(0, sign * .01)));
        if (next) links.get(room).push({next, a: at(-width/2 - .1, 0), b: at(width/2 + .1, 0), fixed, horizontal});
      }
    }
  }
  // An opening in the floor also connects the views on either side. Its
  // horizontal angle can cover a full turn from directly above or below.
  for (const f of flights) {
    const lower = rooms.find(r => r.id === f.from && !r.connector);
    const upper = rooms.find(r => r.id === f.to && !r.connector);
    links.get(lower).push({next: upper, vertical: true});
    links.get(upper).push({next: lower, vertical: true});
  }
  return ([x,y], surface) => {
    const visible = new Set(), path = new Set();
    const angle = p => Math.atan2(p[1] - y, p[0] - x);
    const wrap = d => Math.atan2(Math.sin(d), Math.cos(d));
    function through(room, aperture, crossed = false) {
      path.add(room);
      visible.add(room.id);
      for (const {next, a,b, fixed, horizontal, vertical} of links.get(room)) {
        if (path.has(next)) continue;
        if (vertical) {
          if (!crossed) through(next, aperture, true);
          continue;
        }
        if (Math.abs(fixed - (horizontal ? y : x)) < .1) { through(next, aperture, crossed); continue; }
        const start = angle(a), turn = wrap(angle(b) - start);
        const mid = start + turn / 2, half = Math.abs(turn) / 2;
        if (!aperture) { through(next, {mid, half}, crossed); continue; }
        const delta = wrap(mid - aperture.mid);
        const lo = Math.max(-aperture.half, delta - half), hi = Math.min(aperture.half, delta + half);
        if (hi >= lo) through(next, {mid: aperture.mid + (lo + hi) / 2, half: (hi - lo) / 2}, crossed);
      }
      path.delete(room);
    }
    const stair = flights.find(f => f.id === surface);
    for (const room of rooms) {
      if ((room.id === surface || room.id === stair?.from || room.id === stair?.to) && contains(room, [x,y])) through(room);
    }
    // The Crown overlooks the actual cottage. Keep H and its connected decks
    // intact at the opening while the yard supplies the distant horizon.
    if (surface === '28' || (surface === 'H' && oakEye({position: [x,y], surface})[2] >= CROWN - .14))
      return new Set(['28','27','26']);
    if (highIds.has(surface) || ['F','G','H'].includes(surface)) {
      // A look over the parapet can see all the way down to a lower door.
      for (const room of rooms) if (!room.connector && ['02','21','20'].includes(room.id)) through(room);
      for (const id of highIds) visible.add(id);
      visible.add('16');
    }
    // One half owns the stair and the other owns the slab. Keep both
    // pieces when a line of sight has already crossed another opening.
    for (const f of flights) if (visible.has(f.from) || visible.has(f.to)) {
      visible.add(f.from);
      visible.add(f.to);
    }
    if (visible.has('21')) {
      visible.add('landing');
      visible.add('crossing');
    }
    return visible;
  };
}
const seenFrom = sightLines(rooms);

export function pickOak(hit) {
  if (!hit) return null;
  if (hit.object.name === 'tree-prints') {
    const index = Math.floor(hit.uv.x * 4) + 4 * Math.floor((1 - hit.uv.y) * 4);
    return {portrait: portraits[index], index};
  }
  if (hit.object.name.startsWith('oak-door')) return {point: [entrance.x, -10.2], heading: Math.PI};
  if (!['oak-floor','oak-stone-floor','oak-brass-floor'].includes(hit.object.name) || hit.face.normal.y < .5) return null;
  return {point: [hit.point.x, -hit.point.z], height: hit.point.y};
}

// The hall has its own daylight and lantern field but uses the cabin's vertex
// shader and shares the yard's textures. Nothing here owns the textures.
export function buildOakRooms(THREE, {art, interiorArt, treeArt, bare = false} = {}) {
  const scene = new THREE.Scene(), batches = new Map(), skipped = bare ? [...Object.keys(oakFittings), ...Object.keys(upperFittings), ...Object.keys(canopyFittings), ...Object.keys(crownFittings)] : [];
  let lights = lamps, pane = null, dim = false, currentRoom = null;
  const pendingPrints = new Map(), printRooms = new Map();
  const animated = [], particles = [];
  const maps = {oak: interiorArt?.surfaces?.wood ?? art?.surfaces?.hills, bark: art?.surfaces?.bark, stone: art?.surfaces?.stone};
  let light;
  try { light = createInteriorLight(THREE, {rooms: 2}); } catch { light = null; }

  const transom = [entrance.x,-10,5.3];
  const forkSun = {value: 1}, breeze = forkBreeze(THREE);
  function weigh(g, colour) {
    const {position: p, normal, color: colours} = g.attributes;
    const heart = lights === heartLights, hall = lights === lamps;
    const weights = new Float32Array(p.count * 4), spill = new Float32Array(p.count * 2);
    const colors = colours ?? new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3);
    const tint = colour ?? [1,1,1];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = -p.getZ(i), z = p.getY(i);
      const nx=normal.getX(i), ny=-normal.getZ(i), nz=normal.getY(i);
      // Most lamps are on another turn. Reject these by squared distance
      // before normalising a direction or evaluating the falloff.
      let warmth = 0;
      for (let j=0; j<lights.length; j++) {
        const lamp=lights[j], u=lamp[0]-x, v=lamp[1]-y, w=lamp[2]-z;
        const dd=u*u+v*v+w*w;
        if (heart && dd>=4.3*4.3) continue;
        const d=Math.sqrt(dd), facing=Math.max(0,(u*nx+v*ny+w*nz)/(d||1));
        if (heart) warmth+=(lamp[3]??1)*(.4+.6*facing)*(1-d/4.3)**2*(1.18+3/(1+9*dd))/(1+.45*dd);
        else if (hall) warmth+=(.3+.7*facing)/(1+.62*dd);
        else warmth+=(.52+.48*facing)/(1+.18*dd);
      }
      let shade=.84+.15*nz+.08*nx;
      if (heart) {
        weights[4*i]=Math.max(0,Math.min(.18,(z+.6)*.045));
        weights[4*i+1]=.012+warmth;
        weights[4*i+2]=Math.min(1,warmth*.24);
        weights[4*i+3]=1;
        shade*=.57+.43*Math.min(1,warmth*1.8);
      } else {
        const source=pane?.centre ?? (y < -5.5 ? transom : OAK_PANES.lake.centre);
        const u=source[0]-x, v=source[1]-y, w=source[2]-z, dd=u*u+v*v+w*w;
        const facing=Math.max(0,(u*nx+v*ny+w*nz)/(Math.sqrt(dd)||1));
        if (hall) {
          const up=Math.max(0,nz);
          const roof=Math.max(0,1-Math.sqrt(x*x/25+y*y/16))*(.36+.64*up);
          const sideLight=Math.max(0,(x-1)*.085,(y+1)*.072);
          const sky=y < -5.5 ? .17 : .42+roof+sideLight+Math.max(0,z-7)*.09;
          weights[4*i]=sky+1.28*(.3+.7*facing)/(1+.62*dd);
          weights[4*i+1]=.045+warmth*1.6;
          weights[4*i+2]=Math.min(1,warmth*.22);
          shade*=.67+.33*Math.max(up,Math.min(1,Math.abs(z-FORK)*3));
        } else {
          weights[4*i]=(dim ? .16 : .48)+(.52+.48*facing)/(1+.18*dd);
          weights[4*i+1]=(dim ? .12 : .27)+warmth;
          weights[4*i+2]=Math.min(1,warmth*.22);
        }
      }
      for (let j=0;j<3;j++) colors.array[i*3+j]*=shade*tint[j];
      spill[2 * i + 1] = -1;
    }
    g.setAttribute('color', colors);
    g.setAttribute('light', new THREE.BufferAttribute(weights, 4));
    g.setAttribute('spill', new THREE.BufferAttribute(spill, 2));
  }
  function lit(g, colour, name = 'joinery') {
    weigh(g, colour);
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
  // Flush joinery needs no caps against the wall, floor or ceiling. Reuse
  // each cut of the cube until flush copies it into a room's merged buffers.
  const cube = new THREE.BoxGeometry();
  const cuts = new Map();
  function trimIndex(back, bottom, top) {
    const key = [back,bottom,top].join();
    if (!cuts.has(key)) {
      const normal = cube.attributes.normal;
      const indices = cube.index.array.filter(i =>
        !(bottom && normal.getY(i)<0 || top && normal.getY(i)>0 ||
          back && (normal.getX(i)===back[0] && -normal.getZ(i)===back[1])));
      cuts.set(key,new THREE.BufferAttribute(indices,1));
    }
    return cuts.get(key);
  }
  function box(x, y, z, w, d, h, colour = timber, name, index = cube.index) {
    const g = new THREE.BufferGeometry(), {position: corners, normal} = cube.attributes;
    const p = new Float32Array(corners.count * 3), uv = new Float32Array(corners.count * 2);
    for (let i = 0; i < corners.count; i++) {
      const a = Math.fround(corners.getX(i) * w), b = Math.fround(corners.getY(i) * h), c = Math.fround(corners.getZ(i) * d);
      p[i*3] = x+a;
      p[i*3+1] = z+b;
      p[i*3+2] = c-y;
      uv[i*2] = normal.getX(i) ? c : a;
      uv[i*2+1] = normal.getY(i) ? c : b;
    }
    g.setIndex(index);
    g.setAttribute('normal',normal);
    g.setAttribute('position',new THREE.BufferAttribute(p,3));
    g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    lit(g, colour, name);
  }
  function rod(points, colour = timber, name, sides = 8) {
    const g=tube(THREE, points, {sides});
    if(name==='polish') {
      const {uv}=g.attributes;
      for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getY(i)*.6,uv.getX(i));
    }
    lit(g, colour, name);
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
    const beam = (u, z, width, h, tint = timber, inset = .05, depth = .10) => {
      const back = inset === depth/2 ? size(0,-sign,0) : null;
      const index = trimIndex(back, Math.abs(z-h/2-base)<1e-6, Math.abs(z+h/2-top)<1e-6);
      box(...p(u, z, inset), ...size(width, depth, h), tint, undefined, index);
    };
    if (!bare) {
      for (const [i, plate] of portraits.entries()) {
        if (plate.room !== room.id || plate.edge !== edge || plate.wall !== fixed ||
            plate.along - .46 < start || plate.along + .46 > end) continue;
        printRooms.set(room, plate);
        const hang = () => hangPrint(i, plate.along);
        if (treeArt) hang();
        else {
          // A visitor can reach this bay before the image arrives. Keep
          // its lighting context so we can fit both frame and paper later.
          const context = {lights, pane, dim};
          if (!pendingPrints.has(room.id)) pendingPrints.set(room.id, []);
          pendingPrints.get(room.id).push(() => {
            ({lights, pane, dim} = context);
            hang();
          });
        }
      }
    }
    function hangPrint(i, u) {
      const z = base + 1.54, right = horizontal ? -sign : sign;
      // Recess the paper behind the lip. The frame touches the wall
      // and the flat ends of its rails meet the stiles without overlap.
      for (const d of [-1, 1]) {
        beam(u + d * .435, z, .05, 1.34, dark, .039, .07);
        beam(u, z + d * .645, .82, .05, dark, .039, .07);
        beam(u + d * .414, z, .012, 1.252, brass, .074, .012);
        beam(u, z + d * .62, .816, .012, brass, .074, .012);
      }
      // Leave eight pixels of paper around each UV rectangle for filtering.
      const print = sheet(THREE, (s,t) => p(u + right * (s-.5) * .82, z + (t-.5) * 1.24, .05), {
        outward: size(0,sign,0),
        uvAt: point => {
          const s = .5 + right * (point[horizontal ? 0 : 1] - u) / .82;
          const t = .5 + (point[2] - z) / 1.24;
          return [(i%4 * 512 + 8 + s*496)/2048, ((3-Math.floor(i/4))*768 + 8 + t*752)/3072];
        },
      });
      lit(print, [1.12,1.14,1.18], 'tree-prints');
    }
    // Skirting runs through window bays. Only a floor-level opening breaks
    // the run. Stop inside its jambs and butt against the corner returns.
    let skirtStart = start + (horizontal ? .04 : 0);
    function skirt(to) {
      if (to > skirtStart) beam((skirtStart+to)/2,base+.13,to-skirtStart,.26,dark,.02,.04);
    }
    function interruptSkirt(a,b) {
      skirt(a-wallInset);
      skirtStart = b+wallInset;
    }
    const wall = (a, b, low = base, high = top) => {
      if (b - a < .001 || high - low < .001) return;
      const hide=room.id==='08'&&!room.connector;
      face(p(a, low, wallInset), size(b - a, 0, 0), [0, 0, high - low], size(0, sign, 0), hide ? [.46,.245,.14] : pale);
      // The weather loft and sleeping loft can be seen from either side.
      if (base >= CANOPY || room.id === '16') {
        face(p(a, low, -.002), size(b - a, 0, 0), [0, 0, high - low], size(0, -sign, 0), timber);
      }
      if (low === base) {
        // Bury trim ends inside the jambs so the cut faces don't compete
        // with the doorway reveal. Keep the wall itself full width.
        if (high === top) {
          if (a > start) a += wallInset;
          if (b < end) b -= wallInset;
          if (b <= a) return;
        }
        // Stop the panels at the perpendicular corner posts. Keep the
        // original bay layout for the pressed sprigs.
        const panel = (l,r,herbarium) => panelBay({beam,rod},p,
          horizontal && l===start ? l+.094 : l, horizontal && r===end ? r-.094 : r,base,top,herbarium);
        let count = high === top ? Math.ceil((b - a) / 1.8) : 1;
        // Let the 1.9 m piers on the water porch flank the door in one piece.
        if (room.id === '11' && !room.connector && edge === 'north' && high === top) count = 1;
        // Continue the Great Fork's dado through the enclosed passages.
        // The fern walk and root walk also have a clear gallery wall.
        const passage = room.connector || (room.id === '09' && edge === 'west') ||
          (room.id === '19' && edge === 'south');
        if (high === top && ((hide && edge !== 'south') || (passage && b-a > .6))) {
          for(let i=0;i<count;i++) panel(a+i*(b-a)/count,a+(i+1)*(b-a)/count,false);
        }
        if ((room.id==='01'||room.id==='02') && high===top && !room.connector) {
          // The broad arch and stair windows leave only narrow piers.
          // Use the bays north of the side doors and east of the south passage.
          const herbarium=!bare && (room.id==='01'
            ? !horizontal && b===end
            : edge==='south' && b===end);
          for (let i=0;i<count;i++) panel(a+i*(b-a)/count,a+(i+1)*(b-a)/count,herbarium);
        }
        // Centre the Ancient Hollow carving between two posts.
        if (room.id === '20' && edge === 'north' && !room.connector && count % 2 === 0) count++;
        for (let i = 1; i < count; i++) beam(a + i * (b - a) / count, (base + top) / 2, .13, top - base);
      }
    };
    let cursor = start;
    const daylight = (a,b,count,low=base+.39,high=top-.21,lake=false) => {
      if (low <= base) interruptSkirt(a,b); // The stair window spans two storeys.
      wall(cursor,a);
      wall(a,b,base,low);
      wall(a,b,high);
      forkWindows({THREE,lit,beam,rod},p,size(0,sign,0),a,b,low,high,count,lake);
      cursor=b;
    };
    if (room.id==='21') {
      if (edge==='south') daylight(-6.72,2.16,3);
      if (edge==='north') daylight(-6.72,1.65,3);
      if (edge==='east') {
        daylight(-5.21,-2.56,1);
        // The lower storey supplies the sill below both arches.
        daylight(stairBay.south,stairBay.north,2,stairBay.sill);
      }
    }
    for (const [u, width, kind] of room[edge] ?? []) {
      const a = u - width / 2, b = u + width / 2;
      const window = OAK_PANES[kind];
      const low = window ? window.centre[2] - window.half[1] : kind === 'door' ? 3.6 : Math.max(base, FORK);
      const approach = width===entrance.width && (room.id==='01' || room.id==='02');
      const high = approach ? 6.95 : window ? window.centre[2] + window.half[1] : low + (kind === 'door' ? 2.2 : 2.28);
      if (kind==='lake') {
        daylight(a,b,3,low,high,true);
        continue;
      }
      if (low <= base) interruptSkirt(a,b);
      wall(cursor, a);
      wall(a, b, base, low);
      wall(a, b, high);
      if (kind==='nest') {
        nestReveal({THREE,lit,rod,box},p);
        panelBay({beam,rod},p,start+.094,end-.094,base,low,false);
        cursor=b;
        continue;
      }
      // The short east returns of Lantern Walk show their outer faces.
      // Keep the trim inside both corners so its ends don't pierce the wall.
      const narrow=room.id==='16' && room.connector && edge==='east';
      const overhang=narrow ? Math.min(.18,Math.min(a-start,end-b)-wallInset/2) : .18;
      const jamb=Math.min(.13,overhang);
      for (const q of [a-jamb/2,b+jamb/2]) beam(q, (low+high)/2, jamb, high-low, dark, .05, .10);
      beam(u, high + .085, width + 2*overhang, .17, dark, .075, .15);
      if (!bare && !kind && high >= base + 2.25 && !['01', '02', '21'].includes(room.id) && !(room.id === '16' && room.connector)) {
        connectorLintel({rod}, room.id, (along, hz, d) => p(u + along, hz, d), width, high);
      }
      // The upper lofts are approached across open decks. Frame the outer
      // face as well, leaving the full width between the bridge rails.
      if (room.base===CANOPY && !kind) {
        for(const q of [a-.071,b+.071]) {
          beam(q,(low+high)/2,.136,high-low,dark,-.048,.094);
          beam(q,(low+high)/2,.071,high-low-.076,timber,-.1,.017);
          for(const h of [.22,2.15]) beam(q,low+h,.144,.075,dark,-.064,.099);
          rod([p(q,high+.072,-.091).concat(.033),p(q,high+.072,-.121).concat(.001)],timber);
        }
        beam(u,high+.072,width+.406,.144,dark,-.05,.098);
        beam(u,high+.163,width+.476,.038,timber,-.06,.114);
      }
      if (window) beam(u, low - .055, width + .38, .11, timber, .11, .22);
      if ((room.id==='01' || room.id==='02') && !room.connector && kind!=='door')
        forkFrame({rod},(a,z,d)=>p(u+a,z,d),width,low,high);
      if (kind === 'closed') {
        const name = 'joinery';
        box(...p(u, (low + high) / 2, -.045), ...size(width, .09, high - low), dark, name);
        for (let i = 0; i < 7; i++) {
          box(...p(a + (i + .5) * width / 7, (low + high) / 2, .018),
            ...size(width / 7 - .009, .036, high - low), scale([.142,.294,.246],1+.099*Math.sin(i*2)), name);
        }
        for (const z of [low + .35, high - .35]) box(...p(u, z, .055), ...size(width, .045, .12), dark, name);
        oldLatch({box,rod},p,size,u,low);
      }
      cursor = b;
    }
    // A clerestory above the gallery and a guarded low opening beneath
    // the bookshelves preserve the diagonal from the bridge to Lantern Walk.
    // These are fixed windows, never portals the visitor can walk through.
    const gallery = room.id === '21' && edge === 'west';
    const library = room.id === '13b' && !room.connector && edge === 'south';
    if (gallery || library) {
      const [a,b,low,high] = gallery ? [2.45,4.65,9.22,10.45] : [-14.85,-12.85,7.51,9.18];
      wall(cursor,a);
      wall(a,b,base,low);
      wall(a,b,high);
      // These members are visible from the decks on the far side as well.
      const frame = (u,z,w,h,tint) => box(...p(u,z,.05),...size(w,.1,h),tint);
      for (const u of [a,b]) frame(u,(low+high)/2,.09,high-low,dark);
      for (const z of [low,high]) frame((a+b)/2,z,b-a-.09,.085,timber);
      if (library) {
        for (const z of [base+.67,base+1.02]) frame((a+b)/2,z,b-a-.09,.075,dark);
        for (const u of [a+.5,b-.5]) beam(u,base+.61,.05,.84,timber,.05,.08);
      }
      cursor=b;
    }
    if (room.id==='02') {
      if (edge==='east') {
        const {south:a,north:b,sill}=stairBay;
        wall(cursor,a);
        wall(a,b,base,sill);
        cursor=b;
        daylight(3.16,5.26,1);
      }

    }
    if (room.id==='21') {
      if (edge==='north') daylight(3.36,8.6,2);
      if (edge==='south') daylight(3.84,8.6,2);
    }
    wall(cursor, end);
    skirt(end - (horizontal ? .04 : 0));
  }
  // Face the same cut from both rooms. Landing nosings, handrails and treads
  // share the flight's own axis, so a sideways flight needs no special model.
  function stair(f) {
    if (f.turn) return forkStair({THREE,lit,rod,face});
    const {x, y, ns, width, length, rises, rise, base} = f;
    const half = width / 2 + .05, run = length / (rises - 1);
    const top = base + rises * rise;
    const guard=f.id==='H' ? (x,y,u,v,z)=>galleryEdge({rod, newel},x,y,u,v,z,0) : rail;
    const p = (along, side) => ns ? [x + side, y - length/2 + along] : [x - length/2 + along, y + side];
    const span = (along, across) => ns ? [across, along] : [along, across];
    for (let i = 1; i < rises; i++) {
      const h = i * rise;
      box(...p((i - .5) * run, 0), base + (h - .035)/2, ...span(run, 2 * half), h - .035, timber);
      box(...p((i - .5) * run, 0), base + h - .0175, ...span(run, 2 * half), .035,
        i === 4 ? pale : scale(timber, 1.22), 'oak-floor');
    }
    for (const side of [-half, half]) {
      rail(...p(0,side), ...span(length,0), base, top - base, f.id==='H'?timber:pale, guard===rail);
      guard(...p(0,side), ...span(length,0), top);
      if (!bare && f.id !== 'H') {
        acornFinial({THREE, lit, box, rod}, [...p(0, side), base + 1.05]);
        acornFinial({THREE, lit, box, rod}, [...p(length, side), top + 1.05]);
      }
    }
    guard(...p(0,-half), ...span(0,2*half), top);
  }

  function deck(room, upward, downward) {
    const [w,e,s,n] = room.bounds;
    if (room.id === '24' || room.id === 'crossing') {
      crossing({THREE,lit,box,face,rod},room);
      return;
    }
    const voidBelow = room.id === '21' && !room.connector;
    if (downward) {
      if (downward.id === 'F') stair(downward);
      const cuts = [stairHole(downward)];
      if (voidBelow) {
        cuts.push(galleryVoid);
        // Remove the rectangular return, then fill only the area
        // between the curved outer rail and the east window.
        const [left,right,foot,head]=cuts[0], [west,east,south,north]=galleryVoid;
        cuts.push([right,e,foot,head]);
        stairGallery({THREE,lit,rod},e);
        rail(left,foot,right-left,0,room.base);
        for (const opening of [[west,left,s,south],[left,e,s,foot]]) {
          const [x,X,y,Y]=opening;
          cuts.push(opening);
          face([x,y,room.base],[X-x,0,0],[0,Y-y,0],[0,0,1],[.7,.92,.94],'walk-glass');
        }
        for(const x of [west,-2,0,2,4,left,right,e]) {
          const end=x<left ? south : x===e ? head : foot;
          box(x,(s+end+.14)/2,room.base-.068,.097,end-s-.14,.13,dark);
        }
        for(const y of [foot-.05,head+.05]) box((left+e)/2,y,room.base-.068,e-left-.097,.09,.12,dark);
        box((e+west)/2,s+.07,room.base-.09,e-west,.14,.175,dark);
        rail(west,south,0,north-south,room.base);
        for(const y of [south,north]) rail(west,y,east-west,0,room.base);
        rail(east,south,0,foot-south,room.base);
        rail(east,head,0,north-head,room.base);
      }
      const thickness = room.base - downward.ceiling;
      for (const [l,r,b,t] of panels(room.bounds, cuts)) {
        floor(l,r,b,t,room.base);
        // Faces of the apron line the void, with a solid underside for views from below.
        // Let the neighbouring ceiling cover any overhang under this slab.
        const height=thickness-apronLift-.002;
        box((l+r)/2, (b+t)/2, downward.ceiling+apronLift+height/2, r-l, t-b, height, timber);
      }
    } else {
      if (room.id === '02') {
        // The hall shader carries the board seams continuously across the collar.
        for (const [a,b,c,d] of panels(room.bounds,[[-4,4,-4,4]]))
          face([a,c,room.base],[b-a,0,0],[0,d-c,0],[0,0,1],timber,'oak-floor');
        forkCollar({THREE,lit,rod,box});
      } else floor(w,e,s,n,room.base);
      if (room.base >= CANOPY || outdoors(room))
        box((w+e)/2,(s+n)/2,room.base-.092,e-w,n-s,.18,dark);
    }
    if (upward && room.id === '21') {
      forkVault({box,rod},room.bounds,14.18);
      // The hall opens directly into the canopy, with a partial F landing
      // and two slim walks carrying the views across the void.
      return;
    }
    if (outdoors(room)) return;
    if (!upward) {
      face([w,s,room.top], [e-w,0,0], [0,n-s,0], [0,0,-1], timber);
      if (room.base >= CANOPY || room.id === '16') box((w+e)/2,(s+n)/2,room.top+.06,e-w,n-s,.115,dark);
    }
    else {
      stair(upward);
      // Unequal plans (the study overhangs the workshop) need ceiling infill
      // wherever the landing above doesn't reach a wall below.
      const above = rooms.find(r => r.id === upward.to && !r.connector);
      for (const [l,r,b,t] of panels(room.bounds,[above.bounds])) {
        // Return the exposed edge to the lifted underside of the apron.
        // A flat sheet here leaves a strip of daylight over the model boats.
        box((l+r)/2,(b+t)/2,upward.ceiling+apronLift/2,r-l,t-b,apronLift,timber,
          'joinery',trimIndex(null,false,true));
      }
    }
  }

  function buildRoom(room) {
    const [w, e, s, n] = room.bounds;
    const x = (w + e) / 2, y = (s + n) / 2;
    if (room.id === '21') room = {...room, top: CANOPY};
    const upward = !room.connector && flights.find(f => f.from === room.id);
    const downward = !room.connector && flights.find(f => f.to === room.id);
    if (outdoors(room)) {
      dim = false;
      pane = null;
      lights = [];
      if (room.id === '16') {
        lanternBeam({box},room);
        const z = room.base + 2.55;
        lights = [[x,y,z]];
        rod([[x,y,z,.016],[x,y,room.top,.016]],dark);
        walkLantern({THREE,lit,rod,box},x,y,z,.96);
        lanternFrames({box,rod},room);
      }
    } else if (room.id === '21') {
      lights = lamps;
      pane = null;
      dim = false;
    } else if (room.id !== '01' && room.id !== '02') {
      pane = Object.values(OAK_PANES).find(p => p.room === room.id);
      dim = room.id === '08' || room.id === '09';
      const z = Math.min(room.top - .2, room.base + 2.55);
      const lx = upward?.ns ? w + .86 : x, ly = upward && !upward.ns ? s + .65 : y;
      lights = room.connector ? [] : [[lx, ly, z]];
      if (!room.connector) {
        // Each branch rests on its own paired rafters and pegged knees.
        if (!upward) for (const offset of [-1, 1]) {
          const t = y + offset * (n - s) * .29;
          box(x, t, room.top - .095, e - w, .16, .19, dark);
          for (const sign of [-1, 1]) {
            const a = x + sign * (e - w) / 2;
            rod([[a, t, room.top - .30, .055], [a - sign * .6, t, room.top - .12, .075]], timber);
          }
        }
        if (bare) {
          rod([[lx, ly, z, .016], [lx, ly, upward?.ceiling ?? room.top, .016]], dark);
          lamp(lx, ly, z);
        } else {
          roomLamp({THREE, lit, box, rod}, room.id, [lx, ly, z], upward?.ceiling ?? room.top);
        }
      }
    }
    if (room.base === entrance.floor) {
      const {start, run, count, floor: z, rise} = entrance;
      floor(w, e, s, start, z);
      for (let i = 1; i <= count; i++) {
        const y = start + (i - 1) * run, h = z + i * rise;
        if (i<count) floor(w, e, y, y + run, h, i === 2 ? pale : timber);
        face([w, y, h - rise], [e - w, 0, 0], [0, 0, rise], [0, -1, 0], dark);
      }
      // The last tread and level approach share the hall's shader seams.
      const landing=start+(count-1)*run;
      face([w,landing,FORK],[e-w,0,0],[0,n-landing,0],[0,0,1],timber,'oak-floor');
      for (const x of [w + .12, e - .12]) {
        const end=start+count*run;
        rod([[x,s,z+.93,.055],[x,start,z+.93,.055],[x,end,FORK+.93,.055],
          [x,end+.095,FORK+.9,.052],[x,end+.13,FORK+.82,.047],[x,end+.13,FORK+.77,.01]],pale);
      }
      face([w, s, room.top], [e - w, 0, 0], [0, n - s, 0], [0, 0, -1], timber);
    } else deck(room, upward, downward);
    if (outdoors(room)) {
      guards({THREE,lit,box,rod},room);
      const deckKit = {THREE, lit, box, rod, bare, animated: animatedMesh};
      if(room.id==='23' && !room.connector) {
        gardenRibs({rod,box},room);
        if(!bare) {
          gateFlowers({THREE,lit,rod},room);
          gardenMobile(deckKit, room);
        }
      }
      if(room.id==='24') {
        bridgeBoughs({THREE,lit,rod},!!art?.cards);
        if(!bare) bridgeLanterns(deckKit, room);
      }
      if(room.id==='28') {
        crownBoughs({THREE,lit,rod},!!art?.cards);
        if(!bare) crownDetails(deckKit, room);
      }
      return;
    }
    side(room, 'west', false, w, s, n, 1);
    side(room, 'east', false, e, s, n, -1);
    side(room, 'south', true, s, w, e, 1);
    side(room, 'north', true, n, w, e, -1);
    if (!room.connector && room.id==='20') hollowDoor({box,rod},room);
    if (!bare && !room.connector) {
      const detailKit = {THREE, box, lit, rod, bare, animated: animatedMesh};
      if (room.id==='03') kitchenCeiling(detailKit,room.bounds,room.top);
      if (room.id==='04') teaPanel({THREE,box,lit,rod},room.bounds,room.base);
      if (room.id==='09' || room.id==='18' || room.id==='19') passageCraft(detailKit,room);
      if (room.id==='12') rainChain(detailKit,upperFittings.rain,room.base,room.top);
      if (room.id==='14') nookPanels({box},room.bounds,room.base);
      if (room.id==='15') lakeStudies({THREE,box,lit,rod},room.bounds,room.base);
      if (room.id==='18') trailingIvy({THREE,lit,rod},x,n,room.base);
      if (room.id==='19') rootMounts({box},upperFittings.roots,room.bounds[3],room.base);
      if (room.id==='20') carvingFrame({box,rod},x,n,room.base);
      if (room.id==='22') {
        nightWeaving({THREE,lit,rod},e,y,room.base);
        loftCeilingStars(detailKit,room);
      }
    }
  }

  for (const room of oakRooms) if (room.id === '01' || room.id === '02') buildRoom(room);

  for (const x of [-6,-4.5]) {
    box(x,-4.25,7.034,.128,2.5,.14,dark);
    box(x,-4.25,6.973,.135,2.51,.022,timber);
  }
  for(const y of [-9.98,-8.48,-6.74]) box(entrance.x,y,7.01,5,.125,.17,dark);
  forkIvy({THREE,lit,rod},stairBay,OAK_PANES.lake,!!art?.cards);

  // The fork holds up the high crossing. Its waist leaves both walks clear.
  rod([[0, 0, 6.68, 2.4], [0, 0, 6.77, 2.39], [-.27, .1, 9.2, 1.85], [-.34, .1, 10.46, 1.25], [-.48, .1, 13.8, .94], [-.91, .14, 16.8, .2]], [2, 1.68, 1.22], 'bark', 40);
  rod([[.5, 0, 7.5, .77], [2, -1.36, 7.9, .75], [3.4, -1.9, 10.05, .44], [6.8, -1.95, 10.25, .21]], [2, 1.68, 1.22], 'bark', 16);

  // Adjacent rail runs share their corner post.
  const newels = new Set();
  function newel(x,y,z) {
    const key = [x,y,z].map(v=>Math.round(v*1000)).join(',');
    if (newels.has(key)) return false;
    newels.add(key);
    return true;
  }
  function rail(x, y, u, v, z, rise = 0, cap = pale, aligned = false) {
    if (lights===lamps) return galleryEdge({rod, newel},x,y,u,v,z,rise);
    const n = Math.ceil(Math.hypot(u, v) / .65);
    // The level guard supplies the final post. Only matching grids share
    // intermediate posts. The Crown's turned balusters use a different pitch.
    for (let i = 0; i <= (rise ? n-1 : n); i++) {
      const a = x + u*i/n, b = y + v*i/n, foot = z + rise*i/n;
      const height = aligned ? Math.min(1.02, z + rise - foot) : 1.02;
      if (newel(a,b,foot)) {
        // Only the first rising post sits entirely on the floor.
        const index = trimIndex(null, rise > 0 && i === 0, height < 1.02);
        box(a,b,foot+height/2,.072,.072,height,timber,undefined,index);
      }
    }
    for (const h of [.45, 1]) rod([[x, y, z + h, .05], [x + u, y + v, z + h + rise, .05]], cap);
  }

  function lamp(x, y, h) {
    box(x, y, h, .19, .29, .27, glass);
    for (const z of [h - .16, h + .16]) box(x, y, z, .27, .36, .05, brass);
  }
  for (const [x, y, h] of lamps) {
    const ceiling = x===oakFittings.table[0] ? 7.93 : x===0 && y<0 ? 6.99 : y < -5.5 ? 7.1 : h < 7 && (Math.abs(x) >= 4 || Math.abs(y) >= 3) ? 7.10 : CANOPY - .12;
    if (h > 9) box((x+stairBay.east)/2,y,ceiling,stairBay.east-x,.1,.1,dark);
    rod([[x, y, h, .018], [x, y, ceiling, .018]], dark);
    hallLamp({rod},x,y,h,x===oakFittings.table[0]);
  }
  if (!bare) for (const id of ['table', 'chair', 'shelves']) {
    if (id === 'shelves') hallShelves({THREE, lit, box, rod}, oakFittings.shelves, FORK);
    else if (id === 'table') setForkTable({box, rod});
    else hallChair({THREE, lit, box, rod}, oakFittings.chair, FORK);
  }

  // Everything here sits inside an authored solid footprint, with the same
  // centre and local floor as collision. Small details share the joinery batch.
  function furnish(id, footprint, z) {
    if (forkFurniture[id]) return forkFurniture[id]({THREE,lit,box,rod,bare,animated:animatedMesh},footprint,z);
    const [x,y,w,d]=footprint;
    if (id === 'sketchbook') {
      box(x,y,z+.718,w,d,.104,timber);
      for(const a of [-1,1]) for(const b of [-1,1])
        box(x+a*(w/2-.07),y+b*(d/2-.07),z+.333,.08,.08,.666,dark);
      fieldBook({THREE,lit,rod,box},x,y,z+.77);
    }
  }

  // A01's four folding leaves, with 5 mm clearance at head and foot.
  const leafDepth = .034, batten = .005;
  box(entrance.x, -10.87, 4.7, 1.22, .08, 2.22, [.18, .13, .1], 'oak-door-recess');
  for (const sign of [-1, 1]) box(entrance.x + .62 * sign, -10.69, 4.7, .04, .38, 2.2, dark, 'oak-door-recess');
  for (const z of [3.58, 5.82]) box(entrance.x, -10.69, z, 1.24, .38, .04, dark, 'oak-door-recess');
  for (let i = 0; i < 4; i++) {
    const name = 'oak-door-' + i, x = entrance.x - .45 + .30 * i;
    box(x, -10.5, 4.7, .292, leafDepth, 2.19, timber, name);
    for (const z of [3.94, 5.45]) box(x, -10.5+(leafDepth+batten)/2, z, .28, batten, .1, dark, name);
    if (i === 1 || i === 2) box(x, -10.45, 4.62, .045, .07, .2, brass, name);
  }
  const ring = Array.from({length: 25}, (_, i) => [entrance.x + .245 * Math.cos(i * Math.PI / 12), -10.455, 6.21 + .245 * Math.sin(i * Math.PI / 12), .03]);
  rod(ring, dark);
  for (let i = 0; i < 12; i += 6) rod([ring[i], ring[i + 12]], timber);
  lit(new THREE.CircleGeometry(.245, 24).translate(entrance.x, 6.21, 10.48), [2.1, 2.1, 2.1], 'round-glass');
  if (!bare) entranceArrival({THREE, lit, box, rod});
  const flat = map => new THREE.MeshBasicMaterial({map, vertexColors: true});
  const meshes = [], built = new Set(['01', '02']);
  let visible = new Set(built);
  function makeMaterial(name, id) {
    const mask=name==='canopy-glass', walk=name==='walk-glass';
    const plain = mask || walk || ['glaze','bronze','oak-brass-floor','leaves','linen','canvas','flame','paper','cord'].includes(name);
    const map = name==='tree-prints' ? treeArt : name==='oak-sprays' ? art.cards : plain ? null : (name === 'bark' ? maps.bark : name.includes('stone') ? maps.stone : maps.oak) ?? null;
    const finish = name==='polish' ? {sheen:.42,gloss:26} : name==='glaze' ? {sheen:.36,gloss:48} :
      (name==='bronze' || name==='oak-brass-floor') ? {sheen:.42,metallic:.74,gloss:32} : {};
    const material = mask ? new THREE.MeshBasicMaterial({colorWrite:false}) :
      walk ? new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.18,depthWrite:false}) :
      light ? light.material({map,...finish}) : flat(map);
    if(name==='leaves' || name==='oak-sprays' || name==='canvas') material.side=THREE.DoubleSide;
    if(name==='oak-sprays') material.alphaTest=.37;
    if (light && !mask && !walk && [null,'21','08','23','24','28'].includes(id) && !name.startsWith('oak-door') && name!=='round-glass' && name!=='flame')
      finishFork(material,forkSun,breeze.wind,name,bare,art?.cards,id);
    return {material, mask, walk};
  }
  function animatedMesh(g, colour, name, pivot, updateFn) {
    weigh(g, colour);
    const [px, py, pz] = pivot;
    g.translate(-px, -pz, py);
    const {material} = makeMaterial(name, currentRoom);
    const mesh = new THREE.Mesh(g, material);
    mesh.position.set(px, pz, -py);
    mesh.name = name;
    mesh.userData.room = currentRoom;
    mesh.visible = currentRoom === null || visible.has(currentRoom);
    meshes.push(mesh);
    scene.add(mesh);
    if (updateFn) animated.push({mesh, update: updateFn});
    return mesh;
  }
  function addParticles(spec) {
    const layer = createParticleLayer(THREE, spec);
    particles.push(layer);
    meshes.push(layer.mesh);
    scene.add(layer.mesh);
  }
  function flush(id) {
    for (const [name, batch] of batches) {
      const {material, mask, walk} = makeMaterial(name, id);
      const mesh = new THREE.Mesh(mergeGeometries(THREE, batch), material);
      // Reserve the already drawn yard colour before the rooms beyond
      // these fixed lights write any depth. Nearer joinery still draws.
      if(mask) mesh.renderOrder=-1;
      // Screen picking skips the transparent gaps in the painted sprays
      // just as it does the yard's leaves. Wood and rails remain solid.
      mesh.name = walk ? 'oak-floor' : name==='oak-sprays' ? 'leaves' : name;
      mesh.userData.room = id;
      mesh.visible = id === null || visible.has(id);
      meshes.push(mesh);
      scene.add(mesh);
      for (const g of batch) g.dispose();
    }
    batches.clear();
  }
  flush(null); // Keep the entrance and hall together.
  if (!bare) addParticles({
    count: 110, bounds: [-2.2, 6.2, -3.6, 3.6, 4.7, 10.6], size: .034, seed: 6202,
    room: null, kind: 'motes', colorA: [1, .84, .48], colorB: [1, .95, .78],
  });
  function setTreeArt(texture) {
    if (!texture || treeArt || bare) return;
    treeArt = texture;
    for (const [id, hangers] of pendingPrints) {
      for (const hang of hangers) hang();
      flush(id);
    }
    pendingPrints.clear();
  }
  function printDescription({surface, position}) {
    if (!treeArt) return '';
    // Connectors can share an id with the room at the end of the hall.
    for (const [room, plate] of printRooms) {
      if (room.id === surface && contains(room, position))
        return 'A print of the ' + plate.name + ' hangs on the ' + plate.edge + ' wall. Face it and press Enter to read it. ';
    }
    return '';
  }
  function update({position, surface}) {
    // The well has no ceiling between turns. A steep view through the
    // vestibule can reach the hall from well below grade.
    visible = seenFrom(position, isHeart(surface) ? '02' : surface);
    if (isHeart(surface) || visible.has('02')) {
      for (const id of ['29','green','knothole']) visible.add(id);
      // From 01 the eye is at least 3.1 m south of the shaft. Even
      // grazing the arch floor, sight drops at most 1.6 m per 3.1 m.
      // The second turn is hidden. Build it on the way into the hall.
      if(surface!=='01') visible.add('30');
      if (surface === '30:2') visible.add('31');
    }
    visible.add(surface);
    for (const id of visible) {
      if (built.has(id)) continue;
      currentRoom = id;
      if (id === '29' || id === '30' || id === '31') {
        lights = heartLights;
        pane = null;
        dim = true;
        const kit = {THREE, lit, rod, box, face, bare, animated: animatedMesh};
        if (id === '31') rootDoor(kit);
        else buildHeartwood(kit,id==='29');
      }
      for (const room of rooms) {
        if (room.id !== id) continue;
        buildRoom(room);
        if (!room.connector && !bare) {
          const upper = room.base > FORK;
          const fittings = room.base === CROWN ? crownFittings : room.base === CANOPY ? canopyFittings
            : upper ? upperFittings : oakFittings;
          for (const [key, footprint] of Object.entries(fittings)) {
            if (!contains(room, footprint)) continue;
            if (room.base >= CANOPY) furnishCanopy({box, rod, lit, THREE, bare, animated: animatedMesh}, key, footprint, room.base);
            else if (upper) furnishUpper({box, rod, lit, THREE, bare, animated: animatedMesh}, key, footprint, room.base);
            else furnish(key, footprint, room.base);
          }
        }
      }
      if (!bare && id === '23') addParticles({
        count: 42, bounds: [-16.2, -9.4, 6.4, 11.6, CANOPY + 2.35, CANOPY + 4.3], size: .042, seed: 6223,
        room: '23', kind: 'fireflies', colorA: [.88, 1, .38], colorB: [1, .8, .24],
      });
      if (!bare && id === '24') addParticles({
        count: 42, bounds: [-8.6, 6.6, 6.8, 11.2, CANOPY + 2.32, CANOPY + 3.55], size: .042, seed: 6224,
        room: '24', kind: 'fireflies', colorA: [.88, 1, .38], colorB: [1, .8, .24],
      });
      flush(id);
      currentRoom = null;
      built.add(id);
    }
    for (const mesh of meshes) {
      const id = mesh.userData.room;
      mesh.visible = id ? visible.has(id) : visible.has('01') || visible.has('02');
    }
    syncDynamic();
  }
  const leaves = Array.from({length: 4}, (_, i) => {
    const mesh = scene.getObjectByName('oak-door-' + i);
    mesh.geometry.translate(-entrance.x + .45 - .30 * i, 0, -10.5);
    return mesh;
  });
  const setDoor = open => {
    const angle = Math.max(0, Math.min(1, open)) * 1.5;
    leaves.forEach((leaf, i) => {
      const sign = i < 2 ? -1 : 1, outer = i === 0 || i === 3;
      // Hinge at the battens so the two panel faces can fold together.
      const reach = outer ? .15 * Math.cos(angle) : .45 * Math.cos(angle) + (leafDepth+2*batten) * Math.sin(angle);
      leaf.position.set(entrance.x + sign * (.6 - reach), 0, 10.5 + .15 * Math.sin(angle));
      leaf.rotation.y = sign * (outer ? angle : -angle);
    });
  };
  setDoor(0);
  let lastFrame = {calendar: {light: 1}, sky: null, weather: null, motionSeconds: 0, sun: 1, dusk: 0, rain: 0, wind: 0};
  function syncDynamic() {
    for (const item of animated) {
      const id = item.mesh.userData.room;
      const roomVisible = id ? visible.has(id) : visible.has('01') || visible.has('02');
      if (!light) {
        if (item.mesh.userData.hideInFallback) item.mesh.visible = false;
      } else if (roomVisible) {
        item.update(item.mesh, lastFrame);
      }
    }
    for (const layer of particles) {
      const baseVisible = layer.room ? visible.has(layer.room) : visible.has('01') || visible.has('02');
      layer.update({...lastFrame, wind: breeze.wind.value[0], lit: !!light, visible: baseVisible});
    }
  }
  function setLight({calendar,sky=null,weather=null,motionSeconds=0}) {
    const sun = calendar.light;
    const dusk = Number.isFinite(calendar?.elevation) && Number.isFinite(calendar?.hour)
      ? pathLightLevel(calendar) : 1 - sun;
    const rain = weather?.rain ?? 0;
    forkSun.value = sun*sun*(weather ? 1-overcast(weather) : 1);
    if(light) breeze.update(motionSeconds);
    const wv = breeze.wind.value[0];
    const windScalar = (wv.x + wv.y) * 1.4;
    const lampDial = .28 + .72 * Math.max(dusk, 1 - sun * .85);
    const fire = lanternBreath(motionSeconds, dusk);
    light?.set({day: [.95, .98, 1].map(c => c * sun), lamps: [lampDial, 1.38], fill: [.28, .26, .24], fire});
    lastFrame = {calendar, sky, weather, motionSeconds, sun: forkSun.value, dusk, rain, wind: windScalar};
    syncDynamic();
    return light ? forkSun.value : 0;
  }
  setLight({calendar: {light: 1}});
  return {scene, skipped, update, setTreeArt, printDescription, visible: id => visible.has(id),
    get outdoors() { return visible.has('16') || visible.has('21') || [...highIds].some(id => visible.has(id)); }, get lit() { return !!light; }, setLight,
    setDoor,
    setSky({horizon}) { scene.getObjectByName('round-glass').material.color.setRGB(...horizon, THREE.SRGBColorSpace); },
    fallBack() {
      if (!light) return;
      for (const mesh of meshes) {
        if(mesh.name==='canopy-glass' || mesh.material.transparent) continue;
        const {map,alphaTest,side}=mesh.material;
        mesh.material = flat(map);
        mesh.material.alphaTest=alphaTest;
        mesh.material.side=side;
      }
      light.dispose();
      light = null;
      syncDynamic();
    },
    dispose() {
      pendingPrints.clear();
      cube.dispose();
      for (const batch of batches.values()) for (const g of batch) g.dispose();
      batches.clear();
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    }};
}
