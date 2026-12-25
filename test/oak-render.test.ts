import {litShader} from './light-shader.ts';
import {hasKey, required} from '../shared/guards.ts';
import {meshOf} from './mesh.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {validOakPose, oakEye, oakRooms, oakFittings, FORK, GALLERY, CANOPY, CROWN, oakSurface, stairPoint, oakFlights, upperRooms, upperFittings, canopyRooms, canopyFittings, crownRooms, highBridgeHeight} from '../shared/oak-rooms.ts';
import {buildOakRooms, pickOak} from '../public/space/oak-rooms.ts';
import {portraits} from '../public/space/oak-portraits.ts';
import {gardenRibs} from '../public/space/oak-decks.ts';
import {toThree} from '../public/space/geometry.ts';

const hits = (inside: ReturnType<typeof buildOakRooms>, point: readonly number[], direction: readonly number[], reach = 80) => {
  inside.scene.updateMatrixWorld();
  const r = new THREE.Raycaster(new THREE.Vector3(...toThree(point)), new THREE.Vector3(...toThree(direction)).normalize(), 0, reach);
  return r.intersectObjects(inside.scene.children).filter(h => h.object.visible);
};
const at = (inside: ReturnType<typeof buildOakRooms>, position: readonly number[], surface: string) => inside.update({position: [...position], surface});
test('distant branches are deferred, built once, shaded and disposed with the hall', () => {
  const inside = buildOakRooms(THREE);
  assert.equal(inside.visible('08'), false);
  const entry = inside.scene.children.length;
  at(inside, [4, -10], '01');
  assert.ok(inside.visible('02') && !inside.visible('08'));
  assert.ok(inside.scene.children.length > entry);
  const tour = () => {
    for (const room of [...oakRooms, ...upperRooms, ...canopyRooms, ...crownRooms]) {
      const [w,e,s,n] = room.bounds;
      at(inside, [(w + e) / 2, (s + n) / 2], room.id);
      assert.ok(inside.visible(room.id));
    }
  };
  tour();
  const seen = new Set(inside.scene.children.map(meshOf));
  tour();
  assert.deepEqual(new Set(inside.scene.children), seen);
  const disposed = new Set();
  for (const mesh of seen) {
    const {position, light, spill} = mesh.geometry.attributes;
    assert.equal(position.count, light.count);
    assert.equal(position.count, spill.count);
    assert.ok(position.array.every(Number.isFinite));
    mesh.geometry.addEventListener('dispose', () => disposed.add(mesh));
  }
  inside.dispose();
  assert.deepEqual(disposed, seen);
});
test('each solid footprint stands on visible flooring and disappears in bare mode', () => {
  const inside = buildOakRooms(THREE), bare = buildOakRooms(THREE, {bare: true});
  bare.fallBack();
  for (const [id,[x, y]] of Object.entries(oakFittings)) {
    const room = required(oakRooms.find(({bounds:[w,e,s,n]}) => w < x && e > x && s < y && n > y), 'room');
    for (const view of [inside, bare]) {
      at(view, [x, y], room.id);
      const hit = hits(view, [x, y, FORK + 2.21], [0, 0, -1])[0];
      assert.ok(hit && (view === bare ? hit.object.name === 'oak-floor' : hit.object.name !== 'oak-floor'), id);
    }
  }
  assert.ok(bare.scene.children.every(mesh => meshOf(mesh).material.customProgramCacheKey().indexOf('interior-light') === -1));
  inside.dispose(); bare.dispose();
});
test('the dresser cups rest on one shelf and the tea service stays on its runner', t => {
  for (const bare of [false,true]) {
    const inside=buildOakRooms(THREE,{bare});
    t.after(()=>inside.dispose());
    const [cx,cy]=oakFittings.counter, [tx,ty]=oakFittings.tea;
    at(inside,[-8.28,-6.95],'03');
    // Look into all four cups from below the top shelf.
    for (let i=0;i<4;i++) {
      const [cup]=hits(inside,[cx-.034,cy-.096+.141*i,FORK+1.7],[0,0,-1],.4);
      if (bare) assert.equal(cup,undefined);
      else {
        assert.equal(cup.object.name,'glaze');
        assert.ok(Math.abs(cup.point.y-FORK-1.413)<1e-5);
      }
    }
    at(inside,[-11.95,-8.48],'04');
    for (const [a,b,h,name] of [[.253,.133,.741,'linen'],[0,0,1.0682,'bronze'],
      [-.385,-.044,.842,'glaze'],[.385,.044,.842,'glaze']] as const) {
      const [hit]=hits(inside,[tx+a,ty+b,FORK+1.43],[0,0,-1],1);
      if (bare) assert.equal(hit,undefined);
      else {
        assert.equal(hit.object.name,name);
        assert.ok(Math.abs(hit.point.y-FORK-h)<.001);
      }
    }
  }
});
test('each library shelf ends inside a single upright on both floors', t => {
  const inside=buildOakRooms(THREE);
  t.after(()=>inside.dispose());
  for (const [id,position,rect,base,spacing] of [
    ['13',[-13.65,1.25],oakFittings.books,FORK,.381],
    ['13b',[-13.18,1.14],upperFittings.highBooks,GALLERY,.418],
  ] as const) {
    at(inside,position,id);
    const [x,y,w,d]=rect;
    for (let i=0;i<5;i++) {
      const h=base+.111+i*spacing;
      const [point,dir]=id==='13' ? [[x+w/2+.12,y,h],[-1,0,0]] : [[x,y+d/2+.12,h],[0,-1,0]];
      const face=hits(inside,point,dir,.19);
      assert.deepEqual(face.map(hit=>hit.object.name),['joinery'],id+' shelf '+i);
      assert.ok(Math.abs(face[0].distance-.12)<1e-5);
    }
  }
});
test('the hull stays open between ribs, the three specimens face the aisle and the scope clears the sill', t => {
  const inside=buildOakRooms(THREE);
  t.after(()=>inside.dispose());
  const [bx,by]=oakFittings.workbench;
  at(inside,[10.24,.19],'05');
  // Between ribs, see through the near side to the inside of the far planks.
  const [plank]=hits(inside,[bx-.035,by-.34,FORK+1.087],[0,1,0],.56);
  assert.equal(plank.object.name,'paper');
  assert.ok(plank.distance>.4 && plank.distance<.46);
  const [x,y]=upperFittings.study;
  at(inside,[13.16,-.81],'06');
  for (const b of [-.666,0,.666]) {
    const [page]=hits(inside,[x-.43,y+b+.19,GALLERY+1.57],[1,0,0],.65);
    assert.equal(page.object.name,'paper');
    assert.ok(Math.abs(page.point.x-x-.145)<.001);
  }
  at(inside,[17.26,.81],'07');
  const [sx,sy]=oakFittings.scope;
  const axis=[1,-.357,.134];
  const lens=[sx+.31,sy+.31*axis[1],FORK+1.365+.31*axis[2]];
  assert.equal(hits(inside,lens,axis.map(v=>-v),.2)[0].object.name,'glaze');
  assert.equal(hits(inside,lens,axis,.65).length,0);
});
test('the sails show on both sides, the porch seat is upholstered and the three pools step up', t => {
  for(const bare of [false,true]) {
    const inside=buildOakRooms(THREE,{bare});
    t.after(()=>inside.dispose());
    at(inside,[1.96,-14.37],'10');
    const [x,y]=oakFittings.display;
    for(const sign of [-1,1]) {
      const [sail]=hits(inside,[x-.1,y+sign*.24,FORK+1.35],[0,-sign,0],.45);
      assert.equal(sail?.object.name,bare?undefined:'canvas');
    }
    at(inside,[4.21,-16.96],'11');
    const [bx,by]=oakFittings.bench;
    const [seat]=hits(inside,[bx+.165,by,FORK+.88],[0,0,-1],.52);
    assert.equal(seat?.object.name,bare?undefined:'linen');
    at(inside,[6.12,-14.85],'12');
    const [rx,ry]=upperFittings.rain;
    for(const i of [-1,0,1]) {
      const [pool]=hits(inside,[rx+i*.64+.067,ry+.028,GALLERY+1.48],[0,0,-1],.71);
      if (bare) assert.equal(pool,undefined);
      else {
        assert.equal(pool.object.name,'glaze');
        assert.ok(Math.abs(pool.point.y-GALLERY-1-i*.156)<.005);
      }
    }
  }
});
test('the east door trim stays behind both outer walls of Lantern Walk', t => {
  const inside=buildOakRooms(THREE);
  t.after(()=>inside.dispose());
  at(inside,[-16.7,-3.18],'16');
  for (const [wall,sign] of [[-2.5,1],[-8.5,-1]]) {
    const [hit]=hits(inside,[-15.57,wall-sign*.3,FORK+2.37],[0,sign,0],.31);
    assert.ok(Math.abs(hit.distance-.298)<.001);
  }
});
test('the older walks reveal fern backs, lamp glass, clock face and root straps only when furnished', t => {
  for (const bare of [false,true]) {
    const inside=buildOakRooms(THREE,{bare});
    t.after(()=>inside.dispose());
    at(inside,[11.5,-10.03],'09');
    const fern=inside.scene.children.find(m=>m.userData.room==='09' && m.name==='leaves');
    assert.equal(fern && meshOf(fern).material.side,bare?undefined:THREE.DoubleSide);
    const [lx,ly]=oakFittings.lantern, [cx,cy]=oakFittings.antique, [rx,ry]=upperFittings.roots;
    at(inside,[-16.7,-3.18],'16');
    const [glass]=hits(inside,[lx+.43,ly+.044,FORK+1.28],[-1,0,0],.5);
    assert.equal(glass?.object.name,bare?undefined:'flame');
    at(inside,[-1.69,6.85],'17');
    const [dial]=hits(inside,[cx+.046,cy-.68,FORK+1.543],[0,1,0],.55);
    assert.equal(dial?.object.name,bare?undefined:'paper');
    at(inside,[-6.01,7.34],'19');
    for(const [a,h] of [[-1.13,.775],[-.032,1.189],[.836,1.322]]) {
      const [strap]=hits(inside,[rx+a,ry-.5,GALLERY+h],[0,1,0],.49);
      assert.equal(strap?.object.name,bare?undefined:'bronze');
    }
    // The closed door and its hardware stay in place in both modes.
    at(inside,[1.07,9.32],'18');
    const [ring]=hits(inside,[.413,10.4,GALLERY+1.07],[0,1,0],.6);
    assert.equal(ring.object.name,'bronze');
    assert.ok(ring.distance>.47);
  }
});
test('the nest and eastern and southern outlooks have clear apertures above solid sills', () => {
  const inside = buildOakRooms(THREE);
  for (const [id,x,y,z,u,v] of [['08',18,-6.5,5.48,0,-1],['07',20,1,5.68,1,0],['11',4.5,-18.5,5.68,0,-1]] as const) {
    at(inside, [x-u, y-v], id);
    for (const across of [-.7, 0, .7]) {
      const p = [x-u + across*v, y-v - across*u];
      assert.equal(hits(inside,[...p,z],[u,v,0],1.01).length, 0, id);
      assert.ok(hits(inside,[...p,4.5],[u,v,0],1.01).length, id);
    }
  }
  inside.dispose();
});

test('the bowed hide leaves the real rim clear and keeps the study on its desk', () => {
  for (const bare of [false,true]) {
    const inside=buildOakRooms(THREE,{bare});
    at(inside,[18,-6],'08');
    for (const dx of [-.9,-.5,0,.5,.9]) {
      assert.equal(hits(inside,[18+dx,-6,5.68],[-dx,-1.5,-.45],1.5).length,0);
    }
    const lip=(x: number)=>hits(inside,[x,-6,4.88],[0,-1,0],.51)[0].distance;
    assert.ok(lip(18)+.045<lip(18.8));
    const study=inside.scene.children.find(m=>m.userData.room==='08'&&m.name==='paper');
    assert.equal(!!study,!bare);
    if(study) {
      const [x,y,w,d]=oakFittings.sketchbook;
      meshOf(study).geometry.computeBoundingBox();
      const {min,max}=required(meshOf(study).geometry.boundingBox, 'study bounds');
      assert.ok(min.x>x-w/2 && max.x<x+w/2 && -max.z>y-d/2 && -min.z<y+d/2);
      assert.equal(meshOf(study).material.map,null);
      inside.fallBack();
      assert.equal(hits(inside,[x+.04,y+.08,FORK+1.6],[0,0,-1])[0].object.name,'paper');
    }
    inside.dispose();
  }
});

test('passage walls hide the backs of Entrance Hall panels and rafters without closing the doors', t => {
  const inside = buildOakRooms(THREE);
  t.after(() => inside.dispose());
  for (const [room, x, sign] of [['10', 7.25, -1], ['04', .75, 1]] as const) {
    at(inside, [x, -7.65], room);
    assert.ok(inside.visible('01'));
    const across = (y: number, z: number) => hits(inside, [x, y, z], [sign, 0, 0], 1);
    assert.equal(across(-7.65, 5.68).length, 0);
    // Look along the wall at both jambs where the gold rail ends.
    for (const dy of [-1, 1]) {
      const [jamb, rail] = hits(inside, [x + sign * .79, -7.65, 4.445], [0, dy, 0], .62);
      assert.ok(Math.abs(jamb.distance - .6) < .001);
      assert.ok(!rail || rail.distance - jamb.distance > .001);
    }
    // Both passages face a rail and a rafter. Only the longer east passage
    // reaches the pressed sprig north of the doorway.
    const probes = [[-9.12, 6.84], [-8.48, 6.96]];
    if (room === '10') probes.push([-6.31, 5.11], [-6.31, 6.84]);
    for (const [y, z] of probes) {
      const [wall, behind] = across(y, z);
      assert.equal(wall?.object.userData.room, room);
      assert.ok(!behind || behind.distance - wall.distance > .001, `competing faces in ${room} at ${y}, ${z}`);
    }
  }
});

test('straight flight turned balusters meet the climbing rail and upper guards stand cleanly on the upper floor', t => {
  const inside = buildOakRooms(THREE);
  t.after(() => inside.dispose());
  for (const f of oakFlights.filter(flight => !flight.turn)) {
    const {x, y, ns, length, rises, rise, base, id} = f;
    const steps = rises - 1, run = length / steps, top = base + rises * rise;
    const p = (along: number, side: number) => ns ? [x + side, y - length / 2 + along] : [x - length / 2 + along, y + side];
    const dir = (sign: number) => ns ? [sign, 0, 0] : [0, sign, 0];
    at(inside, [x, y], id);
    // Probe climbing balusters near top of flight (treads 13 and 16) from centerline outward.
    for (const sign of [-1, 1]) for (const idx of [12, 15]) {
      const along = (idx + .5) * run;
      const z = base + (along / length) * (top - base) + .55;
      const hit = hits(inside, [...p(along, 0), z], dir(sign), .8)[0];
      assert.ok(hit && hit.distance > .66 && hit.distance < .75, `${id} climbing baluster ${idx} at ${hit?.distance}`);
    }
    // Probe upper stairwell guard rail and midpoint newel above the upper floor slab.
    at(inside, p(length + .5, 0), f.to);
    for (const sign of [-1, 1]) {
      const railHit = hits(inside, [...p(length * .25, 0), top + 1.0], dir(sign), .85)[0];
      assert.ok(railHit && railHit.distance > .74 && railHit.distance < .82, `${id} upper guard cap at ${railHit?.distance}`);
      const newelHit = hits(inside, [...p(length / 2, 0), top + 1.0], dir(sign), .85)[0];
      assert.ok(newelHit && newelHit.distance > .72 && newelHit.distance < .76, `${id} upper mid newel at ${newelHit?.distance}`);
      // Upper side-guard balusters seat into the handrail with no air gap at top + 0.955.
      const balHit = hits(inside, [...p(2.5 * run, 0), top + .955], dir(sign), .85)[0];
      assert.ok(balHit && balHit.object.name === 'joinery' && balHit.distance > .75 && balHit.distance < .78,
        `${id} upper side baluster seated at ${balHit?.distance}`);
    }
    // Foot-return guard balusters also seat into the handrail with no air gap at top + 0.955.
    const fwd = ns ? [0, 1, 0] : [1, 0, 0];
    const footBalHit = hits(inside, [...p(-.4, -.79 + 2 * .79 / 6), top + .955], fwd, .5)[0];
    assert.ok(footBalHit && footBalHit.object.name === 'joinery' && footBalHit.distance > .3 && footBalHit.distance < .35,
      `${id} foot-return baluster seated at ${footBalHit?.distance}`);
  }
});

test('straight flights seal inner stringers beside upper treads and expose rounded nosings on B–H', t => {
  const inside = buildOakRooms(THREE);
  t.after(() => inside.dispose());
  // Exact regression probe on B: side ray from valid upper-stair eye must hit the inner stringer, not the Library floor.
  assert.ok(validOakPose({place: 'treehouse', surface: 'B', position: [-12.4, 2.335], yaw: 0, pitch: 0}));
  at(inside, [-12.4, 2.335], 'B');
  const bOrigin = [-12.4, 2.335, 8.31774];
  const bTarget = [-11.264, 2.335, 6.67];
  const bHit = hits(inside, bOrigin, bTarget.map((v, i) => v - bOrigin[i]))[0];
  assert.ok(bHit && bHit.object.name === 'joinery' && Math.abs(bHit.point.y - 6.67) < .05,
    `B inner stringer sealed at z=${bHit?.point.y}`);

  for (const f of oakFlights.filter(flight => !flight.turn)) {
    const {x, y, ns, length, rises, rise, base, id} = f;
    const steps = rises - 1, run = length / steps;
    const p = (along: number, side: number) => ns ? [x + side, y - length / 2 + along] : [x - length / 2 + along, y + side];
    // Side-facing rays near the back of treads 14 and 17 must be blocked by the inner stringer on both sides.
    for (const idx of [13, 16]) {
      const along = (idx + .85) * run;
      const treadZ = base + (idx + 1) * rise;
      for (const sign of [-1, 1]) {
        const pos = p(along, -sign * .4);
        assert.ok(validOakPose({place: 'treehouse', surface: id, position: pos, yaw: 0, pitch: 0}));
        at(inside, pos, id);
        const eye = oakEye({surface: id, position: pos});
        const aim = [...p(along, sign * .736), treadZ + .07];
        const hit = hits(inside, eye, aim.map((v, i) => v - eye[i]))[0];
        assert.ok(hit && hit.object.name === 'joinery' && hit.point.y > treadZ && hit.distance < 2.2,
          `${id} tread ${idx + 1} inner stringer sealed (z=${hit?.point.y}, d=${hit?.distance})`);
      }
    }
    // Oblique rays aimed at the upper and lower bevels of the rounded nosing must hit
    // the exposed oak quarter-round first (never occluded by a square tread or full riser).
    const a0 = 7 * run, z = base + 8 * rise;
    at(inside, p(a0 - .25, 0), id);
    const to = [...p(a0 + .012, 0), z - .012];
    const upperFrom = [...p(a0 - .05, 0), z + .1];
    const upperHit = hits(inside, upperFrom, to.map((v, i) => v - upperFrom[i]), .5)[0];
    assert.ok(upperHit && upperHit.object.name === 'oak-floor' && pickOak(upperHit), `${id} upper nosing bevel pickable`);
    const upperAlong = (ns ? -upperHit.point.z - y : upperHit.point.x - x) + length / 2;
    assert.ok(upperAlong > a0 + .004 && upperAlong < a0 + .011, `${id} upper nosing exposed along (${upperAlong - a0})`);
    assert.ok(upperHit.point.y < z - .001 && upperHit.point.y > z - .005, `${id} upper nosing exposed z (${z - upperHit.point.y})`);

    const lowerFrom = [...p(a0 - .1, 0), z + .05];
    const lowerHit = hits(inside, lowerFrom, to.map((v, i) => v - lowerFrom[i]), .5)[0];
    assert.ok(lowerHit && lowerHit.object.name === 'oak-floor', `${id} lower nosing bevel exposed above trimmed riser`);
    const lowerAlong = (ns ? -lowerHit.point.z - y : lowerHit.point.x - x) + length / 2;
    assert.ok(lowerAlong > a0 + .0008 && lowerAlong < a0 + .005, `${id} lower nosing exposed along (${lowerAlong - a0})`);
    assert.ok(lowerHit.point.y < z - .004 && lowerHit.point.y > z - .011, `${id} lower nosing exposed z (${z - lowerHit.point.y})`);
  }
});

test('both open windows retain their exterior frames and the Library guard rails', t => {
  const inside = buildOakRooms(THREE);
  t.after(() => inside.dispose());
  for (const [id, origin, direction, heights] of [
    ['crossing',[-13.85,-2.75],[0,1,0],[7.51,GALLERY+.67,GALLERY+1.02,9.18]],
    ['landing',[-7.25,3.55],[1,0,0],[9.22,10.45]],
  ] as const) {
    at(inside,origin,id);
    for (const z of heights) {
      const frame = hits(inside,[...origin,z],direction,.26);
      assert.ok(frame.some(h => Math.abs(h.distance-.25)<1e-5), id+' at '+z);
    }
  }
});

test('skirting runs continuously under the Cottage Lookout window jambs', t => {
  const inside = buildOakRooms(THREE);
  t.after(() => inside.dispose());
  at(inside,[19,1],'07');
  for (const y of [-.202,-.198,2.198,2.202]) {
    const [trim] = hits(inside,[19,y,FORK+.13],[1,0,0],1);
    assert.ok(Math.abs(trim?.distance-.96)<1e-5, String(y));
  }
});

test('jambs stay beyond the near plane from the closest legal positions', () => {
  const inside = buildOakRooms(THREE);
  for (const [room, point, dir] of [
    ['08', [17.035, -6.27], [0,-1,0]], ['05', [13.77,.335], [1,0,0]], ['11', [3.836,-16.73], [0,1,0]]
  ] as const) {
    at(inside, point, room);
    const hit = hits(inside, [...point,FORK + 1.6],dir)[0];
    assert.ok(hit.distance > .1 && hit.distance < .2, room + ' jamb at ' + hit.distance);
  }
  inside.dispose();
});

test('all eight stair openings clear the full climb and have pickable treads and guarded returns', () => {
  const inside = buildOakRooms(THREE);
  for (const f of oakFlights) {
    const {ns,length,rise,rises,base,id} = f;
    const point = (along: number, across: number) => stairPoint(f,.5+along/length,across);
    const run = length / (rises - 1), upper = base + rise * rises;
    for (let i=0; i<rises-1; i++) {
      const along = (i+.5)*run - length/2, h = base + (i+1)*rise;
      at(inside, point(along,0), id);
      assert.ok(inside.visible(f.to) && inside.visible(f.from), 'both levels on ' + id);
      for (const across of [-.66, 0, .66]) {
        const eye = [...point(along,across),h+2.2];
        const hit = hits(inside,eye,[0,0,-1],2.21)[0];
        assert.ok(hit && Math.abs(hit.point.y-h)<.001 && pickOak(hit), 'tread ' + [id,i,across,hit?.point.y]);
        assert.equal(hits(inside,[...point(along,across),h+.01],[0,0,1],2.19).length,0, 'headroom ' + [id,i,across]);
      }
    }
    at(inside, point(length/2+.5,0), f.to);
    const face = (u: number,v: number) => ns ? [v,u,0] : [u,v,0];
    assert.ok(hits(inside,[...point(-length/2-.4,0),upper+.45],face(1,0),.5).length, id+' guard');
    // The curved inner rail faces the open hall, with no upper walkway behind it.
    for (const sign of [-1,1]) {
      const z = f.turn && sign<0 ? base+(upper-base)/2+1 : upper+.45;
      assert.ok(hits(inside,[...point(0,0),z],face(0,sign),.85).length, id+' return');
    }
    assert.ok(!hits(inside,[...point(length/2+.4,0),upper+.45],face(-1,0),.5).length, id+' open landing');
  }
  inside.dispose();
});

test('looking down from the gallery and upper landings, flush nosings leave descending taps clear on A–G', t => {
  const inside = buildOakRooms(THREE);
  t.after(()=>inside.dispose());
  for (const f of oakFlights.filter(flight => flight.id !== 'H')) {
    const views = f.turn ? [[1.2, 0]] : [[1.2, .25], [1.14, 0]];
    for (const [lead, offset] of views) {
      const p = stairPoint(f, lead);
      at(inside, p, f.to);
      const eye = [...p, f.base + f.rise * f.rises + 1.6];
      for (const i of [17, 16, 15, 14, 13]) {
        const point = [...stairPoint(f, (i - .5 - offset) / 17), f.base + f.rise * i];
        const hit = hits(inside, eye, point.map((n, j) => n - eye[j]))[0];
        const tap = pickOak(hit);
        assert.ok(tap && Math.abs(required(tap.height, 'tap.height') - point[2]) < .001, `descending ${f.id} from ${lead} to tread ${i}`);
      }
    }
  }
});

test('upper fixtures have visible solids and bare mode clears their footprints', () => {
  const inside=buildOakRooms(THREE), bare=buildOakRooms(THREE,{bare:true});
  for (const [key,[x,y]] of Object.entries(upperFittings)) {
    const room=required(upperRooms.find(({bounds:[w,e,s,n]})=>x>w && x<e && y>s && y<n), 'room');
    for (const model of [inside,bare]) {
      at(model,[x,y],room.id);
      const hit=hits(model,[x,y,room.base+2.21],[0,0,-1])[0];
      assert.equal(hit?.object.name === 'oak-floor',model === bare,key);
    }
  }
  inside.dispose(); bare.dispose();
});

test('the east rim clears the living bough and the table remains visible through the gallery', () => {
  const inside = buildOakRooms(THREE);
  at(inside,[8,-2],'21');
  for (let x=7.75;x<8.67;x+=.2) for (let y=-2.45;y<-1.25;y+=.2) {
    assert.equal(hits(inside,[x,y,7.33],[0,0,1],2.19).length,0, 'low bough at ' + [x,y]);
  }
  at(inside,[3.87,-4.9],'21');
  const runner = hits(inside,[3.87,-4.9,8.92],[0,Math.cos(.82),-Math.sin(.82)])[0];
  assert.ok(Math.abs(runner.point.y - 4.872) < .002);
  inside.dispose();
});

test('ceilings meet the walls even where the next storey overhangs', () => {
  const inside = buildOakRooms(THREE);
  for (const [id,x,y,dy] of [['10',2,-13.5,-2.5], ['13',-10,1,3.5], ['05',9.5,1,3.5], ['17',3,8,2]] as const) {
    at(inside,[x,y],id);
    const hit = hits(inside,[x,y,5.68],[0,dy,7.05-5.68])[0];
    assert.ok(hit && hit.point.y <= 7.051, id + ' ceiling seam ' + hit?.point.y);
  }
  inside.dispose();
});

test('the Lake Gallery ceiling closes the narrow joint under both ends of the Rain Room', t => {
  const inside=buildOakRooms(THREE);
  t.after(()=>inside.dispose());
  at(inside,[3.28,-12.54],'10');
  const [west,east]=required(upperRooms.find(r=>r.id==='12'&&!r.connector), 'upperRooms entry').bounds;
  for (const [edge,sign] of [[west,-1],[east,1]]) {
    const [hit]=hits(inside,[edge-sign*.3,-14.75,6.8],[sign*.3,0,.202],.38);
    assert.ok(hit && Math.abs(hit.point.x-edge)<1e-5, 'ceiling joint at '+edge);
  }
});

test('the Ancient Hollow carving sits between posts', () => {
  const inside = buildOakRooms(THREE);
  at(inside,[10.5,10],'20');
  const panel = hits(inside,[10.5,10,7.32 + 1.69],[0,1,0])[0];
  assert.ok(Math.abs(panel.distance - 1.44) < .001);
  inside.dispose();
});

test('both crossings carry the walking line, the deck, handrail and full headroom', () => {
  const inside = buildOakRooms(THREE);
  for (const [id, x, y] of [['crossing',0,-2.25],['24',-1,9]] as const) {
    at(inside,[x,y],id);
    assert.ok(inside.outdoors);
    for (let i=-15;i<=15;i++) {
      const u=x+i/2, h=id==='24'?highBridgeHeight(u):10.56;
      for (const side of [-.52,0,.52]) {
        const hit=hits(inside,[u,y+side,h+2.2],[0,0,-1],2.21)[0];
        assert.ok(hit && Math.abs(hit.point.y-h)<.002 && pickOak(hit),[id,u,side,hit?.object.name,hit?.point.y].join(', '));
        assert.equal(hits(inside,[u,y+side,h+.01],[0,0,1],2.19).length,0,'headroom '+[id,u,side]);
      }
      if (id==='24') for (const sign of [-1,1]) {
        assert.ok(hits(inside,[u,y,h+1],[0,sign,0],.87).length,'rail '+[u,sign]);
      }
    }
  }
  inside.dispose();
});
test('the loft instruments expose all three pivots and the front lens inside its collar', t => {
  for(const bare of [false,true]) {
    const inside=buildOakRooms(THREE,{bare});
    t.after(()=>inside.dispose());
    const [x,y]=canopyFittings.weather;
    at(inside,[-11.29,-3.12],'27');
    for(const i of [-1,0,1]) {
      const h=CANOPY+(i===0 ? 1.332 : 1.244);
      const [pivot]=hits(inside,[x+.6,y+i*.536,h],[-1,0,0],.54);
      const [enamel]=hits(inside,[x+.6,y+i*.536+.059,h],[-1,0,0],.54);
      assert.equal(pivot?.object.name,bare ? undefined : 'bronze');
      assert.equal(enamel?.object.name,bare ? undefined : 'paper');
      if(!bare) assert.ok(pivot.distance+.025<enamel.distance);
    }
    const [a,b]=canopyFittings.telescope;
    at(inside,[-17.16,-3],'26');
    const [lens]=hits(inside,[a-.6,b-.54*.6,CANOPY+1.365+.57*.6],[1,.54,-.57],.64);
    assert.equal(lens?.object.name,bare ? undefined : 'glaze');
  }
});

test('the bed linen, planter rims and copper feeder roof clear in bare mode', t => {
  for(const bare of [false,true]) {
    const inside=buildOakRooms(THREE,{bare});
    t.after(()=>inside.dispose());
    const top=(x: number,y: number,h: number,reach: number,name: string)=>{
      const [hit]=hits(inside,[x,y,CANOPY+h],[0,0,-1],reach);
      assert.equal(hit?.object.name,bare ? undefined : name);
      return hit?.point.y-CANOPY;
    };
    at(inside,[10.96,-1.3],'22');
    const [x,y]=canopyFittings.bed;
    const fold=top(x,y+.285,1,.6,'canvas'), centre=top(x,y,1,.6,'canvas');
    const pillow=top(x,y+.64,1,.6,'linen');
    if(!bare) assert.ok(fold>centre+.04 && pillow>centre+.065);
    at(inside,[-13.28,7.55],'23');
    const [a,b]=canopyFittings.planter;
    for(const offset of [-1.29,0,1.29]) {
      const rim=top(a+.318,b+offset,.85,.06,'glaze');
      if(!bare) assert.ok(Math.abs(rim-.821)<.002);
    }
    at(inside,[12.65,9.02],'25');
    const [u,v]=canopyFittings.perch;
    for(const side of [-1,1]) {
      // The posts must stay below both pitches even at their widest point.
      const roof=top(u+side*.034,v+side*.262,2,.4,'bronze');
      if(!bare) assert.ok(roof>1.75 && roof<1.77);
    }
  }
});

test('the high bridge sightline reaches Lantern Walk and the Crown horizon stays open', () => {
  const inside = buildOakRooms(THREE);
  at(inside,[-1,9],'24');
  assert.ok(inside.visible('16'));
  const lantern=hits(inside,[-1,9,11.76],[-16,-14.5,6.63-11.76])[0];
  assert.equal(lantern?.object.userData.room,'16','first hit on '+lantern?.object.userData.room);
  assert.ok(Math.abs(lantern.point.y-6.63)<.12);
  at(inside,[-11.7,-2],'28');
  for (const dir of [[1,0,0],[0,-1,0]]) assert.equal(hits(inside,[-11.7,-2,15.4],dir).length,0);
  inside.dispose();
});

test('High Bridge planks, rail bindings and overhead sprays clear the whole crossing', t => {
  const cards=new THREE.Texture(), inside=buildOakRooms(THREE,{art:{cards,surfaces:{}}});
  t.after(()=>inside.dispose());
  at(inside,[-1,9],'24');
  inside.scene.updateMatrixWorld();
  const parts=inside.scene.children.filter(m=>['23','24','25'].includes(m.userData.room));
  const ray=new THREE.Raycaster(undefined,new THREE.Vector3(0,-1,0),0,2.21);
  for(let i=0;i<64;i++) for(const offset of [.003,.125,.247]) {
    const x=-9+.25*i+offset, z=highBridgeHeight(x);
    for(const side of [-.57,0,.57]) {
      ray.ray.origin.set(x,z+2.2,-9-side);
      const hit=ray.intersectObjects(parts)[0];
      assert.ok(hit && pickOak(hit) && Math.abs(hit.point.y-z)<.001,'plank '+[i,offset,side]);
    }
  }
  const rope=parts.find(m=>m.name==='cord');
  assert.ok(rope);
  ray.ray.direction.set(0,1,0);
  for(const x of [-8.83,6.83]) for(const sign of [-1,1]) {
    ray.ray.origin.set(x,highBridgeHeight(x)-.6,-9-sign*.8);
    assert.ok(ray.intersectObjects(parts).length,'end bearing at '+x);
  }
  const sprays=parts.find(m=>meshOf(m).material.map===cards);
  assert.ok(sprays && sprays.name==='leaves');
  inside.fallBack();
  assert.equal(meshOf(sprays).material.map,cards);
  assert.equal(meshOf(sprays).material.side,THREE.DoubleSide);
  assert.ok(meshOf(sprays).material.alphaTest>0);
});

test('bridge limbs and garden braces clear neighbouring walks even without the atlas', t => {
  for(const cards of [null,new THREE.Texture()]) {
    const inside=buildOakRooms(THREE,{art:cards ? {cards,surfaces:{}} : undefined});
    t.after(()=>inside.dispose());
    at(inside,[-1,9],'24');
    for(const mesh of inside.scene.children) {
      if(!['23','24'].includes(mesh.userData.room)) continue;
      const p=meshOf(mesh).geometry.attributes.position;
      for(let i=0;i<p.count;i++) {
        const height=p.getY(i);
        for(const floor of [GALLERY,CANOPY,CROWN]) {
          if(height<floor+.02 || height>floor+2.2) continue;
          const xy=[p.getX(i),-p.getZ(i)];
          if(oakSurface(xy,[],.23,floor)) assert.fail(mesh.name+' at '+[...xy,height]);
        }
      }
    }
  }
});

test('garden edging closes over the east gate and the uprights clear the southern path', () => {
  const room=required(canopyRooms.find(r=>r.id==='23' && !r.connector), 'room');
  const bars: number[][][]=[];
  gardenRibs({rod:(points: number[][])=>bars.push(points),box(){}},room);
  const scallops=bars.filter(points=>points[0][2]===room.base+2.73);
  assert.equal(scallops.length,16);
  for(let i=0;i<scallops.length;i++) {
    const end=required(scallops[i].at(-1), 'end'), next=scallops[(i+1)%scallops.length][0];
    assert.ok(Math.hypot(end[0]-next[0],end[1]-next[1])<1e-6);
  }
  assert.equal(bars.filter(points=>points[0][2]===room.base+2.47).length,16);
  assert.equal(bars.filter(points=>points[0][2]===room.base).length,15);
  const [west,east,,north]=required(canopyRooms.find(r=>r.id==='23' && r.connector), 'canopyRooms entry').bounds;
  for(const bar of bars) for(const [x,y,z,r] of bar) {
    if(z-room.base<2.2 && y-r<=north) assert.ok(x+r<=west || x-r>=east,'post at '+[x,y,z]);
  }
});

test('garden ribs span the bed and leave both entrances and the open sky clear', t => {
  for(const bare of [false,true]) {
    const inside=buildOakRooms(THREE,{bare});
    t.after(()=>inside.dispose());
    at(inside,[-12,9],'23');
    inside.scene.updateMatrixWorld();
    const garden=inside.scene.children.filter(m=>m.userData.room==='23');
    const ray=new THREE.Raycaster(undefined,new THREE.Vector3(0,-1,0),0,2.21);
    const floor=(x: number,y: number)=>{
      ray.ray.origin.set(x,CANOPY+2.2,-y);
      const hit=ray.intersectObjects(garden)[0];
      assert.ok(hit && pickOak(hit),'garden at '+[x,y]);
    };
    for(const d of [-.36,0,.36]) for(let i=0;i<20;i++) floor(-12+d,4.1+i*.2);
    // Include the walker's shoulders at the two outermost legal steps.
    for(const side of [-1,1]) for(const h of [.8,1.01,1.6]) {
      const across=hits(inside,[-12,6,CANOPY+h],[side,0,0],.6);
      assert.equal(across.length,0,'south opening at '+[side,h]);
    }
    for(let i=0;i<=30;i++) for(let j=0;j<=22;j++) {
      const x=-16.75+i*.25, y=6.25+j*.25;
      if(!bare && x<=-15.3 && y>=7 && y<=11) continue;
      floor(x,y);
    }
    ray.ray.direction.set(0,1,0);
    ray.far=8;
    let sky=0;
    for(let i=0;i<100;i++) {
      ray.ray.origin.set(-15.7+i%10*.6,CANOPY+1.6,-6.75-Math.floor(i/10)*.5);
      if(!ray.intersectObjects(garden).length) sky++;
    }
    assert.ok(sky>=65 && sky<100,'open sky samples '+sky);
  }
});

test('G, F, the living fork and the lantern persist across the bridge seams', () => {
  const inside=buildOakRooms(THREE);
  for (const [surface,x] of [['23',-9.01],['24',-8.99],['24',6.99],['25',7.01]] as const) {
    at(inside,[x,9],surface);
    assert.ok(['02','16','20','21','landing'].every(id=>inside.visible(id)),surface+' missing room');
    const G=hits(inside,[6.99,9,12.16],[8.375-6.99,0,-.6])[0];
    assert.equal(G?.object.userData.room,'20');
    const F=hits(inside,[-3.125,3.2,11.56],[0,1,0],.4)[0];
    assert.equal(F?.object.userData.room,'landing');
    assert.equal(hits(inside,[-1,9,11.76],[.52,-8.9,2.04])[0]?.object.name,'bark');
  }
  inside.dispose();
});

test('the shortened ceilings along the bridge retain lamp clearance', () => {
  const inside=buildOakRooms(THREE);
  for (const [surface,x,y] of [['19',-6,8],['18',0,6.65]] as const) {
    at(inside,[x,y],surface);
    const ceiling=hits(inside,[x,y,7.32],[0,0,1])[0];
    assert.ok(ceiling.distance>=2.2,[surface,ceiling.distance].join(' '));
  }
  inside.dispose();
});

test('the Crown horizon stays stable past the last step of H', () => {
  const inside=buildOakRooms(THREE);
  for (const [surface,y] of [['H',-.5],['H',.124],['28',.126]] as const) {
    at(inside,[-10,y],surface);
    assert.ok(inside.visible('27') && inside.visible('28'));
    assert.equal(inside.visible('02'),false);
    assert.equal(hits(inside,[-10,y,15.39],[9.52,.1-y,-1.59]).length,0);
  }
  inside.dispose();
});

test('Crown arms frame the seat and clear the landing, deck and two lookout rays', t => {
  for(const bare of [true,false]) {
    const cards=bare?null:new THREE.Texture(), inside=buildOakRooms(THREE,{art:cards ? {cards,surfaces:{}} : undefined,bare});
    t.after(()=>inside.dispose());
    at(inside,[-11.7,-2],'28');
    inside.scene.updateMatrixWorld();
    const deck=inside.scene.children.filter(m=>m.userData.room==='28');
    const down=new THREE.Raycaster(undefined,new THREE.Vector3(0,-1,0),0,2.21);
    const floor=(x: number,y: number)=>{
      down.ray.origin.set(x,CROWN+2.2,-y);
      return down.intersectObjects(deck)[0];
    };
    assert.equal(floor(-14.35,-2).object.name,bare?'oak-floor':'linen');
    for(let i=0;i<16;i++) for(let j=0;j<16;j++) {
      const x=-14.75+.5*i,y=-5.75+.5*j;
      if(!oakSurface([x,y],inside.skipped,.23,CROWN)) continue;
      assert.ok(pickOak(floor(x,y)),'Crown deck at '+[x,y]);
    }
    // A visitor can stand 23 cm from the edge and look down at the yard.
    for(const [x,y,yaw,pitch] of [[-7.43,-2,1.38,-.71],[-11.6,-5.5,Math.PI,-.36]]) {
      assert.equal(hits(inside,[x,y,CROWN+1.6],[Math.sin(yaw),Math.cos(yaw),Math.tan(pitch)]).length,0);
    }
    const posts=meshOf(deck.find(m=>m.name==='joinery')).geometry.attributes.position;
    for(let i=0;i<posts.count;i++) {
      if(posts.getX(i)>-7.23) assert.ok(posts.getX(i)>-7.13,'near plane at east rail');
    }
    const H=required(oakFlights.find(f=>f.id==='H'), 'H');
    // From further back each tread partly hides the next one. Aim for
    // the visible nosing there, then the centre from the top step.
    for(const [y,offset] of [[1.31,.32],[.72,0]] as const) for(let i=17;i>=13;i--) {
      const eye=[-10,y,CROWN+1.6], point=[...stairPoint(H,(i-.5-offset)/17),H.base+H.rise*i];
      const tap=pickOak(hits(inside,eye,point.map((n,j)=>n-eye[j]))[0]);
      assert.ok(tap && Math.abs(required(tap.height, 'tap.height')-point[2])<.001,'descending H to '+i);
    }
    if(cards) {
      const sprays=deck.find(m=>meshOf(m).material.map===cards);
      assert.ok(sprays && meshOf(sprays).geometry.attributes.sway);
      const shader=litShader(meshOf(sprays).material);
      const {position,sway}=meshOf(sprays).geometry.attributes;
      for(const motionSeconds of [111,117]) {
        inside.setLight({calendar:{light:1},weather:{cloud:.2},motionSeconds});
        const wind=shader.uniforms.forkWind.value;
        assert.ok(Array.isArray(wind) && wind.every(v=>v instanceof THREE.Vector3));
        for(let i=0;i<position.count;i++) {
          const gust=wind[Math.min(2,Math.floor(3*sway.getY(i)))], scale=sway.getX(i)*sway.getZ(i);
          assert.ok(position.getX(i)+scale*gust.x < -15 || position.getY(i)+scale*gust.z > CROWN+2.2);
        }
      }
      inside.fallBack();
      assert.equal(meshOf(sprays).material.map,cards);
      assert.equal(meshOf(sprays).material.side,THREE.DoubleSide);
    }
  }
});

test('Great Fork shoulders support the south gallery clear of the walks and lake', t => {
  const inside = buildOakRooms(THREE, {bare:true});
  t.after(()=>inside.dispose());
  at(inside,[.05,-5.12],'02');
  for (const sign of [-1,1]) {
    for (const x of [2.55,3,3.45]) for (const y of [-2.85,-1.95,0]) {
      assert.equal(hits(inside,[sign*x,y,FORK+.01],[0,0,1],2.19).length,0);
    }
    const bearing=hits(inside,[sign*2.85,sign>0?-1.56:-2.22,FORK+2.2],[0,0,1],1.2)[0];
    assert.equal(bearing?.object.name,'bark');
  }
  for (const x of [2.32,3.6,5.28]) {
    assert.equal(hits(inside,[x,-4.75,5.68],[0,-1,0],.8).length,0);
  }
});

test('pressed sprigs occupy solid bays beside the entrance and stair only when furnished', t => {
  for(const bare of [true,false]) {
    const inside=buildOakRooms(THREE,{bare});
    t.after(()=>inside.dispose());
    at(inside,[4,-5.93],'01');
    for(const [eye,direction,wall] of [
      [[4,-6.275,5.11],[-1,0,0],2.5], [[4,-6.275,5.11],[1,0,0],2.5],
      [[8.375,-4,5.59],[0,-1,0],1.5],
    ] as const) {
      const lining=wall-.004;
      const relief=lining-hits(inside,eye,direction,wall+.01)[0].distance;
      assert.ok(bare ? Math.abs(relief)<.001 : relief>.07 && relief<.10);
    }
  }
});

test('painted sprays clear the hall, the upper walks and both flights under the crown', t => {
  const cards=new THREE.Texture(), inside=buildOakRooms(THREE,{art:{cards,surfaces:{}}});
  t.after(()=>inside.dispose());
  at(inside,[4,-5.16],'02');
  inside.scene.updateMatrixWorld();
  const foliage=inside.scene.children.filter(m=>meshOf(m).material.map===cards);
  assert.equal(foliage.length,1);
  const [mesh]=foliage, p=meshOf(mesh).geometry.attributes.position;
  assert.equal(mesh.name,'leaves');
  at(inside,[-1,9],'24');
  assert.equal(hits(inside,[-1,9,11.76],[-16,-14.5,6.63-11.76])[0]?.object.userData.room,'16');
  at(inside,[.6,-1.79],'crossing');
  const below=hits(inside,[.6,-1.79,CANOPY+1.6],[Math.sin(.45),Math.cos(.45),Math.tan(-.89)])[0];
  assert.equal(below?.object.name,'oak-floor');
  assert.ok(Math.abs(below.point.y-FORK)<.001);
  const bands=new Set();
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=-p.getZ(i), h=p.getY(i);
    bands.add(h<GALLERY?'fork':h<CANOPY?'gallery':'crown');
    for(const floor of [FORK,GALLERY,CANOPY,CROWN]) {
      if(h<floor-.1 || h>floor+2.2) continue;
      assert.ok(!oakSurface([x,y],[],.23,floor),'leaf in walking space at '+[x,y,h]);
    }
  }
  assert.equal(bands.size,3);
  const ray=new THREE.Raycaster(undefined,new THREE.Vector3(0,1,0),0,2.2);
  for(const f of oakFlights.filter(f=>f.id==='A'||f.id==='F')) {
    for(let i=0;i<=100;i++) for(const side of [-.47,0,.47]) {
      const [x,y]=stairPoint(f,i/100,side);
      ray.ray.origin.set(x,f.base+f.rise*Math.ceil(f.rises*i/100),-y);
      assert.equal(ray.intersectObject(mesh).length,0,'leaves over '+f.id+' at '+[i,side]);
    }
  }
  inside.fallBack();
  assert.equal(meshOf(mesh).material.map,cards);
  assert.equal(meshOf(mesh).material.side,THREE.DoubleSide);
  assert.ok(meshOf(mesh).material.alphaTest>0);
});

test('only indoor sprays use hall air and outdoor sprays share their own program', t => {
  const cards=new THREE.Texture(), inside=buildOakRooms(THREE,{art:{cards,surfaces:{}}});
  t.after(()=>inside.dispose());
  const sprays=(room: string | null)=>{
    const {material}=meshOf(inside.scene.children.find(m=>m.userData.room===room && meshOf(m).material.map===cards));
    const shader=litShader(material);
    assert.ok(shader.vertexShader.includes('forkWind') && shader.fragmentShader.includes('float glint'));
    assert.equal(shader.fragmentShader.includes('forkAir('),room===null);
    return material.customProgramCacheKey();
  };
  const hall=sprays(null);
  at(inside,[-1,9],'24');
  const bridge=sprays('24');
  assert.notEqual(bridge,hall);
  at(inside,[-11.7,-2],'28');
  assert.equal(sprays('28'),bridge);
});

test('Nest Hide reuses the same wood program and keeps paper distinct', t => {
  const inside=buildOakRooms(THREE);
  t.after(()=>inside.dispose());
  at(inside,[18,-6],'08');
  const key=(name: string)=>meshOf(inside.scene.children.find(m=>m.userData.room==='08' && m.name===name)).material.customProgramCacheKey();
  assert.equal(key('oak-floor'),key('joinery'));
  assert.notEqual(key('paper'),key('joinery'));
});

test('the crown and its projected gaps share a repeatable wind sample, even when the sun goes in', t => {
  const cards=new THREE.Texture(), inside=buildOakRooms(THREE,{art:{cards,surfaces:{}}});
  t.after(()=>inside.dispose());
  const sprays=required(inside.scene.children.find(m=>meshOf(m).material.map===cards), 'sprays');
  const compile=(node: THREE.Object3D)=>litShader(meshOf(node).material).uniforms;
  const {forkWind,forkSun}=compile(sprays);
  for(const name of ['oak-floor','bark','joinery']) {
    const receiver=compile(required(inside.scene.getObjectByName(name), 'scene object'));
    assert.equal(receiver.forkWind,forkWind);
    assert.equal(receiver.forkSun,forkSun);
  }
  at(inside,[-1,9],'24');
  for(const name of ['oak-floor','leaves','cord']) {
    const receiver=compile(required(inside.scene.children.find(m=>m.userData.room==='24' && m.name===name), 'children entry'));
    assert.equal(receiver.forkWind,forkWind);
    assert.equal(receiver.forkSun,forkSun);
  }
  function sample(motionSeconds: number,cloud: number=.18) {
    inside.setLight({calendar:{light:1},weather:{cloud},motionSeconds});
    return (forkWind.value as THREE.Vector3[]).map(v=>v.toArray());
  }
  const lull=sample(111), gust=sample(117);
  assert.notDeepEqual(lull,gust);
  assert.deepEqual(sample(111),lull);
  assert.deepEqual(sample(117,.9),gust);
  assert.equal(forkSun.value,0);
  const {position,sway}=meshOf(sprays).geometry.attributes;
  for(let i=0;i<position.count;i++) {
    const [dx,dy,dz]=gust[Math.min(2,Math.floor(sway.getY(i)*3))];
    const scale=sway.getX(i)*sway.getZ(i);
    assert.ok(scale>0);
    const xy=[position.getX(i)+scale*dx,-position.getZ(i)+scale*dy];
    const height=position.getY(i)+scale*dz;
    for(const floor of [FORK,GALLERY,CANOPY,CROWN]) {
      if(height>=floor-.1&&height<=floor+2.2) assert.ok(!oakSurface(xy,[],.23,floor));
    }
  }
});

test('hall sunlight follows the displayed weather and the table is absent in the bare hall', t => {
  for (const bare of [true,false]) {
    const cards=bare ? null : new THREE.Texture();
    const inside=buildOakRooms(THREE,{bare,art:cards ? {cards,surfaces:{}} : undefined});
    t.after(()=>inside.dispose());
    const material=meshOf(inside.scene.getObjectByName('oak-floor')).material;
    const shader=litShader(material);
    const {forkSun,furnished}=shader.uniforms;
    assert.equal(shader.uniforms.forkCanopy?.value??null,cards);
    assert.equal(furnished.value,!bare);
    assert.equal(!!inside.scene.getObjectByName('glaze'),!bare);
    for (const [light,cloud,expected] of [[1,.2,1],[1,1,0],[0,.2,0],[.5,.2,.25]]) {
      inside.setLight({calendar:{light},weather:{cloud}});
      assert.equal(forkSun.value,expected);
    }
    inside.fallBack();
    assert.equal(meshOf(inside.scene.getObjectByName('leaves')).material.side,THREE.DoubleSide);
    assert.ok(pickOak(hits(inside,[2.4,-3.12,5.4],[0,0,-1])[0]));
  }
});

test('the stair lights span both storeys above solid sills and retain the yard behind the frame', t => {
  const inside=buildOakRooms(THREE);
  t.after(()=>inside.dispose());
  at(inside,[1.52,-5.16],'02');
  const east=(z: number)=>hits(inside,[7.9,-1.3,z],[1,0,0],1.2)[0]?.object;
  for(const flat of [false,true]) {
    if(flat) inside.fallBack();
    for(const z of [5.6,6.4,7.6,8.5]) {
      const pane=east(z);
      assert.equal(pane?.name,'canopy-glass');
      assert.equal((pane as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.colorWrite,false);
      assert.ok((pane as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.depthWrite && pane.renderOrder<0);
    }
    for(const z of [4.2,10.3]) assert.equal(east(z)?.name,'joinery');
  }
  const upper=required(inside.scene.children.find(o=>o.userData.room==='21' && o.name==='joinery'), 'upper');
  meshOf(upper).geometry.computeBoundingBox();
  assert.ok(required(meshOf(upper).geometry.boundingBox, 'upper bounds').max.y>17, 'roof ring above 17 m');
});

test('the glazed gallery carries floor picks and leaves the stair and central void open', t => {
  const inside=buildOakRooms(THREE);
  t.after(()=>inside.dispose());
  at(inside,[3.87,-4.9],'21');
  for(const flat of [false,true]) {
    if(flat) inside.fallBack();
    for(const [x,y] of [[.6,-4.6],[3.87,-4.9],[6.21,-3.6],[8.1,.5]]) {
      const hit=hits(inside,[x,y,8.92],[0,0,-1],1.61)[0];
      assert.ok((hit?.object as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.transparent);
      assert.ok(Math.abs(required(pickOak(hit)?.height, 'picked height')-7.32)<.001);
    }
    for(const x of [3.55,5.35,6.6])
      assert.equal(hits(inside,[x,0,7.42],[0,0,-1],.2).length,0);
  }
});

test('every tree print has a walkable viewing position and unblocked art and caption', t => {
  const treeArt = new THREE.Texture(), inside = buildOakRooms(THREE, {treeArt});
  t.after(() => { inside.dispose(); treeArt.dispose(); });
  assert.equal(new Set(portraits.map(p => p.species)).size, 16);
  const normals = {north: [0,-1], south: [0,1], east: [-1,0], west: [1,0]};
  for (const plate of portraits) {
    const {room, edge, wall, along, name} = plate;
    assert.ok(hasKey(normals, edge));
    const [nx,ny] = normals[edge];
    const x = nx ? wall : along, y = ny ? wall : along;
    const pose = {place:'treehouse', surface:room, yaw:Math.atan2(-nx,-ny), pitch:0,
      position:[x + nx*1.12, y + ny*1.12]};
    assert.ok(validOakPose(pose), name);
    inside.update(pose);
    const eye = oakEye(pose), centre = eye[2] - .06;
    // Sample the edges too. A timber post can obscure one side and
    // still leave the middle of the picture readable.
    for (const dx of [-.39,0,.39]) for (const dz of [-.60,0,.60]) {
      const direction = [x + nx*.05 - ny*dx - eye[0], y + ny*.05 + nx*dx - eye[1], centre + dz - eye[2]];
      const [hit] = hits(inside, eye, direction, 2);
      assert.equal(pickOak(hit)?.portrait, plate, name + ' at ' + [dx,dz]);
      assert.equal((hit.object as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.map, treeArt);
      if (dx) assert.equal(Math.sign(required(hit.uv, 'hit.uv').x*4 % 1 - .5), Math.sign(dx));
      if (dz) assert.equal(Math.sign(required(hit.uv, 'hit.uv').y*4 % 1 - .5), Math.sign(dz));
    }
  }
  assert.equal(inside.scene.children.filter(m => m.name === 'tree-prints')
    .reduce((n,m) => n + required(meshOf(m).geometry.index, 'indices').count, 0), portraits.length * 6);
});

test('bare rooms and a missing tree atlas leave the walls clear', () => {
  const treeArt = new THREE.Texture();
  for (const options of [{bare:true, treeArt}, {}]) {
    const inside = buildOakRooms(THREE, options);
    at(inside, [-2.75,-7.6], '04');
    assert.equal(inside.scene.getObjectByName('tree-prints'), undefined);
    inside.dispose();
  }
  treeArt.dispose();
});

test('flat lighting keeps both sides of the sails and quilt', t => {
  const inside = buildOakRooms(THREE);
  t.after(() => inside.dispose());
  at(inside, [4.5,-15], '10');
  at(inside, [11,0], '22');
  const canvas = inside.scene.children.filter(m => m.name === 'canvas');
  for (const id of ['10','22']) assert.ok(canvas.some(m => m.userData.room === id));
  inside.fallBack();
  for (const mesh of canvas) assert.equal(meshOf(mesh).material.side, THREE.DoubleSide);
});

test('late prints respect room visibility, flat lighting and the current passage', t => {
  const inside = buildOakRooms(THREE), texture = new THREE.Texture();
  t.after(() => { inside.dispose(); texture.dispose(); });
  const passage = {surface:'04', position:[-2.75,-7.6]};
  inside.update(passage);
  assert.equal(inside.printDescription(passage), '');
  at(inside, [18,1], '07');
  inside.fallBack();
  inside.setTreeArt(texture);
  const prints = () => inside.scene.children.filter(m => m.name === 'tree-prints' && m.userData.room === '04');
  assert.equal(prints().length, 1);
  assert.equal(prints()[0].visible, false);
  inside.setTreeArt(texture);
  inside.update(passage);
  assert.equal(prints().length, 1);
  assert.equal(prints()[0].visible, true);
  assert.equal(meshOf(prints()[0]).material.map, texture);
  assert.equal(required(pickOak(hits(inside, oakEye(passage), [0,-1,0], 2)[0]), 'pickOak result').portrait?.name, 'English oak');
  assert.match(inside.printDescription(passage), /English oak.*south wall.*Enter/);
  assert.match(inside.printDescription({surface:'04',position:[-13,-9]}), /Arabica coffee.*north wall/);
  assert.equal(inside.printDescription({surface:'04',position:[-8,-8.4]}), '');
});
