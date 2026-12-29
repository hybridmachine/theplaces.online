import {required} from '../../shared/guards.ts';
import type {OakKit, OakTools, OakRoom, OakFrame, OakUpdate} from './oak-kit.ts';
import {canopyRooms, crownRose, highBridgeHeight, oakRooms, outdoors} from '../../shared/oak-rooms.ts';
import {cardBatch, sheet, tube, mergeGeometries} from './geometry.ts';
import {walkLantern} from './oak-old-walks.ts';
import {worktop} from './oak-joinery.ts';
import {hash, stream} from './scene/noise.ts';
import {SPACE_ART} from '../../shared/lakeside-space-art.ts';

const timber = [.8,.6,.42], worn = [1.31,1.12,.86], shadow = [.3,.2,.14];
const tau=2*Math.PI, bronze=[1.08,.54,.17], heart=[.44,.21,.086];
const curve=(n: number,f: (u: number) => number[])=>Array.from({length:n+1},(_,i)=>f(i/n));
const gardenPath=required(canopyRooms.find(room=>room.id==='23' && room.connector), 'canopy garden').bounds;
const finite=(value: number)=>Number.isFinite(value)?value:0;

// One moving mesh per material, baked in world coordinates before the kit pivots it.
function movingRods(kit: OakKit,paths: readonly (readonly (readonly number[])[])[],colour: readonly number[],pivot: readonly number[],update: OakUpdate,name='bronze') {
  const parts=paths.map(path=>tube(kit.THREE,path,{sides:8}));
  const g=mergeGeometries(kit.THREE,parts);
  parts.forEach(part=>part.dispose());
  if(kit.animated) kit.animated(g,colour,name,pivot,update);
  else kit.lit(g,colour,name);
}

export function gardenMobile(kit: OakKit,room: OakRoom) {
  if(kit.bare || room.id!=='23' || room.connector) return;
  const [w,e,s,n]=room.bounds, x=(w+e)/2, y=(s+n)/2, z=room.base;
  const pivot=[x,y,z+5.015], metal=[], pods=[];
  // Three cords meet the small dome ring; the lowest pod stays above 3 m.
  for(let i=0;i<3;i++) {
    const a=i*tau/3, u=Math.cos(a), v=Math.sin(a);
    metal.push([[x+.327*u,y+.244*v,z+5.015,.006],[x+.41*u,y+.41*v,z+3.84,.006]]);
    const b=a+.37, px=x+.27*Math.cos(b), py=y+.27*Math.sin(b);
    metal.push([[px,py,z+3.49,.005],[px,py,z+3.23,.005]]);
    pods.push([[px,py,z+3.222,.003],[px,py,z+3.17,.039],
      [px,py,z+3.08,.052],[px,py,z+3.015,.001]]);
  }
  for(const [h,r] of [[3.84,.41],[3.49,.27]])
    metal.push(curve(48,t=>[x+r*Math.cos(t*tau),y+r*Math.sin(t*tau),z+h,.008]));
  for(const side of [-1,1])
    metal.push([[x+side*.41,y,z+3.829,.005],[x+side*.27,y,z+3.501,.005]]);
  const update=(mesh: import('three').Mesh,frame: OakFrame)=>{
    const wind=finite(frame.wind), seconds=finite(frame.motionSeconds);
    mesh.rotation.y=wind*.24+Math.sin(seconds*.31)*(.035+.065*Math.min(1,Math.abs(wind)));
  };
  movingRods(kit,metal,bronze,pivot,update);
  movingRods(kit,pods,heart,pivot,update,'joinery');
}

export function bridgeLanterns(kit: OakKit,room: OakRoom) {
  if(kit.bare || room.id!=='24') return;
  const [w,e,s,n]=room.bounds;
  for(const t of [.2,.5,.8]) for(const side of [-1,1]) {
    const x=w+(e-w)*t, edge=side<0?s:n, y=edge+side*.16, z=highBridgeHeight(x);
    // Begin outside the rope skin and keep even the rolled caps outside the deck.
    kit.rod([[x,edge+side*.058,z+1,.006],[x,y,z+1.085,.006],
      [x,y,z+.923,.006]],bronze,'bronze',6);
    walkLantern(kit,x,y,z+.8,.45);
  }
}

export function crownDetails(kit: OakKit,room: OakRoom) {
  if(kit.bare || room.id!=='28') return;
  const z=room.base, {at:[x,y],radius,bevel,points,star,peak}=crownRose;
  const {turn}=worktop(kit,x,y,z);
  // A single turned bevel stands 2.5 mm above the deck, clear of stair H,
  // and stays pickable as walkable inlaid brass decking.
  turn(0,0,0,[[.0025,0],[.0025,.654],[.005,radius],[.01,radius],[bevel,.652],
    [bevel,.622],[.008,.606],[.008,0]],bronze,'oak-brass-floor',64);
  kit.lit(sheet(kit.THREE,(s,t)=>{
    const i=Math.round(s*16), a=tau*s, r=(i%2?.125:i%4?.41:points)*t;
    return [x+r*Math.sin(a),y+r*Math.cos(a),z+star+(peak-star)*(1-t)];
  },{ns:16}),[1.42,.84,.28],'oak-brass-floor');

  // Suspend the chimes from the underside of the existing southwest bough.
  const pivot=[-13.52,-4.79,z+3.07], paths=[];
  for(let i=-2;i<=2;i++) {
    const a=pivot[0]+i*.065, h=z+2.56+.035*Math.abs(i);
    paths.push([[a,pivot[1],z+3.055,.003],[a,pivot[1],z+2.89,.003]]);
    paths.push([[a,pivot[1],z+2.882,.014],[a,pivot[1],h,.014]]);
  }
  paths.push([[pivot[0]-.158,pivot[1],z+3.065,.007],[pivot[0]+.158,pivot[1],z+3.065,.007]]);
  movingRods(kit,paths,bronze,pivot,(mesh,frame)=>{
    mesh.rotation.z=Math.sin(finite(frame.motionSeconds)*1.43)*.045*
      Math.min(1,Math.abs(finite(frame.wind)));
  });
}

// Shade the bevels within the pickable top itself. Only the projecting
// ends wander, so neighbouring boards still meet along the whole walk.
function weatheredPlank({THREE,lit,face,rod}: Pick<OakTools, 'THREE' | 'lit' | 'face' | 'rod'>,i: number,x: number,step: number,s: number,n: number) {
  const south=s-.044-.072*hash(i,1,24), north=n+.044+.072*hash(i,2,24);
  const edge=[0,.026,.082,.5,.926,.974,1], wear=[.22,.68,1.19,1,1.14,.54,.19];
  const stain=.73+.38*hash(i,3,24);
  const board=sheet(THREE,(u,v)=>{
    const a=x+step*edge[Math.round(u*6)], b=south+(north-south)*edge[Math.round(v*6)];
    return [a,b,highBridgeHeight(a)];
  },{ns:6,nt:6,uvAt:([a,b]: readonly number[])=>[b*.77+i*.31,a*1.3+i*.23]});
  for(let j=0;j<7;j++) for(let k=0;k<7;k++) {
    const v=stain*wear[k]*[.43,.82,.79,1.12,.82,.76,.48][j];
    const moss=(j===0||j===6) && hash(i,j,24)>.55;
    board.attributes.color.setXYZ(j*7+k,moss?.52*v:v,v,moss?.39*v:v);
  }
  lit(board,[.99,.73,.53],'oak-floor');
  const z=highBridgeHeight(x), span=[step,0,highBridgeHeight(x+step)-z];
  face([x,south,z-.095],span,[0,north-south,0],[0,0,-1],shadow);
  for(const side of [-1,1]) {
    const y=side<0?south:north;
    face([x,y,z],span,[0,0,-.095],[0,side,0],heart);
    const u=x+step*.49, b=y-side*.246, h=highBridgeHeight(u);
    rod([[u,b,h-.004,.017],[u,b,h+.005,.014],[u,b,h+.007,.001]],[.18,.136,.086],undefined,5);
  }
}

// A04. Fit the boards crosswise over two stringers, with a bearing where each
// meets a landing. The High Bridge has the walker's fixed sag and no sway.
export function crossing(kit: OakKit & Pick<OakTools, 'face'>, room: OakRoom) {
  const {box,face,rod}=kit;
  const [w,e,s,n] = room.bounds;
  const height = room.id === '24' ? highBridgeHeight : () => room.base;
  const point = (x: number,y: number) => [x,y,height(x)];
  const boards = 64, step = (e-w)/boards;
  for (let i=0; i<boards; i++) {
    const x=w+i*step, z=height(x), dz=height(x+step)-z;
    if(room.id==='24') {
      weatheredPlank(kit,i,x,step,s,n);
      continue;
    }
    const span = [step,0,dz], across = [0,n-s,0];
    face(point(x,s),span,across,[0,0,1],i%2 ? timber : [1,.81,.55],'oak-floor');
    face([x,s,z-.095],span,across,[0,0,-1],shadow);
    for (const y of [s,n]) face(point(x,y),span,[0,0,-.095],[0,y===s?-1:1,0],timber);
  }
  for (const y of [s+.18,n-.18]) {
    rod(Array.from({length:boards+1},(_,i)=>{
      const x=w+i*step;
      return [x,y,height(x)-.135,.069];
    }),shadow);
  }
  for (const x of [w+.08,e-.08]) box(x,(s+n)/2,height(x)-.15,.16,n-s+.12,.22,timber);
}

function bridgeRopes({THREE,lit,rod,box}: Pick<OakKit, 'THREE' | 'lit' | 'rod' | 'box'>,[w,e,s,n]: readonly number[]) {
  // The first coordinate counts turns around the rope, the second
  // follows the line in rope diameters, even around each binding.
  function cord(points: readonly (readonly number[])[],r: number,tint=worn,sides=7) {
    const g=tube(THREE,points.map(p=>[...p,r]),{sides});
    const uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)/(tau*r),uv.getY(i)/(2*r));
    lit(g,tint,'cord');
  }
  for(const y of [s,n]) {
    const side=y===s?-1:1;
    const left=w+.17, right=e-.17;
    for(const [h,r] of [[.18,.03],[1,.049]]) {
      cord(curve(64,t=>{
        const x=left+t*(right-left);
        return [x,y,highBridgeHeight(x)+h];
      }),r,h===1?[1.34,1.01,.59]:timber,10);
    }
    for(let i=1;i<25;i++) {
      const x=left+(right-left)*i/25, z=highBridgeHeight(x);
      cord([[x,y,z+.165],[x,y,z+1]],.021,[1.15,.79,.44]);
      for(const [h,r,turns] of [[.18,.038,1],[1,.056,2]]) {
        const wrap=curve(6*turns,t=>[x+(t-.5)*.031*turns,y+r*Math.cos(t*tau*turns),z+h+r*Math.sin(t*tau*turns)]);
        cord(wrap,.016,[.77,.46,.22],4);
      }
    }
    for(const x of [left,right]) {
      const z=highBridgeHeight(x);
      rod([[-.19,.105],[.17,.111],[.24,.098],[.83,.104],[1.15,.115],[1.21,.1],[1.24,.064],[1.25,.001]]
        .map(([h,r])=>[x,y,z+h,r]),[3.08,2.11,1.34],'bark',12);
      box(x,y-side*.108,z+.77,.088,.022,.28,bronze);
      for(const h of [.66,.86]) rod([[x,y-side*.119,z+h,.017],[x,y-side*.136,z+h,.002]],shadow);
      for(const h of [.18,1]) cord(curve(30,t=>[x+.124*Math.cos(3*tau*t),y+.124*Math.sin(3*tau*t),
        z+h+.148*(t-.5)]),.026,[1.4,.92,.48]);
    }
  }
}

// The garden stands on a rectangular deck. The uprights sit on its rim
// and turn inwards to meet an oval ring above head height. Leave out
// the middle post facing the bridge and keep the southern path open.
function gardenFoot({bounds:[w,e,s,n]}: OakRoom,i: number) {
  const x=(w+e)/2, y=(s+n)/2;
  const foot=i===13 ? Math.atan2(-1,(gardenPath[1]+.15-x)/4) : i*tau/16;
  const scale=1/Math.max(Math.abs(Math.cos(foot)),Math.abs(Math.sin(foot)));
  return {foot,scale,u:x+4*scale*Math.cos(foot),v:y+3*scale*Math.sin(foot)};
}

export function gardenRibs({rod,box}: Pick<OakKit, 'rod' | 'box'>,room: OakRoom) {
  const [w,e,s,n]=room.bounds, x=(w+e)/2,y=(s+n)/2, z=room.base;
  const iron=[.28,.24,.144], brass=[1.49,.82,.29];
  const arch=(a: number,h: number,r: number,scale=1)=>[x+3.94*scale*Math.cos(a),y+2.94*scale*Math.sin(a),z+h,r];
  const bar=(pts: readonly (readonly number[])[],c: readonly number[]=bronze,sides=5)=>rod(pts,c,'bronze',sides);
  const ring=(h: number,r: number,scale: number,c: readonly number[])=>bar(curve(scale<.3?24:48,t=>arch(t*tau,h,r,scale)),c);
  for(let i=0;i<16;i++) {
    const a=i*tau/16;
    bar(curve(14,t=>{
      const u=t*1.49;
      return arch(a,2.79+2.29*Math.sin(u),.038-.012*t,Math.cos(u));
    }),i%2?bronze:iron);
    // The edging continues over the gate even where the upright is absent.
    bar(curve(9,t=>arch(a+t*tau/16,2.73+.32*Math.sin(t*Math.PI),.016,1-.013*Math.sin(t*Math.PI))),brass,5);
    bar([arch(a,2.47,.002),arch(a,2.56,.064),arch(a,2.7,.029)],brass);
    if(!i) continue;
    // Set the southeast post beyond the path rail, then curve back to the regular rib.
    const {foot,scale,u,v}=gardenFoot(room,i);
    const at=(h: number,r: number)=>[u,v,z+h,r];
    bar([at(0,.071),at(.91,.068),at(1.04,.048),at(2.28,.041),
      at(2.36,.065),arch(foot,2.52,.041,scale*.89+.11),arch(a,2.72,.041,scale*.58+.42),arch(a,2.8,.042)],iron,8);
    for(const h of [1.01,2.32]) bar([at(h-.05,.046),at(h,.079),at(h+.03,.071),at(h+.06,.041)],brass);
    for(const sign of [-1,1]) {
      bar(curve(6,t=>arch(foot+sign*t*t*tau/32,2.29+.39*Math.sin(1.57*t),.022,1+(scale*1.017-1)*(1-t)**2)),bronze,6);
    }
  }
  for(const [h,r,scale,c] of [[2.68,.039,1,iron],[2.795,.058,1,brass],[3.95,.021,.86,bronze],
    [4.98,.025,.29,bronze],[5.08,.054,.083,brass],[5.27,.034,.083,iron]] as const) ring(h,r,scale,c);
  for(let i=0;i<8;i++) {
    const a=i*tau/8;
    bar([arch(a,5.08,.021,.083),arch(a,5.29,.023,.083),arch(a,5.5,.018,0)],iron);
  }
  bar([[x,y,z+5.44,.036],[x,y,z+5.56,.102],[x,y,z+5.8,.002]],brass,10);
  // One high arch between the gateposts, clear of the end ropes.
  for(const h of [0,.096]) bar(curve(20,t=>[e,y+1.24*Math.cos(t*Math.PI),z+2.14+(.59+h)*Math.sin(t*Math.PI),h?.028:.046]),h?iron:brass);
  for(const sign of [-1,1]) {
    const v=y+sign*1.24;
    box(e,v,z+.49,.15,.15,.98,heart);
    bar([[e,v,z+.97,.114],[e,v,z+1.04,.126],[e,v,z+1.14,.04]],brass);
    bar(curve(12,t=>[e,y+sign*(1.24+1.76*t),z+1.89+.57*Math.sin(t*Math.PI),.028]),bronze);
    for(const offset of [1.65,2.13,2.57]) {
      const h=z+1.89+.57*Math.sin((offset-1.24)*Math.PI/1.76);
      bar([[e,y+sign*offset,z+.96,.02],[e,y+sign*offset,h,.02]],iron,5);
    }
  }
}

// Give each deck its own deterministic limbs. They can be built in
// either order depending on the visitor's route up from the hall.
function boughs({THREE,lit,rod}: Pick<OakKit, 'THREE' | 'lit' | 'rod'>,painted: boolean,seed: number) {
  const cards=painted && cardBatch(), random=stream(seed,24);
  const cells=SPACE_ART.cards.cells.oak;
  let sprayIndex=0;
  const spray=([x,y,z]: readonly number[],size: number,band='high')=>{
    // Keep each cluster on its own sequence. Trimming the number of
    // cards cannot change the next branch's angle or reach.
    const draw=stream(seed+sprayIndex++,27);
    for(let j=0;j<(band==='south'?6:5);j++) {
      const a=draw()*tau, u=Math.cos(a),v=Math.sin(a), r=size*(.43+.58*draw());
      const tilt=.32+draw()*1.13, k=r*Math.cos(tilt), h=r*Math.sin(tilt);
      const reach=.47*size*draw(), tone=.72+.66*draw();
      const p=[x+reach*u,y+reach*v,z+(draw()-.5)*size*.74];
      if(band==='west') p[0]=Math.min(p[0],-15.34-Math.abs(v*r)-Math.abs(u*k));
      else if(band==='crown') p[2]=Math.max(p[2],16.21+h);
      else if(band==='north') p[1]=Math.max(p[1],(p[0]<-6.8?12.24:11.24)+Math.abs(u*r)+Math.abs(v*k));
      else if(band==='south') {
        p[1]=Math.min(7.96-Math.abs(u*r)-Math.abs(v*k),p[1]);
        p[0]=Math.min(6.8-Math.abs(v*r)-Math.abs(u*k),p[0]);
        p[2]=Math.max(p[2],10.24+h);
      } else {
        p[2]=Math.max(p[2],13.07+h);
        if(p[0]<-3 && Math.abs(p[1]-9)<3.15)
          p[1]=9+(p[1]<9 ? -3.15 : 3.15);
      }
      const cell=cells[Math.floor(draw()*cells.length)];
      if(cards) cards.add(p,[-v*r,u*r,0],[u*k,v*k,h],cell,
        [.27*tone,.43*tone,.28*tone],[.84*tone,1.04*tone,.49*tone],[0,0,1],!!(j%2),
        {kind:'oak',random:a/tau,scale:3*r});
      else rod([[x,y,z,.014],[...p,.15*r],[p[0]-v*r,p[1]+u*r,p[2]+.21*r,.004]],
        [.32,.62,.12],'leaves',4);
    }
  };
  function branch(points: readonly (readonly number[])[]) {
    const wood=new THREE.CatmullRomCurve3(points.map(([x,y,z])=>new THREE.Vector3(x,y,z)));
    rod(curve((points.length-1)*4,t=>{
      const j=t*(points.length-1),i=Math.min(Math.floor(j),points.length-2);
      const r=points[i][3]+(j-i)*(points[i+1][3]-points[i][3]);
      return [...wood.getPoint(t).toArray(),r*(1+.087*Math.sin(33*t))];
    }),[2.76,1.92,1.08],'bark',10);
  }
  function limb(points: readonly (readonly number[])[],band='high',firstTwig=2) {
    branch(points);
    for(let i=firstTwig;i<points.length;i++) {
      const [x,y,z,r]=points[i];
      for(const side of [-1,1]) {
        const a=side*1.14+i*.81+random()*.9, reach=1.28+random()*1.54;
        const twig=curve(5,t=>{
          const u=x+t*reach*Math.cos(a)+.28*Math.sin(t*4);
          let v=y+t*reach*Math.sin(a);
          if(band==='north') v=Math.max(11.42,v);
          else if(band!=='crown' && x<-3) v=y<9?Math.min(6.3,v):Math.max(11.7,v);
          return [u,v,z+t*(.36+Math.sin(i+a)*.37)+.26*Math.sin(t*5),.42*r*(1-t)+.015];
        });
        rod(twig,[2.11,1.53,.88],'bark',6);
        spray(twig[3],band==='north'?.78:1.09,band);
        spray(twig[5],band==='north'?1:1.36,band);
      }
    }
  }
  return {branch,limb,spray,finish() {
    if(cards) lit(cards.geometry(THREE),null,'oak-sprays');
  }};
}

export function bridgeBoughs(kit: OakKit,painted: boolean) {
  const {rod}=kit;
  const {branch,limb,spray,finish}=boughs(kit,painted,725);
  limb([[-.69,.1,15.18,.38],[.78,2.58,15.32,.49],[1.6,5,14.84,.42],
    [1.23,6.59,14.02,.35],[.14,8.07,13.84,.27],[-.34,9.74,14.41,.19],
    [-1.84,11.54,14.36,.13],[-3.87,12.8,13.8,.034]]);
  limb([[1.25,6.52,14.1,.27],[2.68,7.03,14.58,.24],[4.56,6.94,14.12,.21],
    [6.02,8.44,14.37,.149],[7.75,8.92,14.14,.071],[9.7,10.16,13.65,.038]]);
  limb([[-.69,.12,15.25,.45],[-2.8,2.56,15.35,.51],[-4.17,4.57,14.89,.41],
    [-6.48,5.74,14.31,.33],[-7.54,6.12,14.63,.29],[-8.58,6.14,15.4,.183],
    [-10.1,6.54,16.42,.098],[-12.85,6.19,16.8,.033]]);
  rod([[-15.66,11.25,10.08,.42],[-14.98,11.65,10.03,.42],[-14.62,12.49,10.05,.37]],
    [2.28,1.69,.95],'bark',9);
  limb([[-14.62,12.49,10.05,.4],[-13.3,12.75,11.3,.44],[-11.15,13.34,13.08,.32],
    [-8.6,13.78,13.35,.28],[-6.33,13.01,14.06,.19],[-4.57,13.8,13.5,.086]]);
  limb([[-13.3,12.75,11.3,.29],[-11.42,13.86,11.07,.31],[-9,13.22,11.34,.26],
    [-6.7,12.47,10.48,.21],[-4.25,12.52,10.33,.14],[-2.4,12.88,11.11,.065]],'north');
  limb([[-6.7,12.47,10.48,.14],[-4.6,12.65,9.71,.17],[-1.85,12.63,9.4,.127],
    [.5,12.8,9.61,.12],[1.7,13.13,10.04,.079],[3.1,13.6,10.47,.03]],'north');
  // Fork down through the space between the gallery eaves and the
  // crossing. The ray to Lantern Walk passes west of this branch.
  const south=[[1.23,6.59,14.02,.31],[2.02,6.9,13.51,.27],[2.45,7.16,12.65,.22],
    [3.18,7.25,11.63,.18],[4.6,7.19,11.26,.13],[5.69,7.23,11.7,.07],[6.35,7.16,12.55,.017]];
  branch(south);
  for(let i=1;i<south.length;i++) {
    const [x,y,z]=south[i];
    const twig=[[x,y,z,.066],[x-.38,y-.31,z-.28,.041],[x-1.13,y-.37,z-.17,.013]];
    rod(twig,[2.11,1.53,.88],'bark',6);
    spray(twig[1],.84,'south');
    spray(twig[2],.92,'south');
  }
  finish();
}

// Behind the bench the tree rises outside the west rail, leaving both
// the deck and the Observatory passage underneath clear in bare mode.
export function crownBoughs(kit: OakKit,painted: boolean) {
  const {limb,branch,spray,finish}=boughs(kit,painted,828);
  limb([[-14.89,-2.4,13.43,.29],[-15.48,-2.29,13.74,.4],
    [-15.46,-2.01,14.57,.36],[-15.66,-2.36,15.29,.35],[-15.47,-2.39,15.98,.27],
    [-15.81,-2.1,16.81,.193],[-15.26,-1.94,17.73,.154],
    [-14.27,-1.28,17.94,.089],[-13.18,-1.81,18.34,.023]],'crown',5);
  limb([[-15.53,-2.26,15.03,.28],[-15.72,-1.55,15.69,.29],[-15.62,-.49,16.13,.212],
    [-14.84,.63,16.74,.15],[-13.35,1.26,17.31,.103],[-11.92,.86,17.52,.026]],'crown');
  limb([[-15.54,-2.38,15.58,.3],[-15.62,-3.43,16.41,.248],[-14.94,-4.35,16.71,.19],
    [-13.52,-4.79,17.01,.124],[-12.18,-4.41,17.33,.034]],'crown');
  for(const path of [
    [[-15.54,-2.22,14.82,.22],[-16.04,-3.24,15.36,.17],[-16.44,-4.23,15.21,.105],
      [-16.3,-4.81,15.65,.053],[-16.63,-5.38,15.83,.02]],
    [[-15.59,-2.22,15.12,.17],[-16.71,-.49,15.43,.151],[-16.85,.26,15.19,.12],
      [-16.34,1.43,15.28,.067],[-16.76,2.24,15.89,.021]]
  ]) {
    branch(path);
    for(const [x,y,z] of path.slice(2)) {
      const tip=[x-.45,y+.27,z+.49];
      kit.rod([[x,y,z,.044],[...tip,.007]],timber,'bark',5);
      spray(tip,.87,'west');
      spray([x,y,z],1.01,'west');
    }
  }
  finish();
}

function crownGuard({rod}: Pick<OakKit, 'rod'>,{bounds:[w,e,s,n],base:z}: OakRoom) {
  // Set the east handrail just inboard so it sits below the cottage
  // roof when looking down. Leave clearance for the near plane.
  const corners=[[w,s],[e-.055,s],[e-.055,n],[w,n]];
  for(const [i,[x,y]] of corners.entries()) {
    const [u,v]=corners[(i+1)%4];
    const at=(t: number,h: number,r: number)=>[x+(u-x)*t,y+(v-y)*t,z+h,r];
    for(const [h,r,c] of [[.16,.036,timber],[.935,.025,heart],[1,.044,worn]] as const)
      rod([at(.004,h,r),at(.996,h,r)],c,undefined,10);
    for(let j=0;j<24;j++) {
      const post=j%8===0, t=j/24;
      const profile=post?[[0,.067],[.17,.069],[.23,.052],[.82,.047],[.89,.066],[1.04,.06],
        [1.068,.034],[1.086,.051],[1.126,.062],[1.166,.051],[1.183,.03],[1.188,.002]]:
        [[.15,.027],[.27,.022],[.32,.036],[.37,.026],[.69,.016],[.83,.027],[.95,.023]];
      rod(profile.map(([h,r])=>at(t,h,r)),post?timber:worn,undefined,post?9:5);
      if(post) {
        rod([at(t,.87,.063),at(t,.899,.069)],bronze);
        rod([at(t,1.042,.066),at(t,1.057,.049),at(t,1.069,.037)],worn);
      }
    }
  }
}

// Assign shared runs in plan order, independent of the visitor's route.
// The landing owns its joins because it can be seen before the other decks.
interface GuardRun {
  a: number;
  b: number;
  horizontal: boolean;
  fixed: number;
  z: number;
  points: {x: number; y: number; post: boolean}[];
}
const guardRuns = new Map<OakRoom, GuardRun[]>(), posts = new Set<string>();
for (const room of [...oakRooms, ...canopyRooms].filter(outdoors)) {
  if (room.id === '24') continue;
  const runs: GuardRun[] = [];
  const [w,e,s,n] = room.bounds;
  for (const [edge,fixed,start,end,horizontal] of [
    ['west',w,s,n,false], ['east',e,s,n,false], ['north',n,w,e,true], ['south',s,w,e,true]
  ] as const) {
    function rail(a: number,b: number) {
      if (b-a<.005) return;
      for (const other of guardRuns.values()) for (const r of other) {
        if (r.z!==room.base || r.horizontal!==horizontal || r.fixed!==fixed || b<=r.a || a>=r.b) continue;
        rail(a,r.a);
        rail(r.b,b);
        return;
      }
      const count=Math.ceil((b-a)/.64), points=[];
      for (let i=0;i<=count;i++) {
        const u=a+(b-a)*i/count, [x,y]=horizontal?[u,fixed]:[fixed,u];
        const key=[x,y,room.base].map(v=>Math.round(v*1000)).join(',');
        points.push({x,y,post:!posts.has(key)});
        posts.add(key);
      }
      runs.push({a,b,horizontal,fixed,z:room.base,points});
    }
    let cursor=start;
    for (const [u,width,kind] of room[edge] ?? []) {
      if (kind) continue;
      // Meet the path rails at the garden seam without posts inside the opening.
      const gardenSeam=room.id==='23' && horizontal && fixed===gardenPath[3];
      rail(cursor,gardenSeam ? gardenPath[0] : u-width/2);
      cursor=gardenSeam ? gardenPath[1] : u+width/2;
    }
    rail(cursor,end);
  }
  guardRuns.set(room,runs);
}

const garden=required(canopyRooms.find(room=>room.id==='23' && !room.connector), 'canopy garden');
const ribFeet=Array.from({length:15},(_,i)=>gardenFoot(garden,i+1));

function guardUpright({rod}: Pick<OakKit, 'rod'>,x: number,y: number,z: number,post: boolean,low: boolean) {
  const turn=(profile: readonly (readonly number[])[],colour: readonly number[])=>rod(profile.map(([h,r])=>[x,y,z+h,r]),colour,undefined,post?9:5);
  if(!post) {
    // Open ends tuck inside the shoe and under-rail; no horizontal end caps.
    turn([[.16,.023],[.25,.02],[.3,.032],[.36,.024],
      [.69,.015],[.83,.026],[.935,.022]],worn);
    return;
  }
  turn([[0,.057],[.045,.064],[.125,.064],[.165,.05],
    [.21,.042],[.8,.037],[.857,.054],[.87,.06]],timber);
  // Consecutive open rings meet at their edges, without overlapping collars.
  turn([[.87,.06],[.878,.067],[.902,.067],[.914,.056]],bronze);
  if(low) {
    // Shallow caps clear the east gate flowers and the view down from
    // the crossing into the Great Fork.
    turn([[.914,.056],[.982,.055],[1.004,.06],[1.025,.035],[1.036,0]],worn);
  } else {
    turn([[.914,.056],[1.037,.055]],timber);
    turn([[1.037,.055],[1.052,.034],[1.069,.048],
      [1.107,.06],[1.148,.048],[1.173,.026],[1.178,0]],worn);
  }
}

export function guards(kit: OakKit,room: OakRoom) {
  if(room.id==='24') return bridgeRopes(kit,room.bounds);
  if(room.id==='28') return crownGuard(kit,room);
  const {rod}=kit, [w,e,s,n]=room.bounds;
  const clear=(x: number,y: number)=>!(room.id==='23' && ribFeet.some(p=>Math.hypot(x-p.u,y-p.v)<.14)) &&
    !(room.id==='16' && [w,e].some(u=>Math.hypot(x-u,y-(s+n)/2)<.1));
  const upright=(x: number,y: number,z: number,post: boolean)=>{
    if(clear(x,y)) guardUpright(kit,x,y,z,post,room.id==='crossing' ||
      room.id==='23' && Math.abs(x-garden.bounds[1])<1e-6);
  };
  for (const {points,z,a,b,horizontal,fixed} of guardRuns.get(room) ?? []) {
    for (const {x,y,post} of points) if(post) upright(x,y,z,true);
    for(let i=1;i<points.length;i++)
      upright((points[i-1].x+points[i].x)/2,(points[i-1].y+points[i].y)/2,z,false);
    // Bury each end in its shared newel (or rib/beam column). The setback
    // also prevents perpendicular rail faces from overlapping at corners.
    const inset=Math.min(.048,(b-a)/3);
    for(const [h,r,c] of [[.16,.032,timber],[.935,.022,heart],[1,.042,worn]] as const)
      rod([a+inset,b-inset].map(u=>horizontal?[u,fixed,z+h,r]:[fixed,u,z+h,r]),c,undefined,10);
  }
}

// Lantern Walk is open to the branch above. The original lantern hangs
// between two posts, rather than on an invisible roof.
export function lanternBeam({box}: Pick<OakKit, 'box'>,room: OakRoom) {
  const [w,e,s,n]=room.bounds;
  const height = room.top-room.base-.11;
  for (const x of [w,e]) box(x,(s+n)/2,room.base+height/2,.1,.1,height,shadow);
  box((w+e)/2,(s+n)/2,room.top-.055,e-w,.1,.11,timber);
}
