import type {ShipKit, DeckFrame, Parts} from './model.ts';
import {required} from '../../../shared/guards.ts';
// The cargo lantern casts a local mask on one folded cloth. Each destination
// plate uses the very same die. There is no offscreen view into the crate.
import {OBSTACLES,halfWidth} from '../../../shared/ship-plan.ts';
import {BOTTLE_PROFILE,SHIP_MASTS,SHIP_STATIONS,SHIP_RECIPE,mastX,squareSail} from '../../../shared/lakeside-ship.ts';

const chest=required(OBSTACLES.find(o=>o.id==='sea-chest'), 'sea-chest'), barrels=required(OBSTACLES.find(o=>o.id==='barrels'), 'barrels');
const floor=chest.h, mid=(chest.s0+chest.s1)/2, rim=floor+.882;
// Keep the ship under its projected silhouette, even on a narrow screen.
const centres=[mid-.684,mid+.684,mid], front=2.115, hinge=2.688, bed=rim-.26;
const lamp=[mid-.798,2.333,-3.102], screen=[mid,3.305,-3.077];
export const cargoTarget={surface:'hold',at:[mid,2.365,-3.785],half:[1.06,1.04,1.08],reach:2.2};
export const cargoView=[mid-.08,.655,-3.215,.022,-.349];
export const cargoPortrait=[mid-.06,-.222,-3.208,0,-.295];
export const crateViews=centres.map(s=>[s,2.036,-3.488,0,-1.087]);

const tau=Math.PI*2, cos=Math.cos, sin=Math.sin, abs=Math.abs;
const tar=[.027,.013,.009], navy=[.017,.058,.113], lapis=[.026,.18,.32], ink=[.034,.037,.041];
const oak=[.52,.224,.086], walnut=[.268,.078,.026], honey=[.864,.374,.112], brass=[1.23,.624,.103];
const bronze=[.586,.25,.07], straw=[1,.684,.27], linen=[1.27,1.08,.789], copper=[.707,.153,.056];
const flame=[6.51,2.632,.527], pale=[1.22,2.18,2.49];

// Coordinates in the die plane. The broad cut-outs remain distinct even
// on the small nameplates. Positive y points towards the deck beams.
function silhouette(index: number,x: number,y: number) {
  if(index===0) {
    const r=Math.hypot(x,y-.116);
    return (r<.464 && (r>.39 || abs(y-.116)<.034 || abs(Math.hypot(x*2.38,y-.116)-.416)<.068)) ||
      (x<.17 && r>.545 && r<.617) || (abs(x)<.059 && y<-.337 && y>-.64) ||
      (abs(x)<.267 && y<-.581 && y>-.68);
  }
  if(index===1) {
    const u=.921*x+.389*(y-.243),v=.921*(y-.243)-.389*x;
    return (u>-.631 && u<.633 && abs(v)<(u<-.35?.065:u<-.08?.103:.14)) ||
      (u>.515 && u<.62 && abs(v)<.205) ||
      (y<.21 && y>-.632 && (abs(abs(x)-.42*(.21-y))<.046 || abs(x)<.033));
  }
  return (y<-.207 && y>-.486 && abs(x)<.766+.546*(y+.205)) ||
    (abs(x)<.035 && y<.692 && y>-.226) || (x<-.069 && y>-.125 && y<.594+1.217*x) ||
    (x>.068 && x<.438 && y>-.131 && y<.48-1.246*(x-.068));
}

export function cargoMaskPixels() {
  const n=128, width=6*n, data=new Uint8Array(width*n*4);
  for(let j=0;j<n;j++) for(let i=0;i<width;i++) {
    const x=(i%(2*n)+.5-n)/(.45*n),y=(j+.5-.5*n)/(.45*n);
    const shadow=silhouette(Math.floor(i/(2*n)),x,y);
    const fade=Math.max(0,Math.min(1,4*(1-Math.hypot(x,y))));
    const glow=shadow?0:fade, k=4*(j*width+i);
    const tooth=sin(i*1.64)*3+cos(j*2)*2;
    data[k]=28+glow*219+tooth;
    data[k+1]=29+glow*175+tooth;
    data[k+2]=34+glow*94+tooth;
    data[k+3]=255;
  }
  return data;
}

export function cargoMasks(THREE: typeof import('three'),data: Uint8Array<ArrayBuffer>=cargoMaskPixels()) {
  const map=new THREE.DataTexture(data,768,128);
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

function lantern({use,rod,box,face}: ShipKit) {
  const [s,p,h]=lamp;
  const at=(z: number,r=0)=>[s+r*.635,p+r*.773,h+z];
  use('12','paint',null,'detail');
  rod(bronze,at(-.212),at(-.146),.146,14,.117);
  rod(flame,at(-.146),at(.114),.091,14,.086,false);
  for(let i=0;i<8;i++) {
    const x=s+.111*cos(i*tau/8),y=p+.111*sin(i*tau/8);
    rod(brass,[x,y,h-.147],[x,y,h+.126],.008,5);
  }
  rod(brass,at(.114),at(.139),.148,14);
  rod(ink,at(.139),at(.196),.138,14,.058);
  rod(brass,at(.196),at(.22),.057,10);
  rod(bronze,at(.22),[s,p,-2.55],.012,6);
  rod(ink,at(0,.074),at(0,.144),.067,14,.077);
  rod(brass,at(0,.144),at(0,.165),.083,14);
  rod(linen,at(0,.165),at(0,.184),.069,14,.043);
  for(let i=0;i<3;i++) {
    const z=h+.059*(i-1);
    rod(bronze,[s,p-.115,z],[s,p-.125,z],.014,8);
  }
  use('12','paint',null,'cargo-hood');
  box(ink,s-.066,s-.029,p-.131,p-.118,h-.097,h+.101);
  box(brass,s-.076,s+.032,p-.145,p-.131,h-.016,h+.016);
  rod(copper,[s,p-.145,h],[s,p-.17,h],.022,8,.014);

  use('12','paint',null,'detail');
  const [x,y,z]=screen;
  for(const side of [-1,1]) {
    const a=x+.86*side;
    box(walnut,a-.039,a+.039,y-.05,y+.048,floor,-2.55);
    rod(brass,[a,y-.042,z+.364],[a,y-.108,z+.364],.033,7);
  }
  rod(honey,[x-.924,y-.077,z+.36],[x+.924,y-.077,z+.36],.022,8);
  const cloth=(i: number,j: number)=>[x+(i-14)*.055,y+.028*sin(i*1.04+j*.163)+.011*cos(i*2.55),
    z+.06*(j-6)-.037*sin(i*Math.PI/28)*(1-j/12)];
  for(let i=0;i<=28;i+=4)
    rod(linen,cloth(i,12),[x+(i-14)*.055,y-.077,z+.36],.01,6);
  // Intersect rays from the bull's eye with the central plane. This
  // gives a continuous silhouette even where a fold recedes from the lamp.
  const uv=([a,b,c]: number[])=>{
    const t=(y-p)/(b-p);
    return [(1+(s+(a-s)*t-x)/.936)/6,.5+(h+(c-h)*t-z)/.788];
  };
  use('12','stencil',null,'cargo-screen');
  for(let i=0;i<28;i++) for(let j=0;j<12;j++) {
    const points: [number[],number[],number[],number[]]=[cloth(i,j),cloth(i+1,j),cloth(i+1,j+1),cloth(i,j+1)];
    face([3.88,2.94,2.347],...points,points.map(uv));
  }
}

function crate({use,rod,box,face}: ShipKit,s: number,index: number) {
  const inset=front+.036;
  use('12','boards',null,'detail');
  box(walnut,s-.302,s+.302,front+.015,hinge-.015,floor,bed-.024);
  for(const side of [-1,1]) {
    const x=s+.292*side;
    box(honey,x-.019,x+.019,inset,hinge-.038,bed-.024,rim);
  }
  box(oak,s-.311,s+.311,front,inset,bed-.024,rim);
  box(oak,s-.311,s+.311,hinge-.038,hinge,bed-.024,rim);
  box(navy,s-.273,s+.273,inset,hinge-.038,bed-.024,bed);
  for(let j=0;j<4;j++) {
    const x=s-.286+j*.145;
    box(j%2?oak:honey,x,x+.139,front-.006,front+.015,floor+.048,bed-.043);
  }
  box(walnut,s-.305,s+.305,front-.022,front+.009,floor+.031,floor+.119);
  use('12','paint',null,'detail');
  for(const side of [-1,1]) {
    const x=s+.243*side;
    // Iron shoes span the planking. Their brass pins sit clear of the lid.
    box(ink,x-.022,x+.022,front-.041,front+.011,floor+.009,rim-.007);
    for(const z of [floor+.057,bed-.11,bed+.064,rim-.046])
      rod(brass,[x,front-.041,z],[x,front-.052,z],.012,6);
    rod(bronze,[x-.038,hinge,rim],[x+.038,hinge,rim],.017,9);
    const u=s+side*.094;
    rod(bronze,[u,front-.006,bed-.175],[u,front-.071,bed-.175],.019,7);
  }
  rod(brass,[s-.094,front-.067,bed-.175],[s+.094,front-.067,bed-.175],.013,8);
  const plaque=rim-.212;
  box(brass,s-.154,s+.154,front-.022,front,plaque-.154,plaque+.154);
  const plate=(a: number,b: number)=>[s+.143*a,front-.03,plaque+.143*b];
  const edge=(a: number,b: number)=>[s+.154*a,front-.022,plaque+.154*b];
  for(const d of [-1,1]) {
    face(bronze,edge(d,-1),edge(d,1),plate(d,1),plate(d,-1));
    face(brass,edge(-1,d),edge(1,d),plate(1,d),plate(-1,d));
  }
  use('12','stencil',null,'detail');
  const uv=(u: number,v: number)=>[(index+u)/3,v];
  face(linen,plate(-1,-1),plate(1,-1),plate(1,1),plate(-1,1),
    [uv(.25,0),uv(.75,0),uv(.75,1),uv(.25,1)]);

  use('12','boards',null,'cargo-lid-'+index);
  box(oak,s-.314,s+.314,front-.007,hinge,rim,rim+.047);
  if(index===2) box(navy,s-.227,s+.227,inset+.012,hinge-.052,rim-.009,rim);
  for(const side of [-1,1]) {
    const x=s+side*.243;
    box(ink,x-.023,x+.023,front-.014,hinge-.005,rim+.047,rim+.068);
    for(const y of [front+.045,hinge-.056])
      rod(brass,[x,y,rim+.068],[x,y,rim+.08],.012,6);
    box(walnut,x-.016,x+.016,inset+.012,hinge-.052,rim-.018,rim);
  }
  // Lash the lid's diagonal grain to the two battens.
  rod(honey,[s-.216,inset+.013,rim+.047],[s+.216,hinge-.054,rim+.047],.033,4);
  box(brass,s-.047,s+.047,front-.018,front+.027,rim+.004,rim+.059);
  rod(bronze,[s,front-.018,rim+.031],[s,front-.03,rim+.031],.014,7);
}

// The meridian leans back on two velvet pegs. The lens is nested between
// the raised corners of a folded square of felt.
function instruments({use,box,face,rod}: ShipKit) {
  use('12','paint',null,'detail');
  const y=(hinge+front)/2;
  const ring=(i: number,r: number)=>[centres[0]+r*cos(i*tau/40),y+r*sin(i*tau/40)*.886,bed+.115+r*sin(i*tau/40)*.42];
  for(let i=0;i<40;i++) {
    rod(brass,ring(i,.204),ring(i+1,.204),.017,6,.017,false);
    rod(i%5?bronze:linen,ring(i,.192),ring(i,i%5?.173:.151),i%5?.002:.005,4);
  }
  rod(bronze,ring(0,.225),ring(20,.225),.008,7);
  for(const i of [0,20]) {
    const [x,p,z]=ring(i,.204);
    rod(ink,[x,p,bed],[x,p,z],.022,7,.013);
  }
  rod(honey,ring(0,0),ring(10,.159),.006,7,.003);
  const b=centres[1];
  const fold=(i: number,j: number)=>{
    const u=i/8,v=j/8;
    return [b+.228*u,y+.201*v,bed+.012+.064*(u**4+v**4)+.01*cos(6*u+2*v)];
  };
  for(let i=-8;i<8;i++) for(let j=-8;j<8;j++)
    face((i===-6||j===6)?honey:lapis,fold(i,j),fold(i+1,j),fold(i+1,j+1),fold(i,j+1));
  const at=(i: number,r: number,h: number)=>[b+r*cos(i*tau/28),y+r*sin(i*tau/28),bed+h];
  rod(bronze,at(0,0,.035),at(0,0,.093),.162,28,.162,false);
  for(let i=0;i<28;i++) {
    face(brass,at(i,.162,.093),at(i+1,.162,.093),at(i+1,.143,.091),at(i,.143,.091));
    face([.16,.75,.94],at(i,.143,.091),at(i+1,.143,.091),at(i+1,.117,.115),at(i,.117,.115));
    face(i>=6&&i<10?pale:[.044,.335,.516],at(i,.117,.115),at(i+1,.117,.115),at(i+1,.081,.13),at(i,.081,.13));
    face([.026,.217,.441],at(i,.081,.13),at(i+1,.081,.13),at(i,0,.141));
  }
}

function nested({use,rod,box,face}: ShipKit) {
  const x=centres[2]-.008, y=(hinge+front)/2,z=bed+.135;
  const {axis,water,cork,corkRadius}=SHIP_RECIPE;
  // The bottle rests at a slight roll in its cradle, revealing the sails
  // and the waterline even to an eye looking down into the packing.
  const roll=.37;
  const at=([s,p,h]: readonly number[])=>[x+1.48*s,y+1.48*(p*cos(roll)+(h-axis)*sin(roll)),
    z+1.48*((h-axis)*cos(roll)-p*sin(roll))];
  use('12','paint',null,'cargo-model');
  // One finite set of hull stations, spars and gathered sails. Leave the
  // last course off the mizzen and a single light on the unfinished stern.
  const plank=(i: number,side: number,k: number)=>{
    const [s,r,h]=SHIP_STATIONS[i];
    return at([s,side*r*k,water+(h-water)*k]);
  };
  for(let i=1;i<SHIP_STATIONS.length;i++) {
    for(const d of [-1,1]) for(const [a,b,c] of [[.11,.78,navy],[.78,1,brass]] as const)
      face(c,plank(i-1,d,a),plank(i,d,a),plank(i,d,b),plank(i-1,d,b));
    face(honey,plank(i-1,-1,1),plank(i,-1,1),plank(i,1,1),plank(i-1,1,1));
  }
  face(navy,plank(0,-1,.11),plank(0,1,.11),plank(0,1,1),plank(0,-1,1));
  for(const [index,m] of SHIP_MASTS.entries()) {
    rod(oak,at([m.x0,0,m.z0]),at([m.xTop,0,m.zTop]),.0035,6,.0017);
    for(const side of [-1,1])
      rod(tar,at([m.x0-.008,.014*side,m.z0]),at([mastX(m,m.topZ),0,m.topZ]),.0008,4);
    if(index) {
      const fore=SHIP_MASTS[index-1];
      rod(tar,at([fore.xTop,0,fore.zTop]),at([m.xTop,0,m.zTop]),.00075,4);
    }
    for(const [j,[height,w,drop]] of m.yards.entries()) {
      const sail=(u: number,v: number)=>at(squareSail(mastX(m,height),height,w,drop,u,v,.81,.586));
      rod(honey,sail(-1,0),sail(1,0),.0015,5);
      if(index===2 && !j) continue;
      for(let k=0;k<4;k++) for(let l=0;l<2;l++) {
        const a=k*.5-1,b=l*.5;
        face([3.1,2.63,1.79],sail(a,b),sail(a+.5,b),sail(a+.5,b+.5),sail(a,b+.5));
      }
    }
  }
  rod(brass,at([.013,0,.075]),at([.059,0,.087]),.002,5,.001);
  rod(straw,at([.059,0,.087]),at([SHIP_MASTS[0].xTop,0,SHIP_MASTS[0].zTop]),.00074,4);
  rod(bronze,at([-.107,0,.077]),at([-.117,0,.078]),.009,8);
  rod([9,4,.73],at([-.117,-.01,.079]),at([-.117,.008,.079]),.0067,8);
  for(let i=0;i<14;i++) {
    const a=i*.009-.063,b=a+.009;
    face(i%2?lapis:[.025,.401,.511],at([-.125,a*.44,water]),at([.07,a*.44,water]),
      at([.07,b*.44,water]),at([-.125,b*.44,water]));
  }
  rod(honey,at([cork,0,axis]),at([.165,0,axis]),1.48*corkRadius,12,.023);
  // The two brass slides lift the cradle out of its sockets as the lid
  // opens. They ride in the existing model batch along with the ship.
  const supports=[-.121,.045];
  for(const u of supports) {
    box(brass,x+u-.013,x+u+.013,y-.039,y+.039,bed-.26,bed+.016);
    // A pair of tangent bevels seat the round bottle at 45 degrees.
    const height=.135-1.48*.056*Math.SQRT2;
    for(const side of [-1,1]) {
      const section=(d: number,p: number,h: number)=>[x+u+d*.021,y+side*p,bed+h];
      const root=(d: number)=>section(d,0,.016), edge=(d: number)=>section(d,.079,.016);
      const low=(d: number)=>section(d,0,height), high=(d: number)=>section(d,.079,height+.079);
      face(bronze,low(-1),low(1),high(1),high(-1));
      face(bronze,high(-1),high(1),edge(1),edge(-1));
      face(bronze,edge(-1),edge(1),root(1),root(-1));
      for(const d of [-1,1]) face(bronze,root(d),low(d),high(d),edge(d));
    }
  }
  use('12','paint',null,'detail');
  for(const u of supports)
    box(ink,x+u-.024,x+u+.024,y-.054,y+.054,bed,bed+.015);
  for(let i=0;i<38;i++){
    const s=x+sin(i*7.01)*.223,p=y+(i%2?.183:-.12)+.04*sin(i*5);
    rod(i%3?honey:straw,[s-.031,p,bed+.006],[s+.029,p+.015*sin(i),bed+.025+.031*cos(i)**2],.004,4);
  }
  use('12','bottle',null,'cargo-glass');
  const point=(i: number,j: number)=>{
    const [r,s]=BOTTLE_PROFILE[i];
    return at([s,r*cos(tau*j/20),axis+r*sin(tau*j/20)]);
  };
  for(let i=1;i<BOTTLE_PROFILE.length;i++) for(let j=0;j<20;j++) {
    const a=point(i-1,j),b=point(i-1,j+1),c=point(i,j+1),d=point(i,j);
    if(i===1) face(pale,a,c,d);
    else face(pale,a,b,c,d);
  }
}

function fishChocks(face: ShipKit['face'],s: number,a: number,b: number,size=1) {
  const direction=Math.sign(b-a);
  for(const side of [-1,1]) {
    // Sleeping fish, flat bellies down and noses turned into the cask.
    const point=(x: number,h: number,p: number)=>[s+side*x*size,p,floor+h*size];
    const outline=[[.114,0],[.155,.062],[.221,.09],[.289,.083],[.326,.061],[.389,.14],[.375,0]];
    for(let j=0;j<outline.length;j++) {
      const l=outline[j],r=outline[(j+1)%outline.length];
      face(honey,point(.314,.027,b),point(...l as [number, number],b),point(...r as [number, number],b));
      // The deck closes the flat foot of the chock.
      if(l[1] || r[1]) face(walnut,point(...l as [number, number],a),point(...r as [number, number],a),point(...r as [number, number],b),point(...l as [number, number],b));
    }
    // A dark crescent for the closed eye, carved in the end grain.
    for(const d of [-1,1]) {
      const a=.194+.022*d;
      const curve=[point(.194,.034,b+direction*.009),point(a,.05,b+direction*.006),
        point(a,.056,b+direction*.006),point(.194,.047,b+direction*.009)];
      face(tar,curve[0],curve[1],curve[2],curve[3]);
      for(let i=0;i<3;i++) {
        const [l,r]=curve.slice(i,i+2);
        face(tar,l,r,[r[0],b,r[2]],[l[0],b,l[2]]);
      }
    }
  }
}

// A pair of short stacks either side of the lantern. The deep knees
// follow the hull frames, turning back under the overhead beams.
function stores({use,face,rod}: ShipKit) {
  use('12','boards',null,'detail');
  for(const s of [13.5,18]) {
    const p=halfWidth('hold',s);
    // The grating interrupts the transverse beam at 18, so that knee
    // bears directly on the deck above.
    const profile=[[0,0],[1.69,.06],[1.94,.14],[2.09,.31],[s===18?2.35:2.21,.67]];
    const at=(side: number,j: number,back=0)=>{
      const [h,d]=profile[j];
      return [s+side*.096,p+(back?.062*h+.009:-d-.112),floor+h];
    };
    for(let j=1;j<profile.length;j++) {
      face(walnut,at(-1,j-1),at(1,j-1),at(1,j),at(-1,j));
      for(const side of [-1,1])
        face(oak,at(side,j-1),at(side,j),at(side,j,1),at(side,j-1,1));
    }
    face(walnut,at(-1,4),at(1,4),at(1,4,1),at(-1,4,1));
  }
  use('12','paint',null,'detail');
  for(const bay of OBSTACLES.filter(o=>o.id.endsWith('-kegs'))) {
    const x=(bay.s0+bay.s1)/2;
    for(const side of [-1,0,1]) {
      const s=x+side*.363, p=bay.p0+(side?.079:.13);
      const h=floor+.363*(side?1:1+Math.sqrt(3));
      if(side) fishChocks(face,s,p+.403,p-.058,.88);
      const end=(j: number,y: number,r: number)=>[s+r*cos(j*tau/12),p+y,h+r*sin(j*tau/12)];
      // Bands replace the staves at the two ends and around the belly.
      const profile=[[0,.292],[.046,.319],[.36,.363],[.43,.363],[.744,.319],[.79,.292]];
      for(let i=0;i<12;i++) {
        const wood=i%3?oak:honey;
        for(let j=1;j<profile.length;j++){
          const a=profile[j-1],b=profile[j];
          face(j%2?ink:wood,end(i,...a as [number, number]),end(i+1,...a as [number, number]),end(i+1,...b as [number, number]),end(i,...b as [number, number]));
        }
        face(walnut,end(i,0,.292),end(i+1,0,.292),end(i+1,.023,.252),end(i,.023,.252));
        face(walnut,end(i,.79,.292),end(i+1,.79,.292),[s,p+.79,h]);
        if(i<6) {
          const stave=(j: number)=>end(j,.023,.252);
          if(!i)face(wood,stave(0),stave(1),stave(-1));
          else if(i===5)face(wood,stave(5),stave(6),stave(-5));
          else face(wood,stave(i),stave(i+1),stave(-i-1),stave(-i));
        }
      }
      rod(ink,[s,p+.023,h+.129],[s,p-.009,h+.129],.049,7);
      rod(bronze,[s,p-.009,h+.129],[s,p-.018,h+.129],.038,7,.031);
    }
  }
}

function casks({use,rod,face}: ShipKit) {
  const level=barrels.h+.419, tier=.41*Math.sqrt(3);
  const staves=[[-3.438,.33],[-3.278,.359],[-2.85,.394],[-2.414,.357],[-2.233,.33]];
  use('12','paint',null,'detail');
  for(const [u,rise] of [[-.82,0],[0,0],[.82,0],[-.41,tier],[.41,tier]]) {
    const s=(barrels.s0+barrels.s1)/2+u,z=level+rise;
    const at=(i: number,y: number,r: number)=>[s+r*cos(i*tau/18),y,z+r*sin(i*tau/18)];
    for(let i=0;i<18;i++) {
      for(let j=1;j<staves.length;j++){
        const [a,r]=staves[j-1],[b,t]=staves[j];
        face(i%3?oak:honey,at(i,a,r),at(i+1,a,r),at(i+1,b,t),at(i,b,t));
      }
      for(const [p,r] of [[-3.35,.37],[-2.85,.41],[-2.312,.365]]) {
        const point=(j: number,v: number,w: number)=>at(j,p+v,r+w);
        face(ink,point(i,-.035,0),point(i+1,-.035,0),point(i+1,.035,0),point(i,.035,0));
        if(i%3===0) {
          const stud=(j: number)=>point(i+.5+.116*cos(tau*j/4),.015*sin(tau*j/4),-.0063);
          for(let j=0;j<4;j++)
            face(bronze,stud(j),stud(j+1),point(i+.5,0,.005));
        }
        for(const side of [-.035,.035])
          face(bronze,point(i,side,0),point(i+1,side,0),point(i+1,side,-.04),point(i,side,-.04));
      }
      face(walnut,at(i,-2.233,.33),at(i+1,-2.233,.33),at(i+1,-2.233,.296),at(i,-2.233,.296));
      face(walnut,at(i,-2.233,.296),at(i+1,-2.233,.296),at(i+1,-2.27,.296),at(i,-2.27,.296));
      if(i<9) {
        const end=(j: number)=>at(j,-2.27,.296), wood=i%2?oak:honey;
        if(!i) face(wood,end(0),end(1),end(-1));
        else if(i===8) face(wood,end(8),end(9),end(-8));
        else face(wood,end(i),end(i+1),end(-i-1),end(-i));
      }
      face(walnut,at(i,-3.438,0),at(i+1,-3.438,.33),at(i,-3.438,.33));
    }
    rod(ink,[s,-2.31,z+.13],[s,-2.25,z+.13],.054,9);
    rod(bronze,[s,-2.25,z+.13],[s,-2.223,z+.13],.042,9,.036);
    if(rise) continue;
    fishChocks(face,s,-2.864,-2.152);
  }
}

export function cargoRoom(kit: ShipKit) {
  lantern(kit);
  centres.forEach((s,i)=>crate(kit,s,i));
  instruments(kit);
  nested(kit);
  casks(kit);
  stores(kit);
}

export function updateCargo(meshes: Parts,{actions={}}: DeckFrame={}) {
  const {crates=[],stencil=0}=actions;
  for(const mesh of meshes) {
    const data=mesh.userData,id=data.shipPart;
    if(id.startsWith('cargo-lid-')) {
      const angle=1.72*(crates[Number(id.at(-1))]??0);
      if(data.angle===angle) continue;
      data.angle=angle;
      // Rotate about the aft edge in world space, retaining authored
      // lighting weights on the lid and battens throughout the arc.
      mesh.rotation.x=-angle;
      mesh.position.set(0,rim*(1-cos(angle))+hinge*sin(angle),rim*sin(angle)-hinge*(1-cos(angle)));
    } else if(id==='cargo-screen' && data.stencil!==stencil) {
      const uv=mesh.geometry.attributes.uv;
      data.original??=uv.array.slice();
      for(let i=0;i<uv.count;i++) uv.setX(i,data.original[2*i]+stencil/3);
      uv.needsUpdate=true;
      data.stencil=stencil;
    } else if(id==='cargo-hood') mesh.position.y=(stencil-1)*.059;
    else if(id==='cargo-model' || id==='cargo-glass') {
      data.hidden=!crates[2];
      // Let the pivoting lid clear the whole diameter before lifting.
      const t=Math.max(0,2*(crates[2]??0)-1);
      mesh.position.y=.236*t*t*(3-2*t);
    }
  }
}
