import {meshOf, type Face} from './mesh.ts';
import {required} from '../shared/guards.ts';
import type {OakUpdate, OakKit, OakTools} from '../public/space/oak-kit.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {toThree, tube, sheet} from '../public/space/geometry.ts';
import {longcaseClock, passageCraft} from '../public/space/oak-old-walks.ts';
import {weatherStation, loftCeilingStars} from '../public/space/oak-lofts.ts';
import {gardenMobile, bridgeLanterns, crownDetails} from '../public/space/oak-decks.ts';
import {portraits} from '../public/space/oak-portraits.ts';
import {buildOakRooms} from '../public/space/oak-rooms.ts';
import {oakRooms, upperRooms, canopyRooms, crownRooms, oakFittings, canopyFittings,
  FORK, CANOPY, CROWN, highBridgeHeight} from '../shared/oak-rooms.ts';

const rooms=[...oakRooms,...upperRooms,...canopyRooms,...crownRooms];
const room=(id: string)=>rooms.find(r=>r.id===id && !r.connector);
const near=(a: number,b: number,tolerance=1e-5)=>assert.ok(Math.abs(a-b)<tolerance,`${a} != ${b}`);
function capture(t: import('node:test').TestContext,{animated=true,bare=false}={}) {
  const meshes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[]=[], moving: {mesh:THREE.Mesh; pivot:readonly number[]; update:OakUpdate}[]=[], material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  const lit=(geometry: THREE.BufferGeometry,colour: readonly number[] | null,name: string='joinery')=>{
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name=name; mesh.userData.colour=colour; meshes.push(mesh);
    return mesh;
  };
  const kit: OakKit & Pick<OakTools, 'face'>={THREE,lit,bare,animated: undefined,
    box(x: number,y: number,z: number,w: number,d: number,h: number,c: readonly number[],name: string) {
      lit(new THREE.BoxGeometry(w,h,d).translate(...toThree([x,y,z])),c,name);
    },
    rod(points: number[][],c: readonly number[],name: string,sides: number=8) { lit(tube(THREE,points,{sides}),c,name); },
    face(p: readonly number[],u: readonly number[],v: readonly number[],outward: readonly number[],c: readonly number[],name: string) {
      lit(sheet(THREE,(s,t)=>p.map((q,i)=>q+s*u[i]+t*v[i]),{outward}),c,name);
    },
  };
  if(animated) kit.animated=(g,c,name,pivot,update)=>{
    const mesh=lit(g,c,name), [x,y,z]=toThree(pivot);
    g.translate(-x,-y,-z); mesh.position.set(x,y,z);
    moving.push({mesh,pivot,update});
  };
  type Frame=Parameters<OakUpdate>[1];
  type Inputs=Partial<Omit<Frame, 'calendar' | 'weather'>> & {calendar?: Partial<Frame['calendar']>; weather?: Partial<NonNullable<Frame['weather']>>};
  const frame=({weather,calendar,...motion}: Inputs)=>{
    const value={wind:0,rain:0,motionSeconds:0,...motion,calendar:{light:1,...calendar},weather:weather ? {cloud:NaN,...weather}:null};
    for(const {mesh,update} of moving) update(mesh,value);
    meshes.forEach(mesh=>mesh.updateMatrixWorld(true));
  };
  const points=(parts: THREE.Mesh[]=meshes)=>parts.flatMap(mesh=>{
    mesh.updateMatrixWorld(true);
    const p=mesh.geometry.attributes.position;
    return Array.from({length:p.count},(_,i)=>{
      const v=new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
      return [v.x,-v.z,v.y];
    });
  });
  const hits=(p: readonly number[],d: readonly number[],reach=5)=>{
    meshes.forEach(mesh=>mesh.updateMatrixWorld(true));
    return new THREE.Raycaster(new THREE.Vector3(...toThree(p)),
      new THREE.Vector3(...toThree(d)).normalize(),0,reach).intersectObjects(meshes);
  };
  t.after(()=>{meshes.forEach(m=>m.geometry.dispose());material.dispose();});
  return {kit,meshes,moving,frame,points,hits};
}

// Test positive triangle-area overlap, allowing shared seams and Float32 rounding.
// Spatial buckets keep the detailed clock affordable without missing plane boundaries.
function noCoplanarOverlap(meshes: THREE.Object3D[],newcomers: ReadonlySet<THREE.Mesh> | null=null) {
  const epsilon=5e-6, cells=new Map<string, Face[]>();
  const separated=(a: readonly (readonly number[])[],b: readonly (readonly number[])[])=>a.some(([x,y],i)=>{
    const [u,v]=a[(i+1)%3];
    return b.every(([s,t])=>(u-x)*(t-y)-(v-y)*(s-x)<=epsilon*Math.hypot(u-x,v-y));
  });
  for(const source of meshes) {
    const mesh=meshOf(source);
    mesh.updateMatrixWorld(true);
    const {position}=mesh.geometry.attributes, index=mesh.geometry.index;
    const points=Array.from({length:position.count},(_,i)=>
      new THREE.Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld));
    for(let i=0;i<(index?.count??points.length);i+=3) {
      const p=[0,1,2].map(j=>points[index?index.getX(i+j):i+j]);
      const normal=THREE.Triangle.getNormal(...p as [THREE.Vector3, THREE.Vector3, THREE.Vector3],new THREE.Vector3());
      if(!normal.lengthSq()) continue;
      const bounds=new THREE.Box3().setFromPoints(p).expandByScalar(epsilon);
      const f={p,normal,d:normal.dot(p[0]),bounds,mesh,i}, seen=new Set();
      const lo=bounds.min.clone().multiplyScalar(4).floor(), hi=bounds.max.clone().multiplyScalar(4).floor();
      for(let x=lo.x;x<=hi.x;x++) for(let y=lo.y;y<=hi.y;y++) for(let z=lo.z;z<=hi.z;z++) {
        const key=[x,y,z].join(), bucket=cells.get(key)??[];
        for(const b of bucket) {
          if(seen.has(b)) continue;
          seen.add(b);
          if(newcomers && !newcomers.has(mesh) && !newcomers.has(b.mesh)) continue;
          if(normal.dot(b.normal)<0 && mesh.material.side!==THREE.DoubleSide &&
            b.mesh.material.side!==THREE.DoubleSide) continue;
          if(!bounds.intersectsBox(b.bounds) || p.some(v=>Math.abs(b.normal.dot(v)-b.d)>epsilon) ||
            b.p.some(v=>Math.abs(normal.dot(v)-f.d)>epsilon)) continue;
          const abs=normal.toArray().map(Math.abs), axis=abs.indexOf(Math.max(...abs));
          const project=(face: Face)=>{
            const result=face.p.map(v=>[v.getComponent((axis+1)%3),v.getComponent((axis+2)%3)]);
            return face.normal.getComponent(axis)<0?result.reverse():result;
          };
          assert.ok(separated(project(f),project(b)) || separated(project(b),project(f)),
            `${mesh.name}/${i/3} overlaps ${b.mesh.name}/${b.i/3} at ${p[0].toArray()}`);
        }
        bucket.push(f); cells.set(key,bucket);
      }
    }
  }
}

const recipes: [string, (kit: ReturnType<typeof capture>["kit"]) => void][]=[
  ['clock',(kit)=>longcaseClock(kit,oakFittings.antique,FORK)],
  ['weather',(kit)=>weatherStation(kit,canopyFittings.weather,CANOPY)],
  ['stars',(kit)=>loftCeilingStars(kit,required(room('22'), 'room result'))],
  ...['09','18','19'].map<(typeof recipes)[number]>(id=>['passage '+id,kit=>passageCraft(kit,required(room(id), 'room result'))]),
  ['mobile',kit=>gardenMobile(kit,required(room('23'), 'room result'))],
  ['lanterns',kit=>bridgeLanterns(kit,required(room('24'), 'room result'))],
  ['crown',kit=>crownDetails(kit,required(room('28'), 'room result'))],
];

test('clock reads fractional hours clockwise, defaults safely and freezes the pendulum', t=>{
  const c=capture(t), [x,y,w,d]=oakFittings.antique;
  longcaseClock(c.kit,oakFittings.antique,FORK);
  assert.equal(c.moving.length,3);
  const [pendulum,hour,minute]=c.moving;
  assert.deepEqual(hour.pivot,[x,y-.277-.04,FORK+1.56]);
  assert.deepEqual(minute.pivot,hour.pivot);
  assert.deepEqual(pendulum.pivot,[x,y-.237,FORK+1.19]);
  for(const h of [0,3,6.25,12,23.5]) {
    c.frame({calendar:{hour:h},motionSeconds:2.7});
    near(hour.mesh.rotation.z,-2*Math.PI*(h%12)/12);
    near(minute.mesh.rotation.z,-2*Math.PI*(h%1));
    near(pendulum.mesh.rotation.z,Math.sin(2.7*2.6)*.085);
    for(const [a,b] of c.points(c.moving.map(m=>m.mesh))) {
      assert.ok(a>x-w/2 && a<x+w/2 && b>y-d/2 && b<y+d/2);
    }
    // The minute hand is a separate layer, at least 2 mm ahead of the hour hand.
    const hDepth=c.points([hour.mesh]).map(p=>p[1]);
    const mDepth=c.points([minute.mesh]).map(p=>p[1]);
    assert.ok(Math.min(...hDepth)-Math.max(...mDepth)>.002);
  }
  const frozen=pendulum.mesh.rotation.z;
  c.frame({calendar:{hour:9},motionSeconds:2.7});
  assert.equal(pendulum.mesh.rotation.z,frozen);
  c.frame({calendar:{hour:NaN},motionSeconds:NaN});
  near(hour.mesh.rotation.z,0); near(minute.mesh.rotation.z,0); near(pendulum.mesh.rotation.z,0);
  assert.equal(c.hits([x+.046,y-.68,FORK+1.543],[0,1,0],.55)[0].object.name,'paper');
});

test('weather dials follow rain, overcast and wind independently; vane freezes with motion time', t=>{
  const c=capture(t); weatherStation(c.kit,canopyFittings.weather,CANOPY);
  assert.equal(c.moving.length,4);
  const [rain,sky,wind,vane]=c.moving;
  c.frame({rain:0,weather:{cloud:.2},wind:0,motionSeconds:0});
  for(const gauge of [rain,sky,wind]) near(gauge.mesh.rotation.x,2.4);
  near(vane.mesh.rotation.y,0);
  c.frame({rain:1,weather:{cloud:.55},wind:-.75,motionSeconds:3});
  near(rain.mesh.rotation.x,-2.4); near(sky.mesh.rotation.x,0); near(wind.mesh.rotation.x,-1.2);
  const frozen=vane.mesh.rotation.y;
  c.frame({rain:.3,weather:{cloud:.9},wind:-.75,motionSeconds:3});
  near(sky.mesh.rotation.x,-2.4); assert.equal(vane.mesh.rotation.y,frozen);
  c.frame({rain:Infinity,weather:{},wind:NaN,motionSeconds:NaN});
  for(const {mesh} of c.moving) assert.ok(mesh.rotation.toArray().slice(0,3).every(Number.isFinite));
  const [x,y]=canopyFittings.weather;
  for(const i of [-1,0,1]) {
    const z=CANOPY+(i===0?1.332:1.244);
    const pivot=c.hits([x+.6,y+i*.536,z],[-1,0,0],.54)[0];
    const enamel=c.hits([x+.6,y+i*.536+.059,z],[-1,0,0],.54)[0];
    assert.equal(pivot.object.name,'bronze'); assert.equal(enamel.object.name,'paper');
    assert.ok(pivot.distance+.025<enamel.distance);
  }
});

test('static instruments retain the dial rays and have no animation registrations', t=>{
  for(const [recipe,footprint,z] of [[longcaseClock,oakFittings.antique,FORK],
    [weatherStation,canopyFittings.weather,CANOPY]] as const) {
    const c=capture(t,{animated:false}); recipe(c.kit,footprint,z);
    assert.equal(c.moving.length,0);
    assert.ok(c.meshes.length>50);
    noCoplanarOverlap(c.meshes);
  }
});

test('ceiling stars and constellation lines remain separated from the ceiling and above headroom', t=>{
  const c=capture(t), r=required(room('22'), 'r'); loftCeilingStars(c.kit,r);
  assert.equal(c.meshes.length,20);
  for(const [x,y,z] of c.points()) {
    assert.ok(x>r.bounds[0]+.1 && x<r.bounds[1]-.1 && y>r.bounds[2]+.1 && y<r.bounds[3]-.1);
    assert.ok(z<r.top-.0039 && z>r.base+2.2);
  }
});

test('passage craft clears every portrait bay, opening, walking lane and wall-depth limit', t=>{
  for(const id of ['09','18','19']) {
    const c=capture(t), r=required(room(id), 'r'); passageCraft(c.kit,r);
    const [w,e,s,n]=r.bounds, east=id==='09';
    assert.ok(c.meshes.length>5);
    for(const [x,y,z] of c.points()) {
      const depth=east?e-x:y-s, along=east?y:x;
      assert.ok(depth>.002 && depth<=.09,`${id}: wall depth ${depth}`);
      assert.ok(z>r.base+2.2 && z<r.top-.002);
      assert.ok(x>w && x<e && y>s && y<n);
      for(const [u,width] of r[east?'east':'south']??[]) assert.ok(Math.abs(along-u)>width/2+.002);
      for(const portrait of portraits.filter(p=>p.room===id)) {
        const horizontal=['north','south'].includes(portrait.edge);
        // Reject the full bay footprint regardless of the height of the new detail.
        assert.ok(Math.abs((horizontal?y:x)-portrait.wall)>.13 ||
          Math.abs((horizontal?x:y)-portrait.along)>.462);
      }
    }
    assert.ok((east?e-w:n-s)-.09>.9);
  }
});

test('garden mobile stays above 2.55 m in every sampled animated pose and has a static fallback', t=>{
  for(const animated of [false,true]) {
    const c=capture(t,{animated}); gardenMobile(c.kit,required(room('23'), 'room result'));
    assert.equal(c.moving.length,animated?2:0);
    for(const time of [0,2,11,1000]) {
      c.frame({motionSeconds:time,wind:.8});
      assert.ok(c.points().every(p=>p[2]>CANOPY+2.55));
      if(animated) near(c.moving[0].mesh.rotation.y,c.moving[1].mesh.rotation.y);
    }
    const before=c.points(); c.frame({motionSeconds:1000,wind:.8}); assert.deepEqual(c.points(),before);
  }
});

test('six bridge lanterns follow the sag outside the entire walking corridor', t=>{
  const c=capture(t); bridgeLanterns(c.kit,required(room('24'), 'room result'));
  const flames=c.meshes.filter(m=>m.name==='flame'); assert.equal(flames.length,6);
  for(const [x,y] of c.points()) assert.ok(y<8.2-.002 || y>9.8+.002,`${x}, ${y}`);
  for(const flame of flames) {
    const bounds=new THREE.Box3().setFromObject(flame), centre=bounds.getCenter(new THREE.Vector3());
    near(centre.y,highBridgeHeight(centre.x)+.8+(-.132+.13)*.45/2,.001);
  }
  for(let i=0;i<64;i++) for(const offset of [.003,.125,.247]) for(const side of [-.57,0,.57]) {
    const x=-9+i*.25+offset;
    assert.equal(c.hits([x,9+side,highBridgeHeight(x)+2.2],[0,0,-1],2.21).length,0);
  }
});

test('Crown compass clears the deck, stair H and bench; chimes clear headroom and lookout rays', t=>{
  const c=capture(t); crownDetails(c.kit,required(room('28'), 'room result'));
  assert.equal(c.moving.length,1);
  const rose=c.meshes.filter(m=>m!==c.moving[0].mesh);
  const rosePoints=c.points(rose);
  near(Math.min(...rosePoints.map(p=>p[2])),CROWN+.0025);
  near(Math.max(...rosePoints.map(([x,y])=>Math.hypot(x+8.2,y+4.4))),.68);
  for(const time of [0,1,2.2,18,200]) {
    c.frame({motionSeconds:time,wind:1});
    assert.ok(c.points([c.moving[0].mesh]).every(p=>p[2]>CROWN+2.45));
    for(const [x,y] of c.points()) {
      assert.ok(!(x>=-10.75 && x<=-9.25 && y>=-4.125 && y<=.125),'stair H');
      assert.ok(!(Math.abs(x+14.35)<=.45 && Math.abs(y+2)<=1.3),'bench');
    }
    for(const dir of [[1,0,0],[0,-1,0]]) assert.equal(c.hits([-11.7,-2,15.4],dir,80).length,0);
  }
  const frozen=c.points(); c.frame({motionSeconds:200,wind:1}); assert.deepEqual(c.points(),frozen);
});

test('decorative recipes vanish in bare mode and reject connectors or unrelated rooms', t=>{
  for(const [,build] of recipes) {
    const c=capture(t,{bare:true}); build(c.kit); assert.equal(c.meshes.length,0);
  }
  for(const build of [passageCraft,loftCeilingStars,gardenMobile,bridgeLanterns,crownDetails]) {
    const c=capture(t); build(c.kit,required(room('02'), 'room result')); assert.equal(c.meshes.length,0);
  }
  for(const r of rooms.filter(r=>r.connector && ['09','18','19','23'].includes(r.id))) {
    const c=capture(t); passageCraft(c.kit,r); gardenMobile(c.kit,r); assert.equal(c.meshes.length,0);
  }
});

for(const [name,build] of recipes) test(`${name}: finite lit geometry and no coplanar overlaps at frozen and moving poses`,t=>{
  const c=capture(t); build(c.kit);
  assert.ok(c.meshes.length);
  for(const frame of [{},{calendar:{hour:6.25},rain:.7,weather:{cloud:.8},wind:.9,motionSeconds:11}]) {
    c.frame(frame);
    assert.ok(c.points().flat().every(Number.isFinite));
    noCoplanarOverlap(c.meshes);
  }
});

test('new room details have no coplanar faces against the bare room architecture',t=>{
  const inside=buildOakRooms(THREE,{bare:true});
  t.after(()=>inside.dispose());
  for(const [id,build] of [['09',passageCraft],['18',passageCraft],['19',passageCraft],
    ['22',loftCeilingStars],['23',gardenMobile],['24',bridgeLanterns],['28',crownDetails]] as const) {
    const r=required(room(id), 'r'), [w,e,s,n]=r.bounds, c=capture(t);
    inside.update({surface:id,position:[(w+e)/2,(s+n)/2]});
    build(c.kit,r); c.frame({wind:.8,motionSeconds:3});
    noCoplanarOverlap([...inside.scene.children.filter(m=>m.userData.room===id),...c.meshes],new Set(c.meshes));
  }
});
