import type {SurfaceFace} from './mesh-overlap.ts';
// Offline geometry review. No server, browser or visibility culling required.
// Report the two triangles and a walking eye from which to inspect each seam.
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {createDecks,hullHalfWidth} from '../public/space/ship/decks.ts';
import {createChessBox} from '../public/space/ship/chess-box.ts';
import {createShipStudy} from '../public/space/ship/study.ts';
import {toThree} from '../public/space/geometry.ts';
import {FLIGHTS} from '../shared/ship-plan.ts';
import {TRIM} from '../shared/ship-rig.ts';
import {stopDepth} from '../shared/ship-sounding.ts';
import {shipEye,validShipPose} from '../shared/ship-walk.ts';
import {scanSurfaces} from './mesh-overlap.ts';

const eyes: THREE.Vector3[]=[];
for(const surface of ['weather','living','hold','lookout',...FLIGHTS.map(f=>f.id)]) {
  for(let s=.25;s<43;s+=.5) for(let p=-4.25;p<=4.25;p+=.5) {
    const pose={surface,position:[s,p],yaw:0,pitch:0};
    if(validShipPose(pose)) eyes.push(new THREE.Vector3(...toThree(shipEye(pose))));
  }
}

// Clip one triangle against the inward half-planes of the other. The mean
// of the resulting polygon's vertices lies in the overlap, off shared edges.
function sample(a: SurfaceFace,b: SurfaceFace) {
  let polygon=a.p;
  for(let i=0;i<3;i++) {
    const start=b.p[i], edge=b.p[(i+1)%3].clone().sub(start).cross(b.normal);
    const distance=(v: THREE.Vector3)=>edge.dot(v)-edge.dot(start);
    polygon=polygon.flatMap((p,j)=>{
      const q=polygon[(j+1)%polygon.length], u=distance(p), v=distance(q);
      const keep=u<=0?[p]:[];
      if(u*v<0) keep.push(p.clone().lerp(q,u/(u-v)));
      return keep;
    });
  }
  if(polygon.length) return polygon.reduce((sum,p)=>sum.add(p),new THREE.Vector3()).divideScalar(polygon.length);
}

// A hidden end cap inside a joint cannot flicker. Follow the line from
// the sample to each nearby eye through the grid used for triangle pairing.
const ray=new THREE.Ray(), hit=new THREE.Vector3();
function clear({cells,cellSize:size}: ReturnType<typeof scanSurfaces>,point: THREE.Vector3,eye: THREE.Vector3,a: SurfaceFace,b: SurfaceFace) {
  const length=eye.distanceTo(point);
  ray.origin.copy(point);
  ray.direction.subVectors(eye,point).normalize();
  if(Math.abs(ray.direction.dot(a.normal))<.01) return false;
  const blocks=(f: SurfaceFace)=>f!==a && f!==b && !Array.isArray(f.mesh.material) && f.mesh.material.depthWrite && ray.intersectsBox(f.bounds) &&
    ray.intersectTriangle(f.p[0],f.p[1],f.p[2],false,hit) && hit.distanceToSquared(point)<length*length;
  const {x,y,z}=ray.direction;
  const first=(i: number,p: number,d: number)=>d===0?Infinity:((i+Number(d>0))*size-p)/d;
  let i=Math.floor(point.x/size), j=Math.floor(point.y/size), k=Math.floor(point.z/size);
  let tx=first(i,point.x,x), ty=first(j,point.y,y), tz=first(k,point.z,z);
  while(true) {
    if(cells.get(i+','+j+','+k)?.some(blocks)) return false;
    const next=Math.min(tx,ty,tz);
    if(next>=length) return true;
    if(next===tx) { i+=Math.sign(x); tx+=size/Math.abs(x); }
    else if(next===ty) { j+=Math.sign(y); ty+=size/Math.abs(y); }
    else { k+=Math.sign(z); tz+=size/Math.abs(z); }
  }
}

const vector=(v: THREE.Vector3)=>[v.x,-v.z,v.y].map(x=>+x.toFixed(6));
const label=(f: SurfaceFace)=>f.mesh.name+' triangle '+f.i/3;
function inspect(root: THREE.Object3D) {
  // At six metres a 24-bit perspective buffer with the ship's 4 cm
  // near plane resolves about 0.05 mm. Also check every exact depth tie.
  const pairs: [SurfaceFace, SurfaceFace][]=[], exposed=[];
  const grid=scanSurfaces(root,m=>m.visible,(a,b)=>pairs.push([a,b]),{depth:.00005,drawRange:true});
  for(const [a,b] of pairs) {
    const point=sample(a,b);
    if(!point) continue;
    const eye=eyes.find(e=>point.distanceToSquared(e)<=36 && clear(grid,point,e,a,b));
    if(eye) exposed.push({faces:[label(a),label(b)],point:vector(point),eye:vector(eye)});
  }
  return {triangles:grid.triangles,exposed};
}

const watch={rain:true,halo:true,secured:true,soundings:true,peel:true};
const poses={
  resting:{},
  open:{helm:1,shutters:[0,0,0,0,0],lamp:1,glass:true,anchor:1,trim:TRIM.max,
    leaf:1,cup:true,filled:true,pour:1,tray:1,drawer:1,chart:'night',specimen:'water',specimenLamp:true,
    modelHelm:1,cover:1,star:1,crates:[1,1,1],depth:stopDepth,watch},
  moving:{helm:-1,shutters:[.5,1,.3,0,.8],anchor:.5,trim:TRIM.min,leaf:.5,drawer:1,music:.5,
    pour:.5,chart:'depth',specimen:'thread',modelHelm:-1,cover:.55,star:.5,crates:[.6,.6,.6],depth:19,watch}
};
const decks=createDecks(THREE), study=createShipStudy(THREE,hullHalfWidth);
// Shut, open and resting on a pawn, as it is with a game waiting.
const chess=createChessBox(THREE,{art:null}), boxes={resting:{open:0,waiting:false},open:{open:1,waiting:false},moving:{open:0,waiting:true}};
const root=new THREE.Group().add(decks.scene,study.scene,chess.group);
try {
  for(const name of ['resting','open','moving'] as const) {
    const actions=poses[name];
    const frame={allVisible:true,actions,motionSeconds:name==='moving'?7.3:0};
    decks.update(frame);
    study.update(frame);
    chess.set(boxes[name]);
    const result=inspect(root);
    console.log(JSON.stringify({name,eyes:eyes.length,...result}));
    if(result.exposed.length) process.exitCode=1;
  }
} finally {
  decks.dispose();
  study.dispose();
  chess.dispose();
}
