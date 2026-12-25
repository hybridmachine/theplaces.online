import type {OakFrame, OakKit, OakTools} from '../public/space/oak-kit.ts';
import {hasKey} from '../shared/guards.ts';
import {meshOf, type Face} from './mesh.ts';
import type {HeartFrame} from '../public/space/oak-heartwood.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {buildHeartwood} from '../public/space/oak-heartwood.ts';
import {nicheDetails, rootDoor, branchCarving, hollowDoor} from '../public/space/oak-details.ts';
import {sheet, tube, toThree} from '../public/space/geometry.ts';
import {niches, spiralHeight, spiralPoint} from '../shared/oak-heartwood.ts';
import {OAK_PANES} from '../shared/window-views.ts';

// Exercise the recipes independently of the room integration, including older
// callers that provide neither bare nor animated. Use the contract's actual
// pivot conversion so rotations are checked in world space.
function recipe<Frame = HeartFrame>(t: import('node:test').TestContext, build: (kit: OakKit<Frame> & Pick<OakTools, 'face'>) => void, {bare = undefined, animated=false}: {bare?:boolean; animated?:boolean}={}) {
  const scene=new THREE.Scene(), updates: ((frame: Frame) => void)[]=[], rods: number[][][]=[];
  const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  const lit=(geometry: THREE.BufferGeometry,colour: readonly number[] | null,name: string='joinery')=>{
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name=name;
    scene.add(mesh);
    return mesh;
  };
  const kit: OakKit<Frame> & Pick<OakTools, 'face'>={THREE,lit,bare,animated: undefined,
    rod(points: number[][],colour: readonly number[],name: string,sides?: number) {
      rods.push(points);
      return lit(tube(THREE,points,{sides}),colour,name);
    },
    box(x: number,y: number,z: number,w: number,d: number,h: number,colour: readonly number[],name: string) {
      return lit(new THREE.BoxGeometry(w,h,d).translate(...toThree([x,y,z])),colour,name);
    },
    face(origin: readonly number[],u: readonly number[],v: readonly number[],outward: readonly number[],colour: readonly number[],name: string) {
      return lit(sheet(THREE,(s,t)=>origin.map((p,i)=>p+s*u[i]+t*v[i]),{outward}),colour,name);
    },
  };
  if(animated) kit.animated=(g,colour,name,pivot,update)=>{
    const p=toThree(pivot);
    g.translate(-p[0], -p[1], -p[2]);
    const mesh=lit(g,colour,name);
    mesh.position.set(...p);
    updates.push(frame=>update(mesh,frame));
  };
  build(kit);
  t.after(()=>{ for(const mesh of scene.children) (mesh as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).geometry.dispose(); material.dispose(); });
  const hit=(p: readonly number[],d: readonly number[],far=30)=>{
    scene.updateMatrixWorld(true);
    return new THREE.Raycaster(new THREE.Vector3(...toThree(p)),
      new THREE.Vector3(...toThree(d)).normalize(),0,far).intersectObjects(scene.children)[0];
  };
  return {scene,updates,rods,hit};
}

function vertices(source: THREE.Object3D) {
  const mesh=meshOf(source);
  mesh.updateMatrixWorld(true);
  const p=mesh.geometry.attributes.position;
  return Array.from({length:p.count},(_,i)=>new THREE.Vector3()
    .fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld));
}
const signature=(mesh: THREE.Object3D)=>createHash('sha256').update(mesh.name)
  .update(new Uint8Array(meshOf(mesh).geometry.attributes.position.array.buffer)).digest('hex');
function additions(furnished: {scene: THREE.Scene},bare: {scene: THREE.Scene}) {
  const existing=new Set(bare.scene.children.map(signature));
  return furnished.scene.children.filter(mesh=>!existing.has(signature(mesh)));
}
const well=(rig: {scene: THREE.Scene})=>rig.scene.children.filter(mesh=>vertices(mesh).every(p=>Math.hypot(p.x,p.z)<.45));

// Same positive-area coplanarity tolerance as oak-overlap.test.js, applied
// here to the moving suspension as well as the static furnished scene there.
function noCoplanarOverlap(meshes: THREE.Object3D[]) {
  const epsilon=.000005, cells=new Map<string, Face[]>();
  const separated=(a: readonly (readonly number[])[],b: readonly (readonly number[])[])=>a.some(([x,y],i)=>{
    const [u,v]=a[(i+1)%3], margin=epsilon*Math.hypot(u-x,v-y);
    return b.every(([s,t])=>(u-x)*(t-y)-(v-y)*(s-x)<=margin);
  });
  for(const source of meshes) {
    const mesh = meshOf(source);
    const points=vertices(mesh), index=mesh.geometry.index;
    for(let i=0;i<(index?.count??points.length);i+=3) {
      const p=[0,1,2].map(j=>points[index?index.getX(i+j):i+j]);
      const normal=THREE.Triangle.getNormal(...p as [THREE.Vector3, THREE.Vector3, THREE.Vector3],new THREE.Vector3());
      if(!normal.lengthSq()) continue;
      const bounds=new THREE.Box3().setFromPoints(p).expandByScalar(epsilon);
      const face={p,normal,d:normal.dot(p[0]),bounds,mesh,i}, seen=new Set();
      const lo=bounds.min.clone().multiplyScalar(10).floor();
      const hi=bounds.max.clone().multiplyScalar(10).floor();
      for(let x=lo.x;x<=hi.x;x++) for(let y=lo.y;y<=hi.y;y++) for(let z=lo.z;z<=hi.z;z++) {
        const key=`${x},${y},${z}`, cell=cells.get(key)??[];
        for(const other of cell) {
          if(seen.has(other)) continue;
          seen.add(other);
          if(!bounds.intersectsBox(other.bounds) ||
            p.some(v=>Math.abs(other.normal.dot(v)-other.d)>epsilon) ||
            other.p.some(v=>Math.abs(normal.dot(v)-face.d)>epsilon)) continue;
          const abs=normal.toArray().map(Math.abs), axis=abs.indexOf(Math.max(...abs));
          const project=(f: Face)=>{
            const xy=f.p.map(v=>[v.getComponent((axis+1)%3),v.getComponent((axis+2)%3)]);
            return f.normal.getComponent(axis)<0?xy.reverse():xy;
          };
          const a=project(face), b=project(other);
          assert.ok(separated(a,b)||separated(b,a),`${mesh.name} ${i/3} overlaps ${other.mesh.name} ${other.i/3}`);
        }
        cell.push(face);
        cells.set(key,cell);
      }
    }
  }
}

test('the suspension stays inside the central well with disjoint room segments',t=>{
  const upper=recipe(t,kit=>buildHeartwood(kit,true));
  const lower=recipe(t,kit=>buildHeartwood(kit,false));
  const upperPieces=well(upper), lowerPieces=well(lower);
  assert.ok(upperPieces.length>=12 && lowerPieces.length>=6);
  const up=upperPieces.flatMap(vertices), down=lowerPieces.flatMap(vertices);
  assert.ok(Math.max(...up.map(p=>Math.hypot(p.x,p.z)))<.40);
  assert.ok(Math.max(...down.map(p=>Math.hypot(p.x,p.z)))<.13);
  assert.ok(Math.abs(Math.min(...up.map(p=>p.y)))<1e-6);
  assert.ok(Math.abs(Math.max(...up.map(p=>p.y))-6.7)<1e-6);
  assert.ok(Math.max(...down.map(p=>p.y))<=-.00499);
  assert.ok(Math.min(...down.map(p=>p.y))>=spiralHeight(72)+.29999);
  // Apart from the 12 mm suspension, all upper ornament is above 1.3 m.
  for(const p of up) if(Math.hypot(p.x,p.z)>.02001) assert.ok(p.y>1.3);
  assert.ok(lowerPieces.some(mesh=>vertices(mesh).some(p=>Math.hypot(p.x,p.z)>.1)));
});

test('the orrery uses one deterministic world-pivot animation and a matching static fallback',t=>{
  const staticRig=recipe(t,kit=>buildHeartwood(kit,true));
  const moving=recipe(t,kit=>buildHeartwood(kit,true),{animated:true});
  assert.equal(moving.updates.length,1);
  const mesh=moving.scene.children.find(m=>m.position.y===3.1);
  assert.ok(mesh);
  const reference=staticRig.scene.children.find(m=>(m as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).geometry.attributes.position.count===(mesh as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).geometry.attributes.position.count);
  assert.ok(reference);
  const original=vertices(reference);
  moving.updates[0]({motionSeconds:0});
  vertices(mesh).forEach((p,i)=>assert.ok(p.distanceTo(original[i])<1e-6));
  for(const seconds of [0,7,47,200,7]) {
    moving.updates[0]({motionSeconds:seconds,calendar:999,wind:1});
    assert.equal(mesh.rotation.y,seconds*.035);
    for(const p of vertices(mesh)) {
      assert.ok(Math.hypot(p.x,p.z)<.40);
      assert.ok(p.y>2.6 && p.y<3.6);
    }
    assert.ok(!moving.hit([.18,-1.24,5.68],[0,1,-4.35],10.5));
  }
  for(const frame of [{},{motionSeconds:NaN},undefined]) {
    moving.updates[0](frame);
    assert.equal(mesh.rotation.y,0);
  }
});

test('bare recipes omit the suspended ornament and every added niche and threshold prop',t=>{
  for(const upper of [true,false]) {
    const bare=recipe(t,kit=>buildHeartwood(kit,upper),{bare:true,animated:true});
    assert.equal(well(bare).length,0);
    assert.equal(bare.updates.length,0);
  }
  for(const niche of niches) {
    const furnished=recipe<OakFrame>(t,kit=>nicheDetails(kit,niche));
    const bare=recipe<OakFrame>(t,kit=>nicheDetails(kit,niche),{bare:true});
    assert.ok(additions(furnished,bare).length>=3,niche.id);
    assert.ok(bare.scene.children.length>0,'preserve existing niche architecture');
  }
  const furnished=recipe<OakFrame>(t,rootDoor), bare=recipe<OakFrame>(t,rootDoor,{bare:true});
  assert.ok(additions(furnished,bare).length>=6);
});

test('furnished and bare wells preserve the diagonal and vertical rays',t=>{
  for(const bare of [false,true]) {
    const rig=recipe(t,kit=>{ buildHeartwood(kit,true); buildHeartwood(kit,false); },{bare});
    assert.ok(!rig.hit([.18,-1.24,5.68],[0,1,-4.35],10.5));
    assert.ok(rig.hit([0,0,5],[0,0,-1],16));
  }
});

test('suspension surfaces remain free of coplanar overlaps as the orrery turns',t=>{
  const rig=recipe(t,kit=>{ buildHeartwood(kit,true); buildHeartwood(kit,false); },{animated:true});
  for(const seconds of [0,7,47]) {
    rig.updates[0]({motionSeconds:seconds});
    noCoplanarOverlap(well(rig));
  }
});

test('niche additions preserve eye lines and the full live window apertures',t=>{
  for(const niche of niches) {
    const {id,step,z}=niche, rig=recipe<OakFrame>(t,kit=>nicheDetails(kit,niche));
    for(const offset of [-.62,0,.62]) {
      assert.ok(!rig.hit([...spiralPoint(step,1.7,offset),z+1.6],
        [...spiralPoint(step,1),0],1.75),id);
    }
    const pane=hasKey(OAK_PANES,id) ? OAK_PANES[id] : undefined;
    if(pane) for(const a of [-.98,-.65,0,.65,.98]) for(const h of [-.98,-.65,0,.65,.98]) {
      assert.ok(!rig.hit([...spiralPoint(step,3,pane.half[0]*a),pane.centre[2]+pane.half[1]*h],
        [...spiralPoint(step,1),0],.92),`${id} aperture ${a}, ${h}`);
    }
    const bare=recipe<OakFrame>(t,kit=>nicheDetails(kit,niche),{bare:true});
    for(const mesh of additions(rig,bare)) for(const p of vertices(mesh)) {
      const angle=step*Math.PI/12;
      const offset=-p.x*Math.cos(angle)-p.z*Math.sin(angle);
      const radius=-p.x*Math.sin(angle)+p.z*Math.cos(angle);
      assert.ok(Math.abs(offset)<.75 && radius<3.9,id);
      if(id==='listening') assert.ok(radius>3.78,'horn protrudes at most 12 cm');
      if(id==='keeper' && p.y>z+1.45) assert.ok(offset>.67,'keys stay against side wall');
    }
  }
});

test('threshold relief stays inside room 31 and beyond the turning-circle floor picks',t=>{
  const furnished=recipe<OakFrame>(t,rootDoor), bare=recipe<OakFrame>(t,rootDoor,{bare:true});
  for(const mesh of furnished.scene.children) for(const p of vertices(mesh)) assert.ok(p.z<=4.70001);
  for(const mesh of additions(furnished,bare)) for(const p of vertices(mesh)) {
    assert.ok(Math.hypot(p.x,-p.z+3.2)>1.3);
    assert.ok(p.z>4.57 && p.z<4.7);
    assert.ok(p.y>spiralHeight(72)+.005 && p.y<spiralHeight(72)+.03);
  }
  for(let i=0;i<24;i++) {
    const [x,y]=spiralPoint(i,1);
    assert.ok(!furnished.hit([x,y-3.2,spiralHeight(72)+2.2],[0,0,-1],2.21));
  }
});

test('the root door retains every Ancient Hollow branch independently of its medallion',t=>{
  const door=recipe<OakFrame>(t,rootDoor);
  const hollow=recipe<OakFrame>(t,kit=>hollowDoor(kit,{id:'20',base:7.32,top:10.56,bounds:[7,14,6.5,11.5]}));
  const carving=recipe(t,kit=>branchCarving(kit,0,0,0));
  const relative=(line: readonly (readonly number[])[])=>JSON.stringify(line.map(([x,,z,r])=>[x-line[0][0],z-line[0][2],r]
    .map(v=>Math.round(v*1e6))));
  for(const rig of [door,hollow]) {
    const lines=new Set(rig.rods.map(relative));
    for(const line of carving.rods) assert.ok(lines.has(relative(line)));
  }
});
