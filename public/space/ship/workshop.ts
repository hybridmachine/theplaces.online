import type {Mesh} from 'three';
import type {ShipKit, DeckFrame, Parts, Point} from './model.ts';
import {required} from '../../../shared/guards.ts';
// Workshop units are ship metres. The carpenter's mechanism has its own
// barrel and rudder. The full-size steering linkage stays in joinery.js.
import {OBSTACLES,halfWidth} from '../../../shared/ship-plan.ts';

const bench=required(OBSTACLES.find(o=>o.id==='workbench'), 'workbench');
const {s0:a,s1:b,p0:p,p1:q,h}=bench, top=h+bench.height;
const tau=Math.PI*2, oak=[.57,.247,.079], walnut=[.202,.062,.018], pine=[.95,.579,.22];
const shadow=[.068,.025,.012], red=[.78,.035,.021], teal=[.034,.177,.209], blue=[.015,.054,.124];
const gold=[1,.595,.138], brass=[.71,.313,.047], copper=[.672,.172,.045], steel=[.48,.527,.517];
const ivory=[1,.849,.562], rope=[.9,.581,.281], ink=[.018,.023,.024];

const wheel=6.35, hub=top+.336, stock=5.55, port=-2.545;
const barrelRadius=.026, drumRadius=.093, modelBase=top+.054;
const coverH=top+.251, coverP=port-.213, starS=6.807, starP=-2.68, starH=top+.158;
export const workshopTarget={surface:'hold',at:[(a+b)/2,(p+q)/2,top+.219],half:[.93,.555,.331],reach:2.14};
export const workshopView=[5.94,-1.825,-3.273,Math.PI,-.64];
export const starView=[starS,-2.03,-3.334,Math.PI,-.856];

// The two lines pass on separate levels. Each touches the rotating drum
// tangentially. A whipping on each strand travels by the arc paid out.
function lead(side: number) {
  const x=6.185-stock, y=-side*.124, length=Math.hypot(x,y);
  const arc=Math.atan2(y,x)+side*Math.acos(drumRadius/length);
  const z=top+.176+side*.016;
  const run=Math.sqrt(length*length-drumRadius*drumRadius);
  const dx=(drumRadius*Math.cos(arc)-x)/run, dy=(drumRadius*Math.sin(arc)-y)/run;
  const at=(t: number)=>[stock+x+t*dx,port+y+t*dy,z];
  return {side,at,arc,dx,dy,run,z};
}
const leads=[lead(1),lead(-1)];

function wheelModel({use,box,rod,face}: ShipKit) {
  use('11','boards',null,'detail');
  box(walnut,5.291,6.562,port-.241,port+.325,top,top+.041);
  box(oak,5.299,6.554,port-.233,port+.317,top+.041,modelBase);
  box(walnut,wheel-.052,wheel+.052,port-.223,port-.156,modelBase,hub+.028);
  box(brass,wheel-.065,wheel+.065,port-.232,port-.151,modelBase,modelBase+.027);
  use('11','paint',null,'detail');
  rod(brass,[wheel,port-.235,hub],[wheel,port-.149,hub],.049,12);
  rod(brass,[stock,port,modelBase],[stock,port,modelBase+.023],.071,16,.053);
  // The narrow cover hinges at the back, between the fairleads.
  for(const x of [5.706,6.093]) {
    box(walnut,x-.024,x+.024,coverP-.019,coverP+.019,modelBase,coverH);
    rod(gold,[x-.038,coverP,coverH],[x+.038,coverP,coverH],.014,9);
    box(walnut,x-.023,x+.023,port+.165,port+.205,modelBase,coverH);
  }
  use('11','boards',null,'workshop-cover');
  box(oak,5.674,6.125,coverP,port+.209,coverH,coverH+.026);
  for(const x of [5.7,6.099]) {
    box(brass,x-.017,x+.017,coverP+.015,port+.193,coverH+.026,coverH+.031);
    for(const y of [coverP+.048,port+.151])
      rod(gold,[x,y,coverH+.031],[x,y,coverH+.036],.009);
  }
  rod(brass,[5.898,port+.133,coverH+.026],[5.898,port+.133,coverH+.064],.018,9,.03);
  // The carpenter laid out the blade travel on the reverse of the board.
  // Punch marks on the arc correspond to the three stops.
  const mark=(angle: number,r: number)=>[5.898-r*Math.sin(angle),port-.133+r*Math.cos(angle),coverH-.003];
  for(let i=-6;i<6;i++)
    rod(brass,mark(i*tau/72,.259),mark((i+1)*tau/72,.259),.003,5,.003,false);
  for(const side of [-1,0,1]) {
    const ray=(r: number)=>mark(side*tau/12,r);
    rod(side===0?gold:walnut,ray(.012),ray(.246),.0035,5,.0035,false);
    rod(side<0?teal:side>0?red:gold,ray(.259),mark(side*tau/12,.264),.012,8);
  }
  rod(gold,mark(0,0),mark(0,.012),.012,8);
  // A broad wheel with turned handles and a single red king spoke.
  use('11','paint',null,'workshop-wheel');
  const point=(i: number,r: number,y=-2.299)=>[wheel+Math.sin(i*tau/32)*r,y,hub+Math.cos(i*tau/32)*r];
  rod(walnut,point(0,0,port-.242),point(0,0,-2.266),barrelRadius-.005,12);
  for(const y of [port-.141,port+.141,-2.316,-2.28])
    rod(gold,point(0,0,y-.005),point(0,0,y+.005),.043,12);
  rod(oak,point(0,0,-2.32),point(0,0,-2.268),.039,12);
  rod(gold,point(0,0,-2.268),point(0,0,-2.25),.031,12,.021);
  for(let i=0;i<32;i++) {
    const at=(j: number,r: number,y: number)=>point(i+j,r,-2.299+y);
    const rim=(c: readonly number[],r: number,R: number,y: number,Y: number)=>face(c,at(0,r,y),at(1,r,y),at(1,R,Y),at(0,R,Y));
    rim(walnut,.133,.133,-.013,.013);
    rim(oak,.133,.154,.013,.013);
    rim(gold,.154,.163,.013,.009);
    rim(walnut,.163,.163,.009,-.013);
    rim(oak,.163,.133,-.013,-.013);
    if(i%4) continue;
    rod(oak,point(i,.037),point(i,.134),.012,7,.008,false);
    rod(i===0?red:oak,point(i,.162),point(i,.196),.01,7,.014,false);
    rod(gold,point(i,.196),point(i,.207),.014,7,.008);
    rod(gold,at(0,.145,.013),at(0,.145,.016),.006,6);
  }
  use('11','paint',null,'workshop-rudder');
  rod(walnut,[stock,port,modelBase+.023],[stock,port,top+.328],.023,12);
  // The rudder turns in open space beside the rope cover.
  box(teal,stock-.196,stock-.115,port-.014,port+.014,top+.088,top+.274);
  box(teal,stock-.115,stock,port-.014,port+.014,top+.088,top+.132);
  box(teal,stock-.115,stock,port-.014,port+.014,top+.218,top+.274);
  box(copper,stock-.198,stock-.025,port-.016,port+.016,top+.083,top+.108);
  for(const z of [top+.110,top+.231]) box(brass,stock-.171,stock,port-.018,port+.018,z,z+.015);
  rod(walnut,[stock,port,top+.145],[stock,port,top+.207],drumRadius-.005,24);
  for(const z of [top+.139,top+.207])
    rod(brass,[stock,port,z],[stock,port,z+.006],drumRadius+.004,24);
  rod(gold,[stock,port,top+.322],[stock,port,top+.341],.038,12,.026);
  face(red,[stock-.018,port+.014,top+.342],[stock+.111,port,top+.342],[stock-.018,port-.014,top+.342]);
  for(const [i,{side,at,run,z,arc}] of leads.entries()) {
    use('11','paint',null,'detail');
    const x=wheel-side*barrelRadius, y=port-side*.124, colour=i?ivory:rope;
    rod(colour,[x,y,hub],[x,y,z],.005,6,.005,false);
    rod(colour,[x,y,z],at(0),.005,6,.005,false);
    rod(colour,at(0),at(run),.005,6,.005,false);
    // Opposite hands on the wheel barrel. Both part from the bottom of
    // their turn and finish in separate grooves around the rudder stock.
    const coil=(t: number)=>[wheel-side*barrelRadius*Math.cos(t*tau),y+side*.012*t,hub+barrelRadius*Math.sin(t*tau)];
    for(let j=0;j<64;j++) rod(colour,coil(j/8),coil((j+1)/8),.005,4,.005,false);
    const wrap=(t: number)=>{
      const u=arc+t*(side*Math.PI-arc);
      return [stock+drumRadius*Math.cos(u),port+drumRadius*Math.sin(u),z];
    };
    for(let j=0;j<12;j++) rod(colour,wrap(j/12),wrap((j+1)/12),.005,5,.005,false);
    for(const u of [x,at(0)[0]]) {
      rod(walnut,[u,y,modelBase],[u,y,z-.019],.015,7);
      rod(brass,[u,y,z-.019],[u,y,z+.013],.02,9);
      rod(gold,[u,y,z+.013],[u,y,z+.018],.011,7);
    }
    use('11','paint',null,'workshop-line'+i);
    rod(i?teal:red,at(.212),at(.252),.009,8);
    for(const t of [.213,.243]) rod(gold,at(t),at(t+.006),.011,8);
  }
}

function rotateLid(mesh: Mesh,pivot: number,height: number,angle: number) {
  const r=Math.sin(angle),d=1-Math.cos(angle);
  mesh.rotation.x=angle;
  mesh.position.set(0,d*height-r*pivot,-d*pivot-r*height);
}

// A carved rose in relief. On the unfinished blank, two rays still carry
// pencil lines rather than a full bevel.
function rose(face: ShipKit['face'],point: Point,size: number,blank=false) {
  const tip=(i: number)=>point(size*Math.cos(i*tau/16)*(i%2?.372:i%4?.785:1),
    size*Math.sin(i*tau/16)*(i%2?.372:i%4?.785:1),0);
  for(let i=0;i<16;i++) {
    const colour=blank?(i>11?oak:i%2?pine:brass):(i%2?gold:brass);
    face(colour,tip(i),tip(i+1),point(0,0,size*.19));
  }
}

function starBox({use,rod,box,face}: ShipKit) {
  const x=starS,y=starP+.223, lo=x-.208, hi=x+.208;
  use('11','boards',null,'detail');
  box(walnut,lo,hi,starP,y+.223,top,top+.023);
  for(const u of [lo,hi-.024]) box(oak,u,u+.024,starP,y+.223,top+.023,starH);
  for(const v of [starP,y+.199]) box(oak,lo+.024,hi-.024,v,v+.024,top+.023,starH);
  use('11','paint',null,'detail');
  box(blue,lo+.024,hi-.024,y-.199,y+.199,top+.023,top+.03);
  for(const sign of [-1,1]){
    const u=x+.135*sign;
    rod(brass,[u-.041,starP,starH],[u+.041,starP,starH],.012,8);
  }
  // The miniature pedestal has a pair of concave cradles but no bottle.
  const plinth=top+.074;
  box(brass,x-.161,x+.161,y-.102,y+.102,top+.03,top+.042);
  box(walnut,x-.148,x+.148,y-.094,y+.094,top+.042,plinth);
  for(const u of [x-.093,x+.093]) {
    const seat=(i: number,w: number,level=false)=>[u+w,y+.015*i,plinth+(level?0:.068-Math.sqrt(.004096-(.015*i)**2))];
    for(let i=-4;i<4;i++) {
      for(const w of [-.022,.022]) face(gold,seat(i,w,true),seat(i+1,w,true),seat(i+1,w),seat(i,w));
      face(pine,seat(i,-.022),seat(i+1,-.022),seat(i+1,.022),seat(i,.022));
    }
    for(const i of [-4,4]) face(brass,seat(i,-.022),seat(i,.022),seat(i,.022,true),seat(i,-.022,true));
  }
  box(brass,x-.035,x+.035,y+.223,y+.232,top+.09,top+.157);
  use('11','paint',null,'workshop-star');
  box(walnut,lo,hi,starP,y+.223,starH,starH+.035);
  box(teal,lo+.02,hi-.02,y-.198,y+.198,starH+.035,starH+.042);
  rose(face,(u,v,w)=>[x+u,y+v,starH+.042+w],.168);
  box(blue,lo+.032,hi-.032,y-.185,y+.185,starH-.007,starH);
  rose(face,(u,v,w)=>[x+u,y+v,starH-.007-w],.117);
  box(gold,x-.031,x+.031,y+.223,y+.235,starH+.002,starH+.031);
}

function workbench({use,box,face,rod}: ShipKit) {
  use('11','boards',null,'detail');
  for(const x of [a+.105,b-.105]) {
    for(const y of [p+.13,q-.13]) {
      box(walnut,x-.058,x+.058,y-.057,y+.057,h,top-.099);
      box(oak,x-.065,x+.065,y-.064,y+.064,h+.084,h+.149);
    }
    box(oak,x-.046,x+.046,p+.13,q-.13,h+.175,h+.269);
  }
  box(walnut,a+.089,b-.089,q-.121,q-.066,top-.251,top-.099);
  box(oak,a,b,p,q-.125,top-.099,top);
  // Dog holes bored through the front rail. The inside wall meets the
  // finished upper edge of each hole without a dark disc on top.
  use('11','paint',null,'detail');
  const step=(b-a)/14;
  for(let j=0;j<14;j++) {
    const x=a+(j+.5)*step,y=q-.0625;
    const edge=(i: number,hole?: boolean,z=top)=>{
      const u=Math.cos(i*tau/8),v=Math.sin(i*tau/8),r=Math.max(Math.abs(u),Math.abs(v));
      return [x+(hole?.019:step*.5/r)*u,y+(hole?.019:.0625/r)*v,z];
    };
    for(let i=0;i<8;i++) {
      face(oak,edge(i),edge(i+1),edge(i+1,true),edge(i,true));
      face(shadow,edge(i,true),edge(i+1,true),edge(i+1,true,top-.099),edge(i,true,top-.099));
      face(walnut,edge(i,false,top-.099),edge(i,true,top-.099),edge(i+1,true,top-.099),edge(i+1,false,top-.099));
    }
  }
  face(walnut,[a,q,top],[b,q,top],[b,q,top-.099],[a,q,top-.099]);
  for(const x of [a,b]) face(oak,[x,q-.125,top],[x,q,top],[x,q,top-.099],[x,q-.125,top-.099]);
  for(const x of [a+.125,b-.125]) rod(brass,[x,q-.066,top-.174],[x,q-.058,top-.174],.021,8);
}

function fittings({use,box,face,rod}: ShipKit) {
  // Bent knees thicken as they meet the beams. Stay up at the deckhead
  // until the curve is well outboard of the walking route.
  use('11','boards',null,'detail');
  for(const x of [a-.262,b+.192]) {
    const knee=(i: number,u: number,v: number)=>{
      const t=i/10,y=-halfWidth('hold',x+u)-.14*t;
      return [x+u,y+1.19*t**5+v*(1-t),h+2.35*(1-(1-t)**2)-v*t];
    };
    for(let i=0;i<10;i++) {
      for(const u of [-.074,.074]) face(walnut,knee(i,u,0),knee(i+1,u,0),knee(i+1,u,.118),knee(i,u,.118));
      for(const v of [0,.118]) face(oak,knee(i,-.074,v),knee(i,.074,v),knee(i+1,.074,v),knee(i+1,-.074,v));
    }
  }
  box(walnut,a,b,-3.214,-3.164,h,-2.672);
  for(let j=0;j<15;j++) {
    const x=a+j*(b-a)/15;
    box(j%3?teal:blue,x,x+(b-a)/15-.004,-3.164,-3.112,top-.045,-2.698);
  }
  box(oak,a+.024,b-.024,-3.16,-2.934,-2.836,-2.79);
  box(walnut,a+.024,b-.024,-3.152,-3.069,top+.009,top+.09);
  use('11','paint',null,'detail');
  // A carved blank hangs beside the keeper. Its lower pair of rays
  // still carry the flat brown of the stock.
  rose(face,(u,v,w)=>[starS+u,-3.112+w,-3.242+v],.29,true);
  for(const x of [5.868,6.17,6.472]) {
    box(oak,x-.011,x+.011,-3.112,-3.018,-3.195,-3.141);
    rod(gold,[x,-3.001,-3.17],[x,-2.995,-3.17],.01,6);
  }
  box(walnut,5.84,6.5,-3.018,-3.001,-3.201,-3.135);
  // The tangs pass between the lips. Each wider brass ferrule bears on both.
  for(const y of [-3.094,-3.039]) box(oak,5.881,6.459,y,y+.023,-3.194,-3.169);
  for(let i=0;i<8;i++) {
    const x=5.907+i*.075,y=-3.055;
    const axis=(z: number)=>[x,y,z], width=.013+.004*(i%4);
    rod(i%2?walnut:oak,axis(-3.146),axis(-2.967),.023,7,.032);
    rod(pine,axis(-2.967),axis(-2.941),.032,7,.025);
    rod(brass,axis(-3.169),axis(-3.146),.024,8);
    rod(ink,axis(-3.248),axis(-3.169),.011,7);
    const z=-3.42-.028*(i%3);
    box(steel,x-width,x+width,y-.005,y+.005,z,-3.229);
    face(ivory,[x-width,y+.005,z],[x+width,y+.005,z],[x+width,y,z-.018],[x-width,y,z-.018]);
  }
  // Hanging brass calipers and a turned mallet.
  const hinge=[5.561,-3.044,-3.149];
  rod(gold,[5.561,-3.112,-3.149],[5.561,-3.022,-3.149],.042,10);
  for(const side of [-1,1]) {
    const tip=[hinge[0]+side*.128,hinge[1],-3.482];
    rod(brass,hinge,tip,.023,6,.013);
    rod(gold,tip,[hinge[0]+side*.109,hinge[1],-3.522],.013,6,.002);
  }
  rod(oak,[5.39,-2.969,-2.754],[5.836,-2.969,-2.754],.029,7);
  rod(walnut,[5.46,-3.081,-2.744],[5.46,-2.911,-2.744],.046,8);
  // The caged lantern is directly above the bench, not the passage.
  const lamp=(z: number)=>[5.465,-2.515,z];
  rod(brass,lamp(-2.761),lamp(-2.55),.011,6);
  rod(gold,lamp(-2.814),lamp(-2.761),.122,10,.038);
  rod([5,2.4,.54],lamp(-2.988),lamp(-2.814),.082,10);
  rod(brass,lamp(-3.027),lamp(-2.988),.07,10,.122);
  for(let j=0;j<6;j++) {
    const point=(z: number)=>[5.465+.105*Math.cos(tau*j/6),-2.515+.105*Math.sin(tau*j/6),z];
    rod(brass,point(-2.988),point(-2.814),.009,5);
  }
}

function shavings({face,rod}: ShipKit) {
  const pencil=(t: number)=>[starS+t,-2.181+.119*t,top+.011];
  rod(red,pencil(-.144),pencil(.144),.011,6,.011,false);
  for(const side of [-1,1]) {
    rod(pine,pencil(side*.144),pencil(side*.176),.011,6,.003,false);
    rod(ink,pencil(side*.176),pencil(side*.183),.003,6,.001);
  }
  // Curled ribbons with a flat cut end, left by the plane.
  for(let i=0;i<19;i++) {
    const x=i<12?5.397+i*.093+.022*Math.cos(8*i):5.636+(i-12)*.145;
    const y=(i<12?-2.181:-2.919)+.027*Math.sin(1.81*i);
    const r=.024+.014*Math.sin(i*5.17);
    const at=(j: number,w: number)=>{
      const t=j/18, angle=t*tau*(1.38+.48*Math.cos(3*i));
      const u=r*(1-.4*t)*Math.sin(angle), v=.056*(t-.5)+w;
      return [x+u*Math.cos(i)-v*Math.sin(i),y+u*Math.sin(i)+v*Math.cos(i),top+r*(1.03-(1-.4*t)*Math.cos(angle))];
    };
    for(let j=0;j<18;j++) face(i%2?pine:ivory,at(j,0),at(j,.019),at(j+1,.019),at(j+1,0));
  }
}

export function workshopRoom(kit: ShipKit) {
  workbench(kit);
  wheelModel(kit);
  starBox(kit);
  fittings(kit);
  shavings(kit);
}

export function updateWorkshop(parts: Parts,{actions={}}: DeckFrame={}) {
  const {modelHelm=0,cover=0,star=0}=actions;
  const angle=modelHelm*tau/12, travel=angle*drumRadius;
  for(const mesh of parts) {
    const id=mesh.userData.shipPart;
    if(id==='workshop-cover') rotateLid(mesh,coverP,coverH,cover*1.74);
    if(id==='workshop-star') rotateLid(mesh,starP,starH,star*1.81);
    if(id==='workshop-wheel') {
      const theta=travel/barrelRadius,c=1-Math.cos(theta),r=Math.sin(theta);
      mesh.rotation.z=theta;
      mesh.position.set(c*wheel+r*hub,c*hub-r*wheel,0);
    }
    if(id==='workshop-rudder') {
      const c=1-Math.cos(angle),r=Math.sin(angle);
      mesh.rotation.y=angle;
      mesh.position.set(c*stock+r*port,0,-c*port+r*stock);
    }
    if(id.startsWith('workshop-line')) {
      const {side,dx,dy}=leads[Number(id.at(-1))];
      mesh.position.set(side*travel*dx,0,-side*travel*dy);
    }
  }
}
