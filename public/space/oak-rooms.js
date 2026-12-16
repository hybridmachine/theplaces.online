import {isHeart} from '../../shared/oak-heartwood.js';
import {buildHeartwood, forkCollar, heartLights} from './oak-heartwood.js';
import {overcast} from '../../shared/sky.js';
import {forkStair, stairGallery, forkVault, forkWindows, panelBay, forkIvy, hallLamp, setForkTable, finishFork, galleryEdge, forkFrame, forkBreeze} from './great-fork.js';
import {guards, crossing, lanternBeam, gardenRibs, bridgeBoughs, crownBoughs} from './oak-decks.js';
import {furnishUpper, furnishCanopy, gateFlowers, hollowDoor, rootDoor, nestReveal, fieldBook} from './oak-details.js';
import {OAK_PANES} from '../../shared/window-views.js';
import {outdoors, oakEye, entrance, FORK, oakFittings, oakRooms, upperRooms, upperFittings, oakFlights, flightA, galleryVoid, canopyRooms, crownRooms, canopyFittings, crownFittings, CANOPY, CROWN} from '../../shared/oak-rooms.js';
import {mergeGeometries, sheet, tube} from './geometry.js';
import {createInteriorLight} from './interior/light.js';

const timber = [.74, .54, .39], pale = [1.18, 1.02, .82], dark = [.23, .17, .14];
// Neighbouring rooms share a boundary. Keep the lining in front of flush
// panel backs, rafter ends and the 2 mm outer skin on exposed walls.
const wallInset = .004;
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
  if (hit.object.name.startsWith('oak-door')) return {point: [entrance.x, -10.2], heading: Math.PI};
  if (!['oak-floor','oak-stone-floor'].includes(hit.object.name) || hit.face.normal.y < .5) return null;
  return {point: [hit.point.x, -hit.point.z], height: hit.point.y};
}

// The hall has its own daylight and lantern field but uses the cabin's vertex
// shader and shares the yard's textures. Nothing here owns the textures.
export function buildOakRooms(THREE, {art, interiorArt, bare = false} = {}) {
  const scene = new THREE.Scene(), batches = new Map(), skipped = bare ? [...Object.keys(oakFittings), ...Object.keys(upperFittings), ...Object.keys(canopyFittings), ...Object.keys(crownFittings)] : [];
  let lights = lamps, pane = null, dim = false;
  const maps = {oak: interiorArt?.surfaces?.wood ?? art?.surfaces?.hills, bark: art?.surfaces?.bark, stone: art?.surfaces?.stone};
  let light;
  try { light = createInteriorLight(THREE, {rooms: 2}); } catch { light = null; }

  const transom = [entrance.x,-10,5.3];
  const forkSun = {value: 1}, breeze = forkBreeze(THREE);
  function lit(g, colour, name = 'joinery') {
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
          shade*=.67+.33*Math.max(up,Math.min(1,Math.abs(z-FORK)*3));
        } else {
          weights[4*i]=(dim ? .16 : .48)+(.52+.48*facing)/(1+.18*dd);
          weights[4*i+1]=(dim ? .12 : .27)+warmth;
        }
      }
      for (let j=0;j<3;j++) colors.array[i*3+j]*=shade*tint[j];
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
        if (hide && high===top && edge!=='south') {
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
      for (const q of [a - .065, b + .065]) beam(q, (low + high) / 2, .13, high - low, dark, .05, .10);
      beam(u, high + .085, width + .36, .17, dark, .075, .15);
      if (window) beam(u, low - .055, width + .38, .11, timber, .11, .22);
      if ((room.id==='01' || room.id==='02') && !room.connector && kind!=='door')
        forkFrame({rod},(a,z,d)=>p(u+a,z,d),width,low,high);
      if (kind === 'closed') {
        const name = 'joinery';
        box(...p(u, (low + high) / 2, -.045), ...size(width, .09, high - low), dark, name);
        for (let i = 0; i < 7; i++) {
          box(...p(a + (i + .5) * width / 7, (low + high) / 2, .018),
            ...size(width / 7 - .009, .036, high - low), i === 3 ? pale : timber, name);
        }
        for (const z of [low + .35, high - .35]) box(...p(u, z, .055), ...size(width, .045, .12), dark, name);
        box(...p(u + .42, low + 1, .08), ...size(.08, .08, .17), brass, name);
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
        box((l+r)/2, (b+t)/2, room.base - thickness/2 + .001, r-l, t-b, thickness-.006, timber);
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
        face([l,b,upward.ceiling], [r-l,0,0], [0,t-b,0], [0,0,-1], timber);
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
        lamp(x,y,z);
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
        rod([[lx, ly, z, .016], [lx, ly, upward?.ceiling ?? room.top, .016]], dark);
        lamp(lx, ly, z);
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
      if(room.id==='23' && !room.connector) {
        gardenRibs({rod,box},room);
        if(!bare) gateFlowers({THREE,lit,rod},room);
      }
      if(room.id==='24') bridgeBoughs({THREE,lit,rod},!!art?.cards);
      if(room.id==='28') crownBoughs({THREE,lit,rod},!!art?.cards);
      return;
    }
    side(room, 'west', false, w, s, n, 1);
    side(room, 'east', false, e, s, n, -1);
    side(room, 'south', true, s, w, e, 1);
    side(room, 'north', true, n, w, e, -1);
    if (!room.connector && (room.id === '18' || room.id === '20')) hollowDoor({box, rod, lit, THREE}, room);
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
    const [x, y, w, d] = oakFittings[id];
    if (id === 'shelves') {
      const side = .06;
      for (let i = 0; i < 6; i++) {
        const h = FORK + .13 + i * .36;
        box(x, y, h, w, d - 2*side, .055, dark);
        if (i === 5) break;
        for (let j = 0; j < 20; j++) {
          const height = .21 + .065 * Math.sin(j * i + j);
          box(x, y - d / 2 + .13 + j * .111, h + .03 + height / 2, .34, .10, height, [dark, [.5, .72, .56], [.92, .33, .21], pale][(j + i) % 4]);
        }
      }
      for (const sign of [-1, 1]) box(x, y + sign * (d - side) / 2, FORK + .98, w, side, 1.96);
    } else if (id==='table') {
      setForkTable({box,rod});
    } else {
      const h=.44;
      box(x, y, FORK + h - .05, w, d, .1, pale);
      for (const i of [-1, 1]) for (const j of [-1, 1]) {
        box(x + i * (w / 2 - .09), y + j * (d / 2 - .09), FORK + (h-.1)/2, .09, .09, h-.1, dark);
      }
      for (let i = -2; i <= 2; i++) box(x - .28, y + i * .12, FORK + .7, .07, .105, .61);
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
      for (const a of [-1,1]) for (const b of [-1,1]) block(a*(w/2-.07),b*(d/2-.07),(h-.104)/2,.08,.08,h-.104,dark);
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
      bench(.77, timber);
      fieldBook({THREE,lit,rod,box},x,y,z+.77);
    } else if (id === 'ferns') {
      block(0,0,.2475,w-.02,d-.02,.495,clay);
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
      block(.06,0,.51,w-.18,d-.04,.14,id==='bench'?blue:clay);
      block(-w/2+.06,0,.81,.12,d,.74,timber);
      for (const b of [-1,1]) block(.06,b*(d/2-.06),.64,w-.12,.12,.25,pale);
      block(-w/2+.15,0,.82,.14,d*.65,.46,sage);
    } else if (id === 'books') {
      const side = .08, span = w - 2*side;
      block(0,d/2-.035,1.05,span,.07,2.1,dark);
      for (const a of [-1,1]) block(a*(w-side)/2,0,1.05,side,d,2.1,timber);
      for (let i=0;i<6;i++) {
        const h=.12+i*.38;
        block(0,-.035,h,span,d-.07,.058,timber);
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
      block(0,-.30,1.41,.61,.043,.61,brass);
      block(0,-.33,1.41,.52,.014,.52,paper);
      for (const a of [1.1,3.7]) rod([[x,y-.345,z+1.41,.015],[x+.2*Math.cos(a),y-.345,z+1.41+.2*Math.sin(a),.012]],dark);
      post(0,-.32,.42,.02,1.08,brass);
      block(0,-.32,.4,.2,.05,.2,brass);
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
  const flat = map => new THREE.MeshBasicMaterial({map, vertexColors: true});
  const meshes = [], built = new Set(['01', '02']);
  let visible = new Set(built);
  function flush(id) {
    for (const [name, batch] of batches) {
      const mask=name==='canopy-glass', walk=name==='walk-glass';
      const plain = mask || walk || ['glaze','bronze','leaves','linen','flame','paper','cord'].includes(name);
      const map = name==='oak-sprays' ? art.cards : plain ? null : (name === 'bark' ? maps.bark : name.includes('stone') ? maps.stone : maps.oak) ?? null;
      const finish = name==='polish' ? {sheen:.42,gloss:26} : name==='glaze' ? {sheen:.36,gloss:48} :
        name==='bronze' ? {sheen:.42,metallic:.74,gloss:32} : {};
      const material = mask ? new THREE.MeshBasicMaterial({colorWrite:false}) :
        walk ? new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.18,depthWrite:false}) :
        light ? light.material({map,...finish}) : flat(map);
      if(name==='leaves' || name==='oak-sprays') material.side=THREE.DoubleSide;
      if(name==='oak-sprays') material.alphaTest=.37;
      if (light && !mask && !walk && [null,'21','08','23','24','28'].includes(id) && !name.startsWith('oak-door') && name!=='round-glass' && name!=='flame')
        finishFork(material,forkSun,breeze.wind,name,bare,art?.cards,id);
      const mesh = new THREE.Mesh(mergeGeometries(THREE, batch), material);
      // Reserve the already drawn yard colour before the rooms beyond
      // these fixed lights write any depth. Nearer joinery still draws.
      if(mask) mesh.renderOrder=-1;
      // Screen picking skips the transparent gaps in the painted sprays
      // just as it does the yard's leaves. Wood and rails remain solid.
      mesh.name = walk ? 'oak-floor' : name==='oak-sprays' ? 'leaves' : name;
      mesh.userData.room = id;
      meshes.push(mesh);
      scene.add(mesh);
      for (const g of batch) g.dispose();
    }
    batches.clear();
  }
  flush(null); // Keep the entrance and hall together.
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
      if (id === '29' || id === '30' || id === '31') {
        lights = heartLights;
        pane = null;
        dim = true;
        const kit = {THREE, lit, rod, box, face};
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
            if (room.base >= CANOPY) furnishCanopy({box, rod, lit, THREE}, key, footprint, room.base);
            else if (upper) furnishUpper({box, rod, lit, THREE}, key, footprint, room.base);
            else furnish(key, footprint, room.base);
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
  function setLight({calendar,weather,motionSeconds=0}) {
    const sun = calendar.light;
    forkSun.value = sun*sun*(weather ? 1-overcast(weather) : 1);
    if(light) breeze.update(motionSeconds);
    light?.set({day: [.95, .98, 1].map(c => c * sun), lamps: [1 - .72 * sun, 1.38], fill: [.28, .26, .24], fire: 0});
    return light ? forkSun.value : 0;
  }
  setLight({calendar: {light: 1}});
  return {scene, skipped, update, visible: id => visible.has(id),
    get outdoors() { return visible.has('16') || visible.has('21') || [...highIds].some(id => visible.has(id)); }, get lit() { return !!light; }, setLight,
    setDoor,
    setSky({horizon}) { scene.getObjectByName('round-glass').material.color.setRGB(...horizon, THREE.SRGBColorSpace); },
    fallBack() {
      if (!light) return;
      for (const mesh of meshes) {
        if(mesh.name==='canopy-glass' || mesh.material.transparent) continue;
        const {map,alphaTest}=mesh.material;
        mesh.material = flat(map);
        mesh.material.alphaTest=alphaTest;
        if(mesh.name==='leaves') mesh.material.side=THREE.DoubleSide;
      }
      light.dispose();
      light = null;
    },
    dispose() {
      cube.dispose();
      for (const batch of batches.values()) for (const g of batch) g.dispose();
      batches.clear();
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    }};
}
