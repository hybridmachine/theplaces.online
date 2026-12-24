import type {ShipKit, DeckFrame, Parts} from './model.ts';
import {required} from '../../../shared/guards.ts';
import {OBSTACLES} from '../../../shared/ship-plan.ts';
import {well,centre,guide,stopDepth,maxDepth} from '../../../shared/ship-sounding.ts';

const reel=required(OBSTACLES.find(o=>o.id==='reel'), 'reel'), floor=well.h;
const tau=Math.PI*2, port=(reel.p0+reel.p1)/2, axle=floor+reel.height-.31;
const iron=[.064,.08,.097], oak=[.32,.084,.025], honey=[.59,.31,.118], walnut=[.158,.046,.018];
const bronze=[.56,.203,.036], brass=[.98,.47,.095], gold=[1.85,.96,.23], cream=[1.19,1.04,.79];
const vermilion=[1.45,.033,.011], aqua=[.25,2.88,3.6];
const tint=(c: readonly number[],k: number)=>c.map(v=>v*k);
const clamp=(x: number)=>Math.min(1,Math.max(0,x));
export const soundingTarget={surface:'hold',at:[34.64,.61,floor-.82],half:[1.41,1.32,2.19],reach:1.96};
export const soundingView=[36.30,.31,floor+1.49,-1.45,-.696];
export const depthView=[34.69,guide[1],floor+.985,Math.PI/2,-1.34];

// The crank turns about the same shaft as the coils. The payout descends
// through a fairlead in the plinth, leaving both paths round the well clear.
function windlass({use,rod,box,face}: ShipKit) {
  const {s0:a,s1:b,p0:p,p1:q}=reel;
  const wheel=(s: number,r: number,angle: number)=>[s,port+r*Math.cos(angle),axle+r*Math.sin(angle)];
  use('13','boards',null,'detail');
  box(walnut,a,b,p,q,floor,floor+.14);
  for(const s of [a+.083,b-.241]) {
    box(oak,s-.042,s+.042,port-.069,port+.069,floor+.14,axle);
    for(const side of [-1,1])
      rod(oak,[s,port+side*.233,floor+.14],[s,port+side*.041,axle-.15],.043,6,.032);
  }
  use('13','paint',null,'detail');
  for(const s of [a+.083,b-.241]) {
    rod(iron,[s-.05,port,axle],[s+.05,port,axle],.094,12);
    box(bronze,s-.052,s+.052,port-.08,port+.08,floor+.14,floor+.227);
  }
  // Nine scratches alongside the winding handle. Only the deep
  // sounding advances the small blue pointer along this second scale.
  for(let j=0;j<9;j++) {
    const y=port-.2+.05*j;
    rod(j===4?gold:cream,[b,y-.006,floor+.047],[b,y+.006,floor+(j===4?.115:.096)],.004,5);
  }
  const drop=a+.299;
  rod(brass,[drop,port-.211,floor+.14],[drop,port-.211,floor+.197],.052,12,.03);
  rod(cream,[drop,port-.211,axle],[drop,port-.211,floor+.197],.01);
  use('13','paint',null,'sounding-tally');
  rod(aqua,[b,port-.23,floor+.025],[b+.015,port-.23,floor+.026],.015);
  use('13','paint',null,'sounding-drum');
  rod(brass,[a+.013,port,axle],[b-.129,port,axle],.046,12);
  for(const s of [a+.157,b-.315])
    rod(bronze,[s-.014,port,axle],[s+.014,port,axle],.257,24);
  for(let i=0;i<14;i++) {
    const s=a+.172+.0177*i;
    rod(i%2?cream:tint(cream,.83),[s,port,axle],[s+.0177,port,axle],.211,24,.211,false);
    if(i%3===1) rod(vermilion,wheel(s,.211,i*2),wheel(s+.0177,.211,i*2),.017,7);
  }
  const x=b-.151;
  for(let i=0;i<32;i++) {
    const circle=(j: number,r: number,d=0)=>wheel(x+d,r,tau*j/32);
    for(const d of [-.018,.018])
      face(i%4?brass:gold,circle(i,.242,d),circle(i,.279,d),circle(i+1,.279,d),circle(i+1,.242,d));
    for(const r of [.242,.279])
      face(bronze,circle(i,r,-.018),circle(i+1,r,-.018),circle(i+1,r,.018),circle(i,r,.018));
    if(!(i%4)) rod(brass,circle(i,.04),circle(i,.244),.016,7,.011);
    if(!(i%2)) rod(gold,circle(i,.261,.018),circle(i,.261,.026),.009,6);
  }
  rod(brass,wheel(x,0,0),wheel(x+.056,0,0),.069,14,.055);
  rod(gold,wheel(x+.052,0,0),wheel(x+.052,.186,0),.031,8,.021);
  rod(oak,wheel(x+.052,.186,0),wheel(b-.014,.186,0),.023,10,.034);
  rod(brass,wheel(b-.014,.186,0),wheel(b-.005,.186,0),.034,10,.028);
}

function surround({use,face,rod}: ShipKit) {
  const at=(i: number,r: number,z=floor)=>[centre+r*Math.cos(tau*i/64),r*Math.sin(tau*i/64),z];
  const outer=(i: number)=>at(i,(well.s1-centre)/Math.max(Math.abs(Math.sin(tau*i/64)),Math.abs(Math.cos(tau*i/64))));
  use('shell','boards','hold');
  for(let i=0;i<64;i++) face(honey,at(i,.67),outer(i),outer(i+1),at(i+1,.67));
  use('shell');
  const profile=[[.67,0],[.658,.004],[.647,-.004],[.639,0],[.565,0],[.559,-.006],
    [.552,.003],[.542,0],[.535,-.016],[.535,-.038]];
  const colours=[gold,bronze,iron,brass,bronze,brass,gold,bronze,iron];
  for(let i=0;i<64;i++) for(let j=0;j<colours.length;j++){
    const point=(k: number,l: number)=>at(k,profile[l][0],floor+profile[l][1]);
    face(colours[j],point(i,j+1),point(i,j),point(i+1,j),point(i+1,j+1));
  }
  use('13','paint',null,'detail');
  for(let i=0;i<64;i+=8) {
    const star=(j: number)=>{
      const a=tau*j/16,r=j%2?.009:j%4?.023:.035;
      return at(i+r*Math.sin(a)*16.9,.602+r*Math.cos(a),floor);
    };
    for(let j=0;j<16;j++) face(j%2?gold:bronze,star(j),star(j+1),at(i,.602,floor+.017));
    rod(bronze,at(i+4,.602),at(i+4,.602,floor+.013),.019,8,.014);
    for(const sign of [-1,1]) {
      const scroll=(t: number)=>at(i+sign*(1.47+Math.cos(t*8)*(.71-.62*t)),.601+Math.sin(t*8)*(.03-.026*t),floor+.002);
      for(let j=0;j<13;j++) rod(gold,scroll(j/13),scroll((j+1)/13),.0035,4,.0035,false);
    }
  }
}

// A closed volume under the lens, broadening below the keel. Its mouth
// shares the final edge of the bezel. All detail lives inside this boundary,
// writing normal depth so that the near lip clips even a grazing view.
function water({use,face}: ShipKit) {
  use('13');
  const rings=[[.535,.038],[.551,.049],[.565,.068],[.577,.088],[.595,.119],
    [.62,.155],[.667,.22],[.72,.32],[.77,.48],[.82,.7],[.85,1.1],[.86,1.75],[.85,2.38]];
  const ring=([r,d]: readonly number[],j: number)=>{
    const t=tau*j/64;
    const ray=(.5+.5*Math.cos(t*17+Math.cos(t*8)))**4;
    const sun=.4+.6*Math.max(0,Math.cos(t-.24));
    const wave=Math.pow(.5+.5*Math.sin(60*d+Math.sin(t*11)+1.8*Math.sin(t*5)),6);
    const k=(.24+1.63*ray*sun+1.44*wave*Math.exp(-d*4)+.24*Math.cos(3*t)**4)*Math.exp(-2.5*d);
    return {point:[centre+r*Math.cos(t),r*Math.sin(t),floor-d],
      color:[.006+.049*k,.025+k*1.44,.081+1.37*k]};
  };
  const rows=rings.map(pair=>Array.from({length:65},(_,i)=>ring(pair,i)));
  for(let j=0;j<rows.length;j++) for(let i=0;i<64;i++) {
    const a=rows[j][i],b=rows[j][i+1];
    if(j===rows.length-1)
      face([a.color,b.color,[.001,.006,.028]],a.point,b.point,[centre,0,floor-2.95]);
    else {
      const c=rows[j+1][i+1],d=rows[j+1][i];
      face([a.color,b.color,c.color,d.color],a.point,b.point,c.point,d.point);
    }
  }
  use('13','paint',null,'detail');
  // Dust occupies several different depths. Pinpoints and short arcing
  // caustics glint at different angles as the eye passes over the disc.
  for(let i=1;i<220;i++) {
    const a=2.39996*i,r=.12+.39*Math.abs(Math.sin(14*i)),z=floor-.065-2.32*((i*37)%219)/219;
    const s=centre+Math.cos(a)*r,p=Math.sin(a)*r,t=.002+.005*(i%6)/5;
    const c=tint(aqua,(i%8+1)*.106);
    face(c,[s-t,p,z],[s,p-t,z+.001],[s+t,p,z],[s,p+t,z-.001]);
  }
  for(let j=0;j<27;j++) {
    const at=(i: number,v: number)=>{
      const t=j*2.4+i*.048,r=.515+.037*Math.sin(j*7+t*3)+v*Math.sin(i*Math.PI/8);
      return [centre+r*Math.cos(t),r*Math.sin(t),floor-.135+.062*Math.cos(t*7+j)];
    };
    for(let i=0;i<8;i++) {
      const c=tint(aqua,.21+.37*Math.sin(j*3)**4);
      if(i===0) face(c,at(i,0),at(i+1,0),at(i+1,.004));
      else if(i===7) face(c,at(i,0),at(i+1,0),at(i,.004));
      else face(c,at(i,0),at(i+1,0),at(i+1,.004),at(i,.004));
    }
  }
}

// The lens maps the water column into a short enclosed sight volume.
// Depth stays in ship metres in the controls and in the reel rotation.
// Only the image below the pane is foreshortened.
const neck=.096, yoke=.15, glass=.84, bottom=2.43;
const leadLength=.203, taper=.91, bend=.39;
const contact=guide[0]-leadLength*bend;
function plummet({rod,face,use}: ShipKit,ghost: boolean) {
  const s=ghost?contact:guide[0],p=guide[1],k=ghost?taper:1;
  const silver=ghost?[.23,2.25,2.71]:[1.14,1.48,1.8];
  const slate=ghost?[.018,.37,.54]:[.135,.21,.31];
  const profile=[[.014,.037],[.02,.052],[.019,.069],[.046,.128],[.052,.16],
    [.046,.183],[.025,.198],[.001,leadLength]];
  const point=([r,d]: readonly number[],i: number)=>[s+k*(r*Math.cos(i*tau/16)-bend*d),p+k*r*Math.sin(i*tau/16),floor-k*d];
  use('13','paint',null,ghost?'sounding-double':'sounding-lead');
  const eye=(i: number)=>{
    const drop=k*(.018+.019*Math.sin(i*tau/12));
    return [s-bend*drop,p+k*.019*Math.cos(i*tau/12),floor-drop];
  };
  for(let i=0;i<12;i++) rod(silver,eye(i),eye(i+1),k*.005,6,k*.005,false);
  for(let i=0;i<16;i++) for(let j=1;j<profile.length;j++) {
    const a=profile[j-1],b=profile[j];
    const c=j===1||j===6?silver:(i===7||i===11)?tint(silver,.83):i===5?tint(silver,.33):slate;
    face(c,point(a,i),point(b,i),point(b,i+1),point(a,i+1));
  }
}

function line(kit: ShipKit) {
  const {use,face,rod}=kit,[s,p]=guide;
  use('13','paint',null,'detail');
  // A glazed elbow through the side of the ring turns the line into
  // the water. The bright rails outline the tube without an alpha pass.
  const turn=(i: number,y=0,r=.049)=>{
    const t=i*Math.PI/14;
    return [s+.049-r*Math.sin(t),p+y,floor-neck+r*Math.cos(t)];
  };
  for(const offset of [0,.032,-.032]) {
    const r=offset ? .0025 : .008,c=offset?tint(aqua,.45):cream;
    kit.curve(c,r,8,t=>t===0?[centre+.55,p+offset,floor-neck+.049]:turn(t*8-1,offset),7);
  }
  for(const x of [centre+.499,s+.054])
    rod(brass,[x-.009,p,floor-neck+.049],[x+.009,p,floor-neck+.049],.035,12);
  rod(brass,[s,p,floor-neck+.004],[s,p,floor-neck],.035,12);
  use('13','paint',null,'sounding-line');
  rod(cream,[s,p,0],[s,p,-1],.008,8,.008,false);
  use('13','paint',null,'sounding-knot');
  rod(vermilion,[0,0,-.023],[0,0,.014],.019,8,.024);
  rod(vermilion,[-.012,.015,-.02],[-.013,-.02,.016],.011,7,.013);
  plummet(kit,false);
  use('13','paint',null,'sounding-filament');
  rod([.13,.92,1.14],[0,0,0],[0,0,-1],.005,6,.004,false);
  plummet(kit,true);
  use('13','paint',null,'sounding-stop');
  const point=(i: number,r: number)=>[contact+r*Math.cos(tau*i/32),p+r*Math.sin(tau*i/32),floor-glass];
  for(let i=0;i<32;i++) if(i%8!==7) {
    const w=i%8===3 ? .014 : .004;
    face(aqua,point(i,.077),point(i,.077+w),point(i+1,.077+w),point(i+1,.077));
  }
}

// Bells tilt away from their trailing arms, so the fringe can be seen
// even with the eye directly over the pane. One draw per swimming group.
function medusae({use,rod,face}: ShipKit) {
  const bell=(s: number,p: number,d: number,k: number,lean: number)=>{
    const pt=(x: number,y: number,z: number)=>[centre+s+(x+z*.7)*k,p+(y+x*lean)*k,floor-d+(z-.7*x)*k];
    const cap=(i: number,r: number,z: number)=>{
      const t=i*tau/16;
      return pt(r*Math.cos(t),r*Math.sin(t),z);
    };
    const blue=[.029,.45,1.33],star=[3.7,2.53,.43],sky=[.27,2.31,3.42];
    for(let i=0;i<16;i++) {
      const veil=i%2?tint(blue,.72):blue;
      const brim=(j: number)=>cap(j,.073,(j%2)*.008);
      face([sky,veil,veil],pt(0,0,.049),cap(i,.054,.035),cap(i+1,.054,.035));
      face([veil,aqua,sky,veil],cap(i,.054,.035),brim(i),brim(i+1),cap(i+1,.054,.035));
      if(i%2) rod(star,cap(i,.0735,.018),cap(i,.074,.021),.004*k,4);
    }
    for(let i=-2;i<=2;i++){
      const arm=(t: number)=>pt(.021*Math.sin(9*t+i)*(1+t),i*.024+.013*Math.sin(i*2+13*t)*t,-t*(.17+.049*Math.cos(i)));
      for(let j=0;j<9;j++) {
        const r=(t: number)=>k*(.0034-.0023*t);
        const c=tint(i?sky:star,.76-j*.063);
        rod(c,arm(j/9),arm((j+1)/9),r(j/9),4,r((j+1)/9),false);
      }
    }
  };
  use('13','paint',null,'sounding-shoal');
  bell(.312,.317,.135,1.03,.45);
  bell(.046,-.368,.212,1.26,-.41);
  use('13','paint',null,'sounding-school');
  bell(-.205,.379,.17,.56,-.02);
  bell(.24,-.154,.223,.48,.22);
  bell(-.218,-.235,.25,.68,-.53);
}

export function soundingRoom(kit: ShipKit) {
  surround(kit);
  water(kit);
  windlass(kit);
  line(kit);
  medusae(kit);
}

export function updateSounding(parts: Parts,{actions={},reducedMotion=false,motionSeconds=0}: DeckFrame={}) {
  const depth=actions.depth??0;
  const real=clamp(depth/stopDepth), hit=real===1;
  const deep=clamp((depth-stopDepth)/(maxDepth-stopDepth));
  const pulse=reducedMotion?0:actions.tremor??0;
  const lift=.042*pulse*Math.abs(Math.sin(pulse*9));
  const drop=yoke+(glass-leadLength-yoke)*real-lift;
  const reflection=(bottom-glass)*deep, drift=.137*deep;
  for(const m of parts) {
    switch(m.userData.shipPart) {
      case 'sounding-drum': {
        const angle=-depth/.211,c=Math.cos(angle),s=Math.sin(angle);
        m.rotation.x=angle;
        m.position.set(0,axle*(1-c)-port*s,port*(c-1)-axle*s);
        break;
      }
      case 'sounding-tally': m.position.z=-.43*deep; break;
      case 'sounding-line':
        m.position.y=floor-neck;
        m.scale.y=drop-neck;
        break;
      case 'sounding-knot': {
        // Follow the centre of the glazed elbow before falling vertically.
        const tail=drop-.218-neck,r=.049;
        const angle=Math.min(Math.PI/2,Math.max(0,-tail/r));
        const across=Math.max(0,-tail-r*Math.PI/2)+r*(1-Math.cos(angle));
        m.rotation.z=-angle;
        m.position.set(guide[0]+across,floor-neck+r*Math.sin(angle)-Math.max(0,tail),-guide[1]);
        break;
      }
      case 'sounding-lead': m.position.y=-drop; break;
      case 'sounding-stop': {
        m.userData.hidden=!hit;
        const r=pulse*.78;
        m.scale.set(1+r,1,1+r);
        m.position.set(-contact*r,0,guide[1]*r);
        break;
      }
      case 'sounding-filament':
        m.userData.hidden=!deep;
        m.position.set(contact,floor-glass+lift,-guide[1]);
        m.rotation.z=-Math.atan2(drift,reflection+lift);
        m.scale.y=Math.max(.0001,Math.hypot(drift,reflection+lift));
        break;
      case 'sounding-double':
        m.userData.hidden=!deep;
        m.position.set(-drift,-glass-reflection,0);
        break;
      case 'sounding-shoal':
      case 'sounding-school': {
        const near=m.userData.shipPart==='sounding-shoal';
        const phase=reducedMotion?0:motionSeconds*(near?1.2:1.7);
        const rise=reducedMotion?0:clamp((actions.shoal??0)*2);
        const level=near ? .23+deep*.38 : .78+deep*1.27;
        m.position.set(.024*Math.sin(phase*.61),-level*(1-rise)+.029*Math.sin(phase),.029*Math.sin(phase*.94));
        break;
      }
    }
  }
}
