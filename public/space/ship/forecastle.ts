import type {Mesh} from 'three';
import type {ShipKit, DeckFrame, Parts} from './model.ts';
import {required} from '../../../shared/guards.ts';
// The windlass and outboard hawse are joined by the enclosed chain trunk.
// Work in ship metres until the last step, when the moving meshes are posed.
import {OBSTACLES,travelAt,halfWidth} from '../../../shared/ship-plan.ts';
import {well} from '../../../shared/ship-sounding.ts';
import {smoothstep} from '../scene/noise.ts';

const anchor=required(OBSTACLES.find(o=>o.id==='anchor'), 'anchor'), winch=required(OBSTACLES.find(o=>o.id==='windlass'), 'windlass');
const home=required(travelAt(anchor,0), 'anchor travel'), x=(anchor.s0+anchor.s1)/2, y=(home.p0+home.p1)/2;
const axle=winch.h+.66, radius=.226, pitch=.1, tau=Math.PI*2;
const paidLinks=Math.round((home.h-required(travelAt(anchor,1), 'anchor travel').h)/pitch);
const eyeSegments=12, tubeSides=5, linkIndices=eyeSegments*tubeSides*6, linkVertices=eyeSegments*tubeSides*4;
const navy=[.018,.058,.126], oak=[.47,.174,.052], rose=[.226,.058,.019], ebony=[.012,.022,.028];
const gold=[.94,.485,.104], copper=[.58,.201,.068], iron=[.115,.165,.19], chalk=[1,.94,.79];
const sea=[.012,.143,.167], silver=[.59,1.07,1.19], orange=[1.65,.6,.16];

// The oval of each link passes through the opening of its neighbour.
// Build a continuous tube around each eye, with no internal end caps.
function link(face: ShipKit['face'],s: number,p: number,h: number,i: number,c: readonly number[]) {
  const point=(a: number,b: number)=>{
    const radial=.011*Math.cos(b), r=(.036+radial)*Math.cos(a), w=.011*Math.sin(b);
    return [s+(i%2?r:w),p+(i%2?w:r),h+(.063+radial)*Math.sin(a)];
  };
  for(let j=0;j<eyeSegments;j++) for(let k=0;k<tubeSides;k++){
    const a=j*tau/eyeSegments,b=k*tau/tubeSides,u=(j+1)*tau/eyeSegments,v=(k+1)*tau/tubeSides;
    face(c,point(a,b),point(u,b),point(u,v),point(a,v));
  }
}

function drum({use,box,rod,face}: ShipKit) {
  use('03','paint',null,'windlass');
  for(const p of [winch.p0+.074,winch.p1-.074]){
    box(navy,x-.285,x+.285,p-.062,p+.062,winch.h,axle);
    box(rose,x-.32,x+.32,p-.073,p+.073,winch.h,winch.h+.074);
    rod(oak,[x,p-.068,axle],[x,p+.068,axle],.279,18);
    rod(gold,[x,p-.071,axle],[x,p+.071,axle],.158,16);
    for(const d of [-1,1]) {
      for(let i=0;i<12;i++) {
        const a=i*tau/12,s=x+.212*Math.cos(a),h=axle+.212*Math.sin(a);
        rod(gold,[s,p+d*.06,h],[s,p+d*.073,h],.012,7,.009);
      }
      const s=x+d*.202;
      box(gold,s-.028,s+.028,p-.066,p+.066,winch.h+.074,axle-.19);
    }
  }
  // Brake lever and its enclosed return spring share the reserved
  // inboard anchor footprint. The chain feeds into the trunk beside it.
  box(rose,x-.273,x+.273,anchor.p0+.03,anchor.p1-.03,winch.h,winch.h+.155);
  box(navy,x-.149,x+.149,anchor.p0+.067,anchor.p1-.067,winch.h+.155,winch.h+.31);
  rod(iron,[x,1.4,.64],[x,1.4,axle],.047);
  rod(copper,[x,1.4,axle],[x,1.28,axle],.077,12);
  rod(rose,[x-.03,1.4,axle],[x-.226,1.4,axle+.198],.026);
  rod(gold,[x-.226,1.367,axle+.198],[x-.226,1.622,axle+.198],.035,9,.046);
  const guide=x-radius;
  for(const h of [winch.h,axle-.124]){
    const k=h===winch.h?h+.154:axle+.12;
    box(navy,guide-.061,guide+.061,.905,1.045,h,k);
    rod(gold,[guide,.975,h+.025],[guide,.975,h+.068],.097,12);
  }
  // A slot in the guide reveals the white mark at full payout.
  for(const d of [-1,1]){
    rod(rose,[guide+.02,.975+d*.068,winch.h+.13],[guide+.02,.975+d*.068,axle-.04],.013);
    for(const h of [winch.h+.133,axle-.093]){
      rod(gold,[guide-.062,.975+d*.044,h],[guide-.071,.975+d*.044,h],.01);
    }
  }
  use('03','metal',null,'bowFeed');
  for(let i=0;i<7;i++) link(face,guide,.975,winch.h+.106+i*pitch,i,iron);
  use('03','metal',null,'bowDrum');
  const section=(c: readonly number[],p: number,q: number,r: number)=>rod(c,[0,p,0],[0,q,0],r,24);
  section(iron,-.05,1.27,.093);
  section(rose,.146,1.124,radius-.019);
  // Raised timber staves, wet brass hoops and a white fiducial line.
  for(let j=0;j<18;j++) {
    const a=tau*j/18,b=a+tau*.052;
    const point=(t: number,p: number)=>[Math.cos(t)*radius,p,Math.sin(t)*radius];
    face(j===0?chalk:j%2?oak:rose,point(a,.19),point(b,.19),point(b,.84),point(a,.84));
  }
  for(const p of [.162,.346,.642,.811,1.061]) section(gold,p,p+.04,.24);
  section(iron,.851,1.056,.249);
  // The starboard ratchet turns with the same axle. Leave clearance
  // between every tooth and the timber cheek.
  section(copper,.099,.13,.282);
  for(let j=0;j<24;j++) {
    const tooth=(v: number,p: number,r: number)=>[r*Math.cos((j+v)*tau/24),p,r*Math.sin((j+v)*tau/24)];
    const a=tooth(0,.102,.274),b=tooth(.71,.102,.279),apex=tooth(.14,.102,.31);
    const u=tooth(0,.128,.274),v=tooth(.71,.128,.279),peak=tooth(.14,.128,.31);
    face(iron,a,b,apex);face(iron,v,u,peak);
    face(gold,a,apex,peak,u);face(iron,apex,b,v,peak);
  }
  for(let j=0;j<12;j++) {
    const a=j*tau/12;
    const at=(r: number,p: number)=>[Math.cos(a)*r,p,Math.sin(a)*r];
    rod(copper,at(.232,.873),at(.279,.873),.022,6);
    for(const p of [.182,.831]) rod(ebony,at(.232,p),at(.25,p),.013,6);
  }
}

function groundTackle({use,rod,face}: ShipKit) {
  use('shell','metal',null,'hawse');
  for(const side of [-1,1]) {
    const pipe=(s: number,p: number,h: number)=>[s,side*p,h];
    const edge=halfWidth('weather',x);
    rod(navy,pipe(x,edge,.164),pipe(x,y,.164),.158,16);
    for(const r of [edge+.28,y-.184]){
      rod(copper,pipe(x,r,.164),pipe(x,r+.036,.164),.173,16);
      rod(gold,pipe(x,r+.008,.164),pipe(x,r+.019,.164),.181,16);
    }
    rod(copper,pipe(x,edge+.102,.164),pipe(x,edge+.2,.164),.208,16);
    rod(iron,pipe(x,y,.056),pipe(x,y,.224),.15,16);
    rod(gold,pipe(x,y,.062),pipe(x,y,.097),.174,16);
    rod(copper,pipe(x,y,.217),pipe(x,y,.331),.166,16,.137);
    rod(gold,pipe(x,y,.331),pipe(x,y,.366),.14,16,.121,false);
    rod(navy,pipe(x,y,.366),pipe(x,y,.405),.121,16,.064);
    for(let i=0;i<8;i++) {
      const p=y+.114*Math.sin(i*tau/8),s=x+.114*Math.cos(i*tau/8);
      rod(gold,pipe(s,p,.318),pipe(s,p,.34),.013,6);
    }
    rod(ebony,pipe(x,y,.05),pipe(x,y,.06),.096,16);
    rod(oak,pipe(x+.11,edge,-.36),pipe(x,y-.048,.112),.058,7);
  }
  use('shell','metal',null,'bowChain');
  for(let i=0;i<=paidLinks;i++) link(face,x,y,.021+pitch*i,i,i===paidLinks?chalk:iron);
  use('shell','metal',null,'bowAnchor');
  const steel=[.042,.067,.077];
  // The shackle passes through the bottom chain link.
  link(face,x,y,-.079,1,iron);
  rod(steel,[x,y,-.555],[x,y,-.11],.044,8,.03);
  rod(gold,[x,y,-.18],[x,y,-.155],.051,8);
  rod(copper,[x,y,-.103],[x,y,-.069],.042,8);
  rod(rose,[x,y-.218,-.132],[x,y+.218,-.132],.032,8);
  for(const d of [-1,1]) {
    const point=(u: number,v: number,h: number)=>[x+d*u,y+v,h];
    rod(gold,point(0,d*.173,-.132),point(0,d*.215,-.132),.038,8);
    rod(steel,point(0,0,-.535),point(.186,0,-.477),.042,8,.035);
    rod(steel,point(.186,0,-.477),point(.308,0,-.334),.035,8,.029);
    const a=point(.361,0,-.218), b=point(.273,-.087,-.39), c=point(.273,.087,-.39);
    const dimple=point(.335,0,-.362);
    face(steel,a,b,c);face(steel,a,c,dimple);face(copper,dimple,b,a);face(steel,b,dimple,c);
  }
  // Continue the lacquered bed below every view through the clear
  // patch. Let the copper band colour the shallow edge.
  use('shell');
  for(let i=0;i<24;i++) for(let j=0;j<11;j++){
    const s=23+i;
    // The sealed well has its own deep water inside the keel.
    if(s<well.s1 && s+1>well.s0 && j<well.p1) continue;
    const v=.71+.07*Math.sin(i*.6+j*.8)+.10*Math.cos(i*.71-j*.36);
    face([.022,.69*v,1.23*v],[s,j,-6.18],[s+1,j,-6.18],[s+1,j+1,-6.18],[s,j+1,-6.18]);
  }
}

// A small school shares one mesh. Its local template is kept for posing
// without accumulating rounding error when the chain reverses.
const shoal=7;
function fish({use,rod,face}: ShipKit) {
  use('shell','paint',null,'bowFish');
  for(let i=0;i<shoal;i++) {
    const back=i%3===0?orange:silver;
    rod(back,[.213,0,0],[.079,0,0],.021,8,.078);
    rod(back,[.079,0,0],[-.194,0,0],.078,8,.013,false);
    for(const d of [-1,1]) {
      rod(ebony,[.145,d*.036,.025],[.145,d*.048,.029],.014,6);
      face(back,[-.165,0,0],[-.322,d*.095,.025],[-.256,0,.012]);
      face(sea,[.063,d*.061,0],[-.071,d*.095,.027],[-.035,d*.031,0]);
    }
  }
}

export function forecastle(kit: ShipKit) {
  drum(kit);
  groundTackle(kit);
  fish(kit);
}

function swim(mesh: Mesh,t: number,amount: number) {
  const g=mesh.geometry,p=g.attributes.position;
  const data=mesh.userData;
  if(data.time===t && data.amount===amount) return;
  data.time=t; data.amount=amount;
  const source=data.rest??=p.array.slice();
  const n=p.count/shoal, scatter=smoothstep(.57,.89,amount);
  for(let i=0;i<shoal;i++){
    const k=(i+1)/(shoal+1),phase=k*Math.PI+.2*Math.sin(.8*t+i);
    const c=Math.cos(phase),s=Math.sin(phase),r=.88+.34*(i%2)+scatter*(1.05+.74*k);
    const heading=phase+(1-scatter)*1.3,dx=Math.cos(heading),dy=Math.sin(heading);
    const sway=.164*Math.sin(5*t+3*i);
    for(let j=i*n;j<(i+1)*n;j++){
      const u=source[j*3],v=-source[j*3+2]+sway*Math.min(0,u+.07);
      p.setXYZ(j,x+r*c+dx*u-dy*v,-4.81-.074*Math.sin(t+i)+source[j*3+1],-(y+.33+r*s+dy*u+dx*v));
    }
  }
  p.needsUpdate=true;
  g.computeBoundingSphere();
}

export function setBowHardware(meshes: Parts,{actions={},motionSeconds=0}: DeckFrame={}) {
  const amount=actions.anchor??0, travel=home.h-required(travelAt(anchor,amount), 'anchor travel').h;
  for(const mesh of meshes) {
    const g=mesh.geometry;
    switch(mesh.userData.shipPart) {
      case 'bowDrum':
        mesh.position.set(x,axle,0);
        mesh.rotation.z=travel/radius;
        break;
      case 'bowAnchor': mesh.position.y=-travel; break;
      case 'bowChain': {
        // Hide only links still inside the pipe. The final drawn link
        // always terminates in the dark throat of the hawse.
        mesh.position.y=-travel;
        const visible=Math.ceil((travel+.09)/pitch);
        g.setDrawRange(0,visible*linkIndices);
        break;
      }
      case 'bowFeed': {
        // Reuse a short run of alternating eyes. The white link descends
        // into the guide from above and reverses with the rest of the chain.
        const fed=2*Math.floor(travel/(2*pitch)),shift=travel-fed*pitch;
        mesh.position.y=-shift;
        const first=Math.floor(shift/pitch);
        g.setDrawRange(first*linkIndices,6*linkIndices);
        const attr=g.attributes.color,mark=paidLinks+3-fed;
        if(mesh.userData.mark!==mark){
          const tint=(j: number,c: readonly number[])=>{
            if(j>=0 && j<7) {
              for(let i=j*linkVertices;i<(j+1)*linkVertices;i++) attr.setXYZ(i,c[0],c[1],c[2]);
              attr.needsUpdate=true;
            }
          };
          tint(mesh.userData.mark,iron);
          tint(mark,chalk);
          mesh.userData.mark=mark;
        }
        break;
      }
      case 'bowFish': swim(mesh,motionSeconds,amount); break;
    }
  }
}

// Run one continuous line of stanchions from the starboard bulwark to
// port. Neighbouring bays share a single post at each turn. Both rails
// end in sockets. The net is seized above and below the waist rail.
export function netWalk({rod}: ShipKit,netStart: number,edge: number,h: number) {
  const corners=[[38.5,-edge],[netStart,-.8],[43,-.8],[43,.8],[netStart,.8],[38.5,edge]];
  const post=([s,p]: readonly number[])=>{
    const base=[s,p,h],top=[s,p,h+1.073];
    rod(navy,base,top,.076,10);
    for(const z of [.046,.469,.845]) rod(gold,[s,p,h+z],[s,p,h+z+.038],.083,10);
    rod(copper,top,[s,p,h+1.124],.087,10,.056,false);
    rod(gold,[s,p,h+1.10],[s,p,h+1.15],.068,10,.023);
  };
  post(corners[0]);
  for(let i=1;i<corners.length;i++) {
    const [a,b]=corners[i-1],[c,d]=corners[i],length=Math.hypot(c-a,d-b);
    const bays=Math.ceil(length/1.36),run=length/bays;
    for(let j=0;j<bays;j++){
      const at=(t: number,z: number)=>{
        const u=(j+t)/bays;
        return [a+(c-a)*u,b+(d-b)*u,h+z];
      };
      post(at(1,0));
      for(const [z,r,colour] of [[.087,.036,rose],[.485,.023,gold],[.983,.058,oak]] as const){
        const seat=.042/run;
        rod(colour,at(seat,z),at(1-seat,z),r,9,r,false);
      }
      const diamonds=Math.ceil(run/.23);
      for(const [bottom,top] of [[.11,.47],[.50,.948]]){
        const point=(k: number,z: number)=>at(.076/run+(1-.152/run)*k/diamonds,z);
        for(let k=0;k<diamonds;k++) {
          rod(chalk,point(k,bottom),point(k+1,top),.008,4,.008,false);
          rod(chalk,point(k,top),point(k+1,bottom),.008,4,.008,false);
          const z=(bottom+top)/2;
          rod(oak,point(k+.5,z-.018),point(k+.5,z+.018),.017,5);
        }
      }
    }
  }
}
