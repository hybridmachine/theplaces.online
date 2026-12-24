import {required} from '../../../shared/guards.ts';
import type {SheetOptions} from '../geometry.ts';
import type {StudyRod, StudyFace, StudyPut, StudyOptions, StudyPaint, Hull, DeckFrame} from './model.ts';
// A local, depth-tested foreground for the walkable ship. Positions are
// [station, port, height], in metres. The Sky Room is drawn independently.
import {BOTTLE_PROFILE, SHIP_DIMS, SHIP_MASTS, SHIP_RECIPE, SHIP_STATIONS, recipeToShip} from '../../../shared/lakeside-ship.ts';
import {shipCell} from '../../../shared/lakeside-ship-art.ts';
import {buildSea} from './ocean.ts';
import {studyMeshes} from './study-archive.ts';
import {rigging} from './rigging.ts';
import {deckHeight} from '../../../shared/ship-plan.ts';
import {sheet, tube, mergeGeometries} from '../geometry.ts';
import {createInteriorLight} from '../interior/light.ts';
import {hash, noise, smoothstep} from '../scene/noise.ts';

const TAU = Math.PI * 2;
const {axis, cork} = SHIP_DIMS;
const profile = BOTTLE_PROFILE.map(([r,x]) => recipeToShip([x,r,0]).slice(0,2));
const edges = SHIP_STATIONS.map(([x,r]) => recipeToShip([x,r*SHIP_RECIPE.deckFraction,0]).slice(0,2));
const mast = SHIP_MASTS[1];
const [mastFoot,mastRadius] = recipeToShip([mast.x0,mast.r0,mast.z0]);
const navy = [.012,.039,.083], teak = [.32,.125,.036], gold = [.92,.47,.104], rope = [.126,.057,.028];
const path = (n: number, f: (t: number) => number[]) => Array.from({length:n+1}, (_,i) => f(i/n));

// The deck and cap follow the same station table. The stern of the bottle
// doubles back on itself, so only interpolate the ascending profile.
function radius(table: readonly (readonly number[])[],s: number) {
  for (let i=1;i<table.length;i++) {
    const [x,r]=table[i-1], [u,v]=table[i];
    if (x<=s && s<=u && u>x) return r+(v-r)*(s-x)/(u-x);
  }
  return 0;
}
const edge = (s: number) => radius(edges,s);

// A repeating plank study, including pitch seams and staggered butt ends.
// Baked in linear space so no network textures are needed at the pedestal.
export function boards(THREE: typeof import('three')) {
  const w=512,h=256,data=new Uint8Array(w*h*4);
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const board=y>>5, end=(x+board*197)%w;
    const grain=Math.sin(y*1.36+Math.sin(TAU*x/w)*2+Math.cos(TAU*x/w*4+board));
    const tone=end<2 || y%32===0 ? 56 : 160+48*hash(board,0,11)+18*grain+25*hash(x,y,17);
    data.set([tone,tone,tone,255],4*(y*w+x));
  }
  const map=new THREE.DataTexture(data,w,h);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.magFilter=THREE.LinearFilter; map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true; map.needsUpdate=true;
  return map;
}

function* railAndMast(THREE: typeof import('three'),face: StudyFace,rod: StudyRod) {
  // Eight raised rays and a brass boss on the inside of the blue bulwark.
  function star(s: number,side: number) {
    for (let i=0;i<16;i++) {
      const ray=(k: number)=>{
        const a=k*TAU/16, r=k%2 ? .042 : k%4 ? .113 : .163;
        const x=s+r*Math.cos(a);
        return [x,side*(edge(x)-.018),.21+r*Math.sin(a)];
      };
      const a=ray(i), b=ray(i+1);
      face((u,v)=>{
        const x=s+v*(a[0]+u*(b[0]-a[0])-s);
        return [x,side*(edge(x)-.018-.044*(1-v)),level(x)+.21+v*(a[2]+u*(b[2]-a[2])-.21)];
      },i%2 ? gold : [.58,.25,.045],'brass',{outward:[0,-side,0]});
    }
  }
  // Insert both ends of each step into the rail profile so its cap
  // follows the walking surface rather than cutting through the deck.
  const stations = [...new Set([0,5.4,5.85,32,32.45,38.5,...edges.map(e=>e[0]).filter(x=>x<38.5)])].sort((a,b)=>a-b);
  const level = (s: number)=>deckHeight('weather',s);
  // The taffrail and side caps terminate inside a common turned post.
  const stern=edge(0), inset=.098;
  for (const side of [-1,1]) {
    const post=(z: number,r: number)=>[0,side*stern,level(0)+z,r];
    rod([post(.34,.128),post(.86,.113),post(.92,.148),post(1.075,.148)],navy,'paint',12);
    rod([post(1.075,.148),post(1.107,.118),post(1.126,0)],gold,'brass',12);
    for (let i=1;i<stations.length;i++) {
      const a=stations[i-1], b=stations[i], h=level((a+b)/2);
      face((u,v)=>{const s=a+u*(b-a);return [s,side*edge(s),h-.12+.54*v];},
        navy,'paint',{outward:[0,-side,0]});
    }
    const rim=(z: number,r: number,color: number[],finish?: string)=>rod(stations.flatMap(x=>{
      if(x===0 && z===.98) x=inset;
      const lo=level(x-.001),hi=level(x+.001);
      const top=(t: number)=>[t,side*edge(t),level(t)+z,r];
      return lo!==hi ? [top(x-.16),top(x+.16)] : [top(x)];
    }),color,finish);
    rim(.045,.049,teak);rim(.39,.034,gold,'brass');rim(.98,.093,teak);rim(.9,.026,gold,'brass');
    for (let s=1;s<38.5;s+=2) {
      const p=side*edge(s), h=level(s);
      rod([[s,p,h-.03,.099],[s,p,h+.96,.071],[s,p,h+1.04,.01]],navy,'paint');
      rod([[s,p,h+.81,.093],[s,p,h+.88,.093]],gold,'brass');
      star(s+1,side);
      yield;
    }
  }
  face((u,v)=>[0,stern*(2*u-1),level(0)+.42*v],navy,'paint',{outward:[1,0,0]});
  rod([[0,-stern+inset,level(0)+.98,.093],[0,stern-inset,level(0)+.98,.093]],teak);
  for (const m of SHIP_MASTS) if (m!==mast) {
    const [s,r]=recipeToShip([m.x0,m.r0,m.z0]), [x,q,z]=recipeToShip([m.xTop,m.r1,m.zTop]);
    rod([[s,0,-.06,r],[x,0,z,q]],teak,'wood',18);
    for(const y of [.16,1.52,4,8]) {
      const band=(t: number)=>[s+(x-s)*t/z,0,t,r+(q-r)*t/z+.025];
      rod([band(y),band(y+.12)],navy,'paint',18);
      rod([band(y+.12),band(y+.15)],gold,'brass',18);
    }
  }
  const [tip,rt,h]=recipeToShip([mast.xTop,mast.r1,mast.zTop]);
  const trunk=(t: number)=>[mastFoot+(tip-mastFoot)*t/h,0,t,mastRadius+(rt-mastRadius)*t/h];
  rod([trunk(-.1),trunk(h),[tip,0,h+.1,.002]],teak,'wood',20);
  for (const z of [0,.23,1.6,3.8,8,12]) {
    const band=(t: number)=>{const p=trunk(t);p[3]+=.054;return p;};
    rod([band(z),band(z+.11)],navy,'paint',20);
    rod([band(z+.11),band(z+.135)],gold,'brass',20);
  }
  // The forked scar in the weathered, aft-facing side of the mast.
  const scar=(z: number,a: number)=>{
    const [x,,,r]=trunk(z);
    return [x-(r-.006)*Math.cos(a),(r-.006)*Math.sin(a),z,.023];
  };
  rod([scar(.31,.1),scar(.74,.25),scar(.94,.15),scar(1.2,.26),scar(1.48,.12),
    scar(1.78,.08),scar(2,-.11),scar(2.33,-.04),scar(2.85,-.35),scar(3.38,-.49)], [.067,.025,.008],'paint');
  rod([scar(1.2,.26),scar(1.11,.42),scar(.72,.55)], [.067,.025,.008],'paint');
  for (const side of [-1,1]) for (const x of [15,16,21,22]) {
    const p=side*(edge(x)+1);
    // Project the channels beyond the rail. The deadeyes terminate in
    // iron chains fastened to the topsides, clear of the walking radius.
    for(const d of [-.23,.23]) {
      rod([[x+d,side*edge(x+d),.29,.083],[x+d,p,.45,.084]],teak,'wood',6);
      rod([[x+d,p,.45,.027],[x+d,side*edge(x+d),-.59,.027]],navy,'paint',6);
    }
    rod([[x-.29,p,.45,.093],[x+.29,p,.45,.093]],teak,'wood',7);
    for(const d of [-.055,.055]) rod([[x+d,p,.45,.019],[x+d,p,.98,.019]],rope,'paint',5);
    rod([[x,p-side*.077,.682,.123],[x,p+side*.077,.682,.123]],teak,'wood',8);
    const stay=(z: number,r: number)=>{
      const u=(z-.98)/(12-.98);
      return [x+(trunk(12)[0]-x)*u,p+(side*.45-p)*u,z,r];
    };
    rod([stay(.98,.037),stay(12,.026)],rope,'paint');
    rod([stay(.98,.091),stay(1.16,.068),stay(1.42,.058),stay(1.48,.033)],navy,'paint');
    for(const z of [1.1,1.18,1.39]) rod([stay(z,.077),stay(z+.03,.077)],gold,'brass');
  }
  // Wrapped collars and fan stays on the fore and mizzen masts.
  for(const m of SHIP_MASTS) {
    const [x,r]=recipeToShip([m.x0,m.r0,m.z0]);
    const [tip,r1,h]=recipeToShip([m.xTop,m.r1,m.zTop]);
    const pos=(t: number)=>x+(tip-x)*(t+.06)/(h+.06);
    for(const y of [1.03,2.38]){
      rod(path(28,t=>{
        const a=t*TAU*2.75,k=y+t*.143,R=r+(r1-r)*(k+.06)/(h+.06)+.013;
        return [pos(k)+R*Math.cos(a),R*Math.sin(a),k,.032];
      }),[.46,.28,.125],'paint',5);
    }
    if(m===mast) continue;
    for(const side of [-1,1]) for(const dx of [-1.44,-.47,.47,1.44]){
      const s=x+dx,p=side*(edge(s)+.023);
      const base=level(s)+.95;
      const stay=(t: number)=>[s+(pos(10)-s)*t,p+(side*r*.62-p)*t,base+(10-base)*t,.026];
      rod([stay(0),stay(1)],rope,'paint',5);
      rod([[s,p,base-.25,.063],[s,p,base+.138,.059]],teak,'wood',7);
      rod([[s,p,base+.035,.074],[s,p,base+.102,.074]],gold,'brass',6);
    }
  }
  // Above the swallow, two cheeks at the walking stop carry the visible
  // outer bowsprit. Keep the inboard spar under the visitor's netted walk.
  const [,heel,jibTip]=SHIP_RECIPE.bowsprit.map(recipeToShip);
  const spar=(x: number,r: number)=>[x,0,heel[2]+(jibTip[2]-heel[2])*(x-heel[0])/(jibTip[0]-heel[0]),r];
  rod([spar(43.24,.002),spar(43.29,.132),spar(45,.132),spar(jibTip[0],.068),spar(jibTip[0]+.02,.002)],teak,'wood',12);
  for(const side of [-1,1]) {
    rod([[43,side*.75,1.36,.046],spar(43.57,.045)],navy,'paint',8);
    rod([[43,side*.75,.53,.026],spar(45,.021)],rope,'paint',6);
  }
  for(const x of [43.47,44.94,50.96]) {
    const r=x>45?.096:.149;
    rod([spar(x,r),spar(x+.092,r)],gold,'brass',12);
  }
  // One continuous red line with a double turn, crossing tails and a brass
  // pull. Wind the strands around a carried frame at a constant pitch.
  yield;
  const knot=17.8, rail=-edge(knot);
  const turns=path(32,t=>[-.21+.42*t,.147*Math.cos(2*TAU*t),.147*Math.sin(2*TAU*t)]);
  const curve=new THREE.CatmullRomCurve3([
    [-.29,.24,-.42],[-.19,.26,-.31],[.04,.28,-.21],[-.13,.19,-.14], ...turns,
    [.17,.185,.127],[.025,.224,.037],[.006,.18,-.18],[.042,.25,-.36],[.056,.28,-.61]
  ].map(([x,p,z])=>new THREE.Vector3(knot+x,rail+p,.98+z)));
  const n=170, length=curve.getLength(), frame=curve.computeFrenetFrames(n);
  for (let i=0;i<3;i++) {
    const strand=[];
    for (let j=0;j<=n;j++) {
      const t=j/n, a=TAU*(4.3*length*t+i/3);
      const v=curve.getPointAt(t).addScaledVector(frame.normals[j],.026*Math.sin(a))
        .addScaledVector(frame.binormals[j],.026*Math.cos(a));
      strand.push([v.x,v.y,v.z,.035]);
    }
    rod(strand,[.47+i*.074,.01+i*.007,.009],'paint',7);
  }
  const [x,p,z]=curve.getPointAt(1).toArray();
  rod([[x,p,z+.05,.058],[x,p,z,.078],[x,p,z-.06,.078],[x,p,z-.095,.017]],gold,'brass',16);
  rod(path(24,t=>[x+.105*Math.cos(t*TAU),p,z-.165+.105*Math.sin(t*TAU),.027]),gold,'brass');
}

function* bottle(THREE: typeof import('three'),put: StudyPut,face: StudyFace,rod: StudyRod) {
  // Join each pair of profile rings individually so the inward normals
  // follow the returning punt. Keep the rolled lip behind the cork.
  for(let i=1;i<profile.length;i++) {
    const [x,r]=profile[i-1], [y,q]=profile[i];
    const pane=sheet(THREE,(u,v)=>{
      const a=u*TAU,d=r+(q-r)*v;
      return [x+(y-x)*v,d*Math.cos(a),axis+d*Math.sin(a)];
    },{ns:96,nt:Math.max(2,Math.ceil(Math.abs(y-x)/2)),
      outward:([,p,z]: readonly number[])=>[q-r,-p*(y-x),-(z-axis)*(y-x)]});
    // Vertex alpha deepens at either end, with a band of light caught
    // through the thicker glass. A single layer avoids a seam in the room.
    const pos=pane.attributes.position;
    const rgba=new THREE.BufferAttribute(new Float32Array(pos.count*4),4);
    for(let k=0;k<pos.count;k++) {
      const s=pos.getX(k), far=Math.min(s-profile[4][0],profile[6][0]-s);
      const thickness=1-smoothstep(-2,6,far);
      const shine=.55+.45*Math.sin(.85*s-.06*pos.getZ(k)+.04*pos.getY(k));
      rgba.setXYZW(k,.02+.28*shine,.19+.62*shine,.23+.64*shine,.16+.82*thickness);
    }
    pane.setAttribute('color',rgba);
    put(pane,null,'glass');
    yield;
  }
  // A few thin interrupted streaks describe the curve of the glass even at
  // the lowest tier. Keep the middle transparent for the real room.
  for(const [x,start,end] of [[-8,.3,2.7],[1,.06,1.36],[34,1.8,3.5],[45,-.45,2.75],[51,1.6,3.6],[57,.3,3],[63,1,3.9],[67,-2.7,.45]]) {
    for(const offset of [0,.35]) rod(path(42,t=>{
      const a=start+(end-start)*(t+offset*.58),s=x+offset+.38*Math.sin(3*a);
      const d=radius(profile,s)-.12;
      return [s,d*Math.cos(a),axis+d*Math.sin(a),.003+(offset ? .025 : .087)*Math.sin(t*Math.PI)];
    }),[1.25,1.43,1.5],'glint',5);
  }
  // Crescent bubble over the mast, plus smaller inclusions around the shoulder.
  for(const [x,a,size] of [[19,1.92,.72],[20,1.91,.12],[10,2.95,.22],[10.54,2.927,.075],[32,3,.18],[33,3.02,.086],[43,.45,.17],[46,2.77,.23]]) {
    rod(path(32,t=>{
      const u=x+size*Math.cos(t*TAU),d=radius(profile,u)-.07;
      const theta=a+size*Math.sin(t*TAU)/d;
      return [u,d*Math.cos(theta),axis+d*Math.sin(theta),size*(.04+.09*Math.sin(t*Math.PI)**4)];
    }),[.88,1,1],'glint',6);
  }
  const ring=(r: number,thick: number,x: number,color: number[])=>rod(path(72,t=>[x,r*Math.cos(TAU*t),axis+r*Math.sin(TAU*t),thick]),color,'paint');
  const r=recipeToShip([0,SHIP_RECIPE.corkRadius,0])[1];
  ring(r+.48,.64,cork+.23,[.39,.014,.012]);
  face((u,v)=>[cork,r*v*Math.cos(u*TAU),axis+r*v*Math.sin(u*TAU)],([,p,z])=>{
    const tint=(.57+.48*noise(p*3,z*3,52)-.48*Number(noise(p*9,z*13,4)>.78))*
      (1-.52*smoothstep(.66,1,Math.hypot(p,z-axis)/r));
    return [.74*tint,.42*tint,.2*tint];
  },'paint',{ns:120,nt:39,outward:[-1,0,0]});
}

function* makeParts(THREE: typeof import('three'),hullHalfWidth: Hull) {
  const parts=new Map<string, import('three').BufferGeometry[]>();
  function put(g: import('three').BufferGeometry,tint: StudyPaint,finish='wood') {
    if(!parts.has(finish)) parts.set(finish,[]);
    if(Array.isArray(tint)) {
      const {color}=g.attributes;
      for(let i=0;i<color.count;i++) color.setXYZ(i,tint[0],tint[1],tint[2]);
    }
    required(parts.get(finish),finish).push(g);
  }
  const face=(f: (u: number, v: number) => number[],tint: StudyPaint,finish: string,opt: SheetOptions)=>{
    const g=sheet(THREE,f,{...opt,colour:typeof tint==='function' ? tint : undefined});
    if(finish==='linen'){
      const {ns=1,nt=1}=opt;
      for(let j=0;j<=nt;j++) for(let i=0;i<=ns;i++)
        { const [u,v]=shipCell('sail',i/ns,1-j/nt); g.attributes.uv.setXY(j*(ns+1)+i,u,v); }
    }
    put(g,tint,finish);
    return g;
  };
  const rod=(pts: readonly (readonly number[])[],tint: StudyPaint,finish='wood',sides=10)=>{
    const g=tube(THREE,pts,{sides,tile:3});
    // Align the grain with each timber and crop out the deck's pitch seams.
    if(finish==='wood') {
      const uv=g.attributes.uv;
      for(let i=0;i<uv.count;i++) uv.setXY(i,.03+uv.getY(i)*.061,.008+uv.getX(i)*.064);
    }
    put(g,tint,finish);
    return g;
  };
  yield* railAndMast(THREE,face,rod);
  yield* bottle(THREE,put,face,rod);
  yield;
  const waves=yield* buildSea(THREE,hullHalfWidth);
  put(waves.geometry,null,'water');
  const rig=yield* rigging(face,rod);
  return {parts,rig,waves};
}

// Immutable attributes can point straight into the worker's template.
// Copy only those edited by a visitor's trim or by the water simulation.
// The draw-range selector already owns its own mutable index buffer.
function* readParts(THREE: typeof import('three'),hullHalfWidth: Hull,buffers: ArrayBuffer) {
  const parts=new Map<string, import('three').BufferGeometry[]>();
  let waves;
  for(const {finish,index,position,normal,color,uv,bounds} of studyMeshes(buffers)) {
    const water=finish==='water', moves=water || ['paint','wood','linen'].includes(finish);
    const g=new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(index,1));
    if(bounds[3]>0) g.boundingSphere=new THREE.Sphere(new THREE.Vector3().fromArray(bounds),bounds[3]);
    g.setAttribute('position',new THREE.BufferAttribute(moves?position.slice():position,3));
    g.setAttribute('normal',new THREE.BufferAttribute(water || finish==='linen'?normal.slice():normal,3));
    g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    if(water) waves=yield* buildSea(THREE,hullHalfWidth,g);
    else g.setAttribute('color',new THREE.BufferAttribute(color,finish==='glass'?4:3));
    parts.set(finish,[g]);
    yield;
  }
  const rig=yield* rigging();
  return {parts,rig,waves: required(waves, 'water mesh')};
}

export function createShipStudy(...args: Parameters<typeof buildShipStudy>) {
  const build=buildShipStudy(...args);
  let result;
  do result=build.next(); while(!result.done);
  return result.value;
}

export function* buildShipStudy(THREE: typeof import('three'),hullHalfWidth: Hull,{art = undefined,buffers = undefined}: StudyOptions={}) {
  const {parts,waves,rig}=yield* (buffers?readParts(THREE,hullHalfWidth,buffers):makeParts(THREE,hullHalfWidth));
  const scene=new THREE.Scene(), light=createInteriorLight(THREE,{rooms:1}), map=art?.surfaces??boards(THREE);
  const finishes: Record<string, import('../interior/construction.ts').Finish>={
    linen:{side:THREE.DoubleSide,map:art?.fittings??null}, wood:{map,sheen:.13}, paint:{sheen:.11},
    brass:{sheen:.8,gloss:44,metallic:.68},
    glass:{sheen:.65,gloss:94,fresnelAlpha:.52,transparent:true,depthWrite:false,opacity:.36},
    glint:{transparent:true,depthWrite:false,opacity:.61},
    water:{transparent:true,sheen:.73,gloss:38}
  };
  function weight(g: import('three').BufferGeometry) {
    const {position,normal,light}=g.attributes;
    const weights=light.array,n=normal.array;
    for(let i=0;i<position.count;i++) {
      const facing=.3*n[3*i]+.78*n[3*i+1]+.55*n[3*i+2];
      weights[4*i]=.32+.72*Math.max(0,facing);
      weights[4*i+1]=.14+.22*Math.max(0,n[3*i+1]);
    }
    light.needsUpdate=true;
  }
  let linen: import('three').BufferGeometry | undefined;
  function lit(g: import('three').BufferGeometry) {
    const {position}=g.attributes;
    g.setAttribute('light',new THREE.BufferAttribute(new Float32Array(4*position.count),4));
    weight(g);
    g.setAttribute('spill',new THREE.BufferAttribute(new Float32Array(2*position.count),2));
    return g;
  }
  let flat=false,complete=false;
  function dispose() {
    for(const mesh of scene.children) {
      if (!(mesh instanceof THREE.Mesh)) continue;
      mesh.geometry.dispose();
      if(flat) mesh.material.dispose();
    }
    scene.clear();
    light.dispose();
    if(!art?.surfaces) map.dispose();
  }
  try {
    for(const [finish,list] of parts) {
      const geometry=list.length===1 ? list[0] : mergeGeometries(THREE,list);
      if(list.length>1) for(const part of list) part.dispose();
      const mesh=new THREE.Mesh(lit(geometry),light.material(finishes[finish]));
      mesh.name='ship-'+finish;
      scene.add(mesh);
      yield;
      rig.bind(finish,geometry);
      if(finish==='linen') linen=geometry;
      yield;
    }
    complete=true;
  } finally {
    if(!complete) dispose();
  }
  return {scene,get lit(){return !flat;},
    update(frame: DeckFrame={}) {
      const {calendar={},weather={},variant='final'}=frame;
      for(const m of scene.children) if(m.name==='ship-glint'||m.name==='ship-glass') m.visible=variant==='final';
      const day=variant==='bare'?.48:(calendar.light??1)*(1-.35*(weather.cloud??0));
      light.set({day:[day,day*.94,day*.86],fill:[.08+.14*day,.12+.15*day,.22+.12*day],lamps:[1-day],fire:0});
      waves.update(frame);
      if(rig.update(frame) && !flat && linen) {
        // A turning sail reveals a different face to the painted light.
        linen.computeVertexNormals();
        weight(linen);
      }
    },
    fallBack() {
      if(flat) return;
      flat=true;
      for(const mesh of scene.children) {
      if (!(mesh instanceof THREE.Mesh)) continue;
        const {transparent,opacity,depthWrite,map,side}=mesh.material;
        mesh.material=new THREE.MeshBasicMaterial({vertexColors:true,transparent,opacity,depthWrite,map,side});
      }
      light.dispose();
    },
    dispose
  };
}
