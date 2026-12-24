import {meshOf, type Face} from './mesh.ts';
import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {guards, gardenRibs, lanternBeam} from '../public/space/oak-decks.ts';
import {buildOakRooms} from '../public/space/oak-rooms.ts';
import {oakRooms, upperRooms, canopyRooms, crownRooms, outdoors} from '../shared/oak-rooms.ts';
import {tube, toThree} from '../public/space/geometry.ts';
import {stubArt} from './stub-art.ts';

const rooms=[...oakRooms,...canopyRooms].filter(r=>outdoors(r) && r.id!=='24');
const roomKey=(r: (typeof oakRooms)[number])=>[r.id,...r.bounds].join(',');
const near=(a: number,b: number)=>assert.ok(Math.abs(a-b)<1e-5,`${a} != ${b}`);
const vertical=(p: readonly (readonly number[])[])=>p.every(q=>q[0]===p[0][0] && q[1]===p[0][1]);
function capture(t: import('node:test').TestContext,bare=false) {
  const rods: {points:number[][];colour:readonly number[];name:string;sides?:number;room:(typeof oakRooms)[number];mesh:THREE.Mesh}[]=[], boxes: {x:number;y:number;z:number;w:number;h:number;d:number}[]=[], meshes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[]=[], material=new THREE.MeshBasicMaterial();
  let room: (typeof oakRooms)[number];
  const lit=(geometry: THREE.BufferGeometry,colour: readonly number[],name: string='joinery')=>{
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name=name; mesh.userData.room=roomKey(room); mesh.userData.colour=colour; meshes.push(mesh);
    return mesh;
  };
  const kit={THREE,bare,lit,
    rod(points: number[][],colour: readonly number[],name: string,sides: number=8) {
      const mesh=lit(tube(THREE,points,{sides}),colour,name);
      rods.push({points,colour,name:mesh.name,sides,room,mesh});
    },
    box(x: number,y: number,z: number,w: number,d: number,h: number,colour: readonly number[],name: string) {
      boxes.push({x,y,z,w,d,h});
      lit(new THREE.BoxGeometry(w,h,d).translate(...toThree([x,y,z])),colour,name);
    },
  };
  t.after(()=>{meshes.forEach(m=>m.geometry.dispose());material.dispose();});
  return {kit,rods,boxes,meshes,build(r: (typeof oakRooms)[number],recipe=guards) {room=r;recipe(kit,r);}};
}
const digest=(mesh: THREE.Mesh)=>{
  const hash=createHash('sha256');
  hash.update(mesh.userData.room+mesh.name+JSON.stringify(mesh.userData.colour));
  for(const {array} of Object.values(mesh.geometry.attributes))
    hash.update(new Uint8Array(array.buffer,array.byteOffset,array.byteLength));
  hash.update(new Uint8Array(required(mesh.geometry.index, 'mesh.geometry.index').array.buffer));
  return hash.digest('hex');
};
const stems=(rods: ReturnType<typeof capture>["rods"])=>rods.filter(({points,room})=>vertical(points) && points[0][2]<room.base+.2);
const vertices=(mesh: THREE.Mesh)=>{
  const p=mesh.geometry.attributes.position;
  return Array.from({length:p.count},(_,i)=>[p.getX(i),-p.getZ(i),p.getY(i)]);
};

// Positive-area coplanar intersection, with the same 5 micrometre tolerance
// as oak-overlap.test.js. Shared edges are valid; spatial cells avoid a
// quadratic scan of the detailed furnished decks.
function noCoplanarOverlap(meshes: THREE.Object3D[]) {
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
      const face: Face={p,normal,d:normal.dot(p[0]),mesh,i,bounds,last:null};
      const lo=bounds.min.clone().multiplyScalar(4).floor(), hi=bounds.max.clone().multiplyScalar(4).floor();
      for(let x=lo.x;x<=hi.x;x++) for(let y=lo.y;y<=hi.y;y++) for(let z=lo.z;z<=hi.z;z++) {
        const key=[x,y,z].join();
        let cell=cells.get(key);
        if(!cell) cells.set(key,cell=[]);
        for(const other of cell) {
          if(other.last===face || !bounds.intersectsBox(other.bounds)) continue;
          other.last=face;
          if(normal.dot(other.normal)<0 && mesh.material.side!==THREE.DoubleSide &&
            other.mesh.material.side!==THREE.DoubleSide) continue;
          if(p.some(v=>Math.abs(other.normal.dot(v)-other.d)>epsilon) ||
            other.p.some(v=>Math.abs(normal.dot(v)-face.d)>epsilon)) continue;
          const abs=normal.toArray().map(Math.abs), axis=abs.indexOf(Math.max(...abs));
          const project=(f: Face)=>{
            const result=f.p.map(v=>[v.getComponent((axis+1)%3),v.getComponent((axis+2)%3)]);
            return f.normal.getComponent(axis)<0?result.reverse():result;
          };
          assert.ok(separated(project(face),project(other)) || separated(project(other),project(face)),
            `${mesh.userData.room}/${mesh.name}/${i/3} overlaps ${other.mesh.userData.room}/${other.mesh.name}/${other.i/3} at ${p[0].toArray()}`);
        }
        cell.push(face);
      }
    }
  }
}

test('outdoor guard geometry and corner ownership are independent of visitation order',t=>{
  const orders=[rooms,[...rooms].reverse(),[...rooms.filter((_,i)=>i%2),...rooms.filter((_,i)=>!(i%2))]];
  let reference;
  for(const order of orders) {
    const c=capture(t);
    order.forEach(r=>c.build(r));
    const geometry=c.meshes.map(digest).sort();
    if(reference) assert.deepEqual(geometry,reference);
    else reference=geometry;
    const occupied=new Set();
    for(const {points} of stems(c.rods)) {
      const key=points[0].slice(0,3).map(v=>v.toFixed(5)).join(',');
      assert.ok(!occupied.has(key),'duplicate upright '+key);
      occupied.add(key);
    }
    // These joins belong to the first landing rectangle in plan order,
    // even when its neighbouring connectors were visited first.
    for(const [x,y] of [[4.2,3.25],[2.6,-1.45]]) {
      const posts=stems(c.rods).filter(r=>r.sides===9 && r.points[0][0]===x && r.points[0][1]===y);
      assert.equal(posts.length,1);
      assert.equal(posts[0].room.id,'landing');
    }
  }
});

test('turned newels and balusters stay within the height, radius and near-plane limits',t=>{
  const c=capture(t); rooms.forEach(r=>c.build(r));
  assert.equal(c.boxes.length,0);
  for(const {points,sides,room,mesh} of c.rods) {
    const [w,e,s,n]=room.bounds;
    for(const [x,y,z] of vertices(mesh)) {
      assert.ok(z>=room.base-1e-5 && z<=room.base+1.19+1e-5);
      assert.ok(x>=w-.12 && x<=e+.12 && y>=s-.12 && y<=n+.12);
      assert.ok(Math.min(Math.abs(x-w),Math.abs(x-e),Math.abs(y-s),Math.abs(y-n))<=.12);
      if(room.id==='23' && points[0][0]===-9 && vertical(points))
        assert.ok(z<=room.base+1.04+1e-5,'east gate post height');
    }
    if(vertical(points)) {
      assert.ok([5,9].includes(required(sides, 'sides')));
      assert.ok(points.every(p=>p[3]<=.068));
      if(sides===5) {
        near(points[0][2],room.base+.16);
        near(required(points.at(-1), 'at result')[2],room.base+.935);
      }
    } else {
      const h=points[0][2]-room.base;
      const rail=[[.16,.032],[.935,.022],[1,.042]].find(([height])=>Math.abs(h-height)<1e-5);
      assert.ok(rail,'unexpected horizontal rail height '+h);
      points.forEach(p=>near(p[3],rail[1]));
    }
  }
  // With no excluded supports on the crossing, infill divides each post bay
  // into intervals no wider than 32 cm, all along the actual cap rails.
  for(const {room,points} of c.rods.filter(r=>r.room.id==='crossing' && !vertical(r.points) &&
    Math.abs(r.points[0][2]-r.room.base-1)<1e-5)) {
    const y=points[0][1], a=points[0][0]-.05, b=required(points.at(-1), 'at result')[0]+.05;
    const xs=stems(c.rods).filter(r=>r.room===room && r.points[0][1]===y &&
      r.points[0][0]>=a && r.points[0][0]<=b).map(r=>r.points[0][0]).sort((a,b)=>a-b);
    assert.ok(xs.length>2);
    for(let i=1;i<xs.length;i++) assert.ok(xs[i]-xs[i-1]<=.320001);
  }
});

test('uprights clear all fifteen actual garden rib feet and both Lantern Walk columns',t=>{
  const garden=required(rooms.find(r=>r.id==='23' && !r.connector), 'garden'), ribs=capture(t);
  ribs.build(garden,gardenRibs);
  const feet=ribs.rods.filter(r=>r.points[0][2]===garden.base && r.points[0][3]===.071)
    .map(r=>r.points[0]);
  assert.equal(feet.length,15);
  const path=required(rooms.find(r=>r.id==='23' && r.connector), 'path');
  near(feet[12][0],path.bounds[1]+.15);
  const c=capture(t); rooms.filter(r=>r.id==='23').forEach(r=>c.build(r));
  assert.ok(stems(c.rods).length>30);
  for(const {points} of stems(c.rods)) for(const [x,y] of feet)
    assert.ok(Math.hypot(points[0][0]-x,points[0][1]-y)>=.14,'garden rib clearance');
  const lantern=required(rooms.find(r=>r.id==='16'), 'lantern'), beam=capture(t), walk=capture(t);
  beam.build(lantern,lanternBeam); walk.build(lantern);
  const columns=beam.boxes.filter(b=>b.w===.1 && b.d===.1);
  assert.equal(columns.length,2);
  for(const {points} of stems(walk.rods)) for(const {x,y} of columns)
    assert.ok(Math.hypot(points[0][0]-x,points[0][1]-y)>=.1,'lantern column clearance');
  noCoplanarOverlap([...c.meshes,...ribs.meshes,...walk.meshes,...beam.meshes]);
});

test('bare guards retain identical geometry and use only the existing joinery material batch',t=>{
  const furnished=capture(t), bare=capture(t,true);
  for(const r of rooms) {furnished.build(r);bare.build(r);}
  assert.deepEqual(bare.meshes.map(digest),furnished.meshes.map(digest));
  assert.deepEqual([...new Set(furnished.rods.map(r=>r.name))],['joinery']);
  assert.ok(furnished.rods.some(r=>r.colour.join(',')==='1.08,0.54,0.17'),'bronze vertex colours');
});

test('crossing top rails remain reachable within 0.87 m in furnished, bare and flat fallback modes',t=>{
  const room=required(rooms.find(r=>r.id==='crossing'), 'room');
  for(const bare of [false,true]) {
    const inside=buildOakRooms(THREE,{bare}); t.after(()=>inside.dispose());
    inside.update({surface:'crossing',position:[0,-2.25]});
    const geometry=new Map<THREE.Mesh<THREE.BufferGeometry, THREE.Material>,THREE.BufferGeometry>(inside.scene.children.map(meshOf).map(m=>[m,m.geometry]));
    for(const fallback of [false,true]) {
      if(fallback) inside.fallBack();
      inside.scene.updateMatrixWorld(true);
      for(let x=-7.5;x<=7.5;x+=.5) for(const sign of [-1,1]) {
        // The north opening joins the landing and deliberately has no rail.
        if(sign===1 && x>2.8 && x<4) continue;
        const ray=new THREE.Raycaster(new THREE.Vector3(...toThree([x,-2.25,room.base+1])),
          new THREE.Vector3(...toThree([0,sign,0])),0,.87);
        const hit=ray.intersectObjects(inside.scene.children).find(h=>h.object.visible);
        assert.ok(hit,`${bare}/${fallback}: crossing ${x}, ${sign}`);
        assert.equal(hit.object.name,'joinery');
      }
      const below=new THREE.Raycaster(new THREE.Vector3(...toThree([.6,-1.79,room.base+1.6])),
        new THREE.Vector3(...toThree([Math.sin(.45),Math.cos(.45),Math.tan(-.89)])).normalize())
        .intersectObjects(inside.scene.children).find(h=>h.object.visible);
      assert.equal(below?.object.name,'oak-floor','view down into the Great Fork');
      near(below.point.y,required(oakRooms.find(r=>r.id==='02'), 'oakRooms entry').base);
      assert.equal(inside.scene.children.length,geometry.size);
      for(const [mesh,g] of geometry) {
        assert.equal(mesh.geometry,g);
        if(fallback) assert.ok(!mesh.material.customProgramCacheKey().includes('interior-light'));
      }
    }
  }
});

for(const bare of [false,true]) test(`outdoor guards have zero coplanar overlaps with room architecture (bare=${bare})`,t=>{
  const art=stubArt(), inside=buildOakRooms(THREE,{bare,art,treeArt:art.cards});
  t.after(()=>{inside.dispose();art.dispose();});
  for(const r of [...oakRooms,...upperRooms,...canopyRooms,...crownRooms]) {
    const [w,e,s,n]=r.bounds;
    inside.update({surface:r.id,position:[(w+e)/2,(s+n)/2]});
  }
  inside.scene.updateMatrixWorld(true);
  noCoplanarOverlap(inside.scene.children);
});
