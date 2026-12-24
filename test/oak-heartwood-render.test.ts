import {required} from '../shared/guards.ts';
import {meshOf} from './mesh.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {buildOakRooms, pickOak} from '../public/space/oak-rooms.ts';
import {toThree} from '../public/space/geometry.ts';
import {niches, spiralHeight, spiralPoint} from '../shared/oak-heartwood.ts';

function tour(t: import('node:test').TestContext) {
  const inside = buildOakRooms(THREE);
  t.after(() => inside.dispose());
  const at = (surface: string, position: number[]) => {
    inside.update({surface, position});
    inside.scene.updateMatrixWorld();
  };
  const hit = (p: readonly number[], d: readonly number[], reach = 30) => {
    const ray = new THREE.Raycaster(new THREE.Vector3(...toThree(p)), new THREE.Vector3(...toThree(d)).normalize(), 0, reach);
    return ray.intersectObjects(inside.scene.children).find(h => h.object.visible);
  };
  const floor = (xy: readonly number[], z: number) => {
    const h = hit([...xy,z+2.2],[0,0,-1],2.21);
    assert.ok(h && pickOak(h) && Math.abs(h.point.y-z)<.001, [xy,z,h?.object.name,h?.point.y].join(' '));
  };
  return {inside, at, hit, floor};
}

test('the small arch opens into the well and frames a clear return to the table', t => {
  const {at,hit,floor} = tour(t);
  at('02',[0,-3]);
  for (const x of [-.66,0,.66]) assert.ok(!hit([x,-3,5.68],[0,1,0],1.62));
  assert.ok(hit([.9,-3,5.68],[0,1,0],1));
  at('29',[0,-2.59]);
  floor([.2,-2.05],4.08);
  const table = hit([0,-2.59,5.68],[4.5,.5,-.84],5);
  assert.equal(table?.object.name,'linen');
  assert.ok(Math.abs(table.point.y-4.872)<.002);
  assert.ok(!hit([.18,-1.24,5.68],[0,1,-4.35],10.5));
  assert.ok(hit([0,0,5],[0,0,-1],16));
});

test('the upper turn masks the lower flights until the visitor leaves the Entrance Hall', t => {
  const {inside,at,hit}=tour(t);
  at('01',[4,-8.5]);
  const lower=()=>inside.scene.children.filter(m=>m.userData.room==='30');
  assert.equal(lower().length,0);
  at('02',[4,-5.36]);
  assert.ok(lower().length && lower().every(m=>m.visible));
  // The closest edge of 01 gives the steepest sightline through the
  // arch. Check it against the complete geometry, including the lower wall.
  for(const x of [1.78,3,4,5,6.2]) for(const u of [-.58,0,.58]) for(const z of [4.09,4.45,5.1]) {
    const ray=hit([x,-5.51,5.68],[u-x,3.11,z-5.68]);
    assert.ok(ray && ray.object.userData.room!=='30');
  }
  at('01',[4,-8.5]);
  assert.ok(lower().every(m=>!m.visible));
  at('30:1',spiralPoint(33));
  assert.ok(lower().every(m=>m.visible));
});

test('all three spiral turns have pickable treads, headroom and continuous guards', t => {
  const {inside, at, hit, floor} = tour(t);
  for (let i=1; i<=72; i++) {
    const s=i-.5, turn=Math.floor(s/24);
    at('30:'+turn, spiralPoint(s));
    assert.equal(inside.visible('31'), turn===2);
    for (const r of [1.1,1.7,2.34]) floor(spiralPoint(s,r),spiralHeight(i));
    const xy=spiralPoint(s);
    const rail=hit([...xy,spiralHeight(s)+1.05],[-xy[0],-xy[1],0],.8);
    assert.ok(rail && rail.distance>.65,'continuous handrail on tread '+i);
  }
});

test('all niches open beyond the cylinder and provide clearance under the next turn', t => {
  const {at, hit, floor} = tour(t);
  for (const {id,step,z} of niches) {
    at(id,spiralPoint(step,3));
    for (const offset of [-.62,0,.62]) {
      floor(spiralPoint(step,3,offset),z);
      assert.ok(!hit([...spiralPoint(step,1.7,offset),z+1.6],[...spiralPoint(step,1),0],1.75),id);
    }
    const slit=id==='knothole' || id==='green';
    const ray=hit([...spiralPoint(step,3),z+1.6],[...spiralPoint(step,1),0],.91);
    assert.equal(!ray,slit,id);
  }
});

test('the lanterns and roots leave a clear eye line along the outer edge of every turn', t => {
  const {at, hit} = tour(t);
  for (let i=0;i<72;i++) {
    at('30:'+Math.floor(i/24),spiralPoint(i+.5));
    for (const s of [i,i+.25,i+.5,i+.75]) {
      const eye=[...spiralPoint(s,2.17),spiralHeight(s)+1.6];
      assert.ok(!hit(eye,[...spiralPoint(s,1),0],.09),'step '+s);
      assert.ok(!hit(eye,[0,0,1],.6),'headroom on step '+s);
    }
  }
});

test('the arched surround stays within the landing and leaves the door hidden on earlier turns', t => {
  const {at,hit,inside} = tour(t);
  at('31',[0,-3]);
  const pieces=inside.scene.children.filter(m=>m.userData.room==='31');
  for (const m of pieces) {
    meshOf(m).geometry.computeBoundingBox();
    assert.ok(required(meshOf(m).geometry.boundingBox, 'bounds').max.z<=4.70001,m.name);
  }
  for (const x of [-.66,-.43,0,.43,.66]) {
    assert.ok(!hit([x,-2.57,-8.15],[0,0,1],2.19));
  }
  for (const x of [-.93,-.8,.8,.93]) {
    const stone=hit([x,-3.2,-6.95],[0,-1,0],1.49);
    assert.equal(stone?.object.name,'stone');
    assert.ok(stone.distance>1.37);
  }
  for(const turn of [1,0]) {
    at('30:'+turn,spiralPoint(12));
    assert.ok(pieces.length && pieces.every(m=>!m.visible));
  }
});

test('the last turn leads to a solid closed door and an unobstructed turning circle', t => {
  const {at,hit,floor} = tour(t);
  for (const surface of ['30:2','31']) {
    at(surface,[0,surface==='31' ? -3.2 : -1.7]);
    const door = hit([0,-1.7,-6.56],[0,-1,0],3.1);
    assert.ok(door && door.distance>2.8 && !pickOak(door));
  }
  for (let i=0;i<24;i++) {
    const [x,y] = spiralPoint(i,1);
    floor([x,y-3.2],-8.16);
  }
});

test('the root returns and door fittings clear the near plane at both side walls', t => {
  const {at,hit} = tour(t);
  at('31',[0,-3]);
  for (const sign of [-1,1]) {
    for (const y of [-2.54,-3.88]) {
      const root=hit([sign*1.77,y,-6.56],[sign,0,0],.25);
      assert.ok(root && root.distance>.1, 'wall root at '+root?.distance);
    }
    const lamp=hit([sign*.9,-4.47,-6.56],[0,-1,0],.25);
    assert.ok(lamp && lamp.distance>.1, 'door lamp at '+lamp?.distance);
  }
});

test('the upper hall stays behind the arch in views from the lower turns', t => {
  const {at,hit} = tour(t);
  for (const i of [35,59]) {
    const xy=spiralPoint(i), z=spiralHeight(i)+1.6;
    at(i===35 ? '30:1' : '30:2',xy);
    const arch=hit([...xy,z],[-xy[0],-2.38-xy[1],6.2-z]);
    assert.ok(arch,'looking up from step '+i);
  }
});

test('the carved arch preserves the opening, headroom and the inside of the shaft', t => {
  const {at,hit} = tour(t);
  at('29',[0,-2.4]);
  for (const x of [-.62,0,.62]) {
    for (const z of [4.12,5.68,6.27]) assert.ok(!hit([x,-3,z],[0,1,0],1.65));
  }
  for (const step of [2,4,6,10,14,17,20,22]) {
    const ray=hit([0,0,6.46],[...spiralPoint(step),0]);
    assert.ok(ray && Math.abs(ray.distance-2.4)<.02,'shaft radius at '+step);
  }
});
