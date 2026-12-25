import type {ShipKit} from './model.ts';
// Main top. Keep the rails and sight marks on the platform perimeter.
// The visitor can pan from anywhere inside it without moving the walker.
import {DECKS} from '../../../shared/ship-plan.ts';

const blue=[.018,.066,.133], oak=[.58,.25,.079];
const gold=[.96,.59,.14], brass=[.66,.33,.055], ink=[.033,.018,.01];
const leather=[.235,.06,.022], yellow=[.83,.39,.035], lining=[.49,.154,.017];
const tau=2*Math.PI;

export function mainTop({use,box,rod,face,curve}: ShipKit) {
  const {h,polygon}=DECKS.lookout;
  use('shell');
  const half=.056;
  for(const [i,[x,p]] of polygon.entries()) {
    const [y,q]=polygon[(i+1)%polygon.length], across=x===y;
    // The next run owns the corner post. Join each bar to its near face.
    for(let j=0;j<4;j++) {
      const at=(v: number,z: number)=>[x+(y-x)*v,p+(q-p)*v,h+z];
      const [s,r]=at(j/4,0),w=j ? .031 : half;
      box(blue,s-w,s+w,r-w,r+w,h,h+(j ? .967 : 1.06));
      box(brass,s-w-.004,s+w+.004,r-w-.004,r+w+.004,h+.07,h+.093);
      if(!j) {
        box(gold,s-w-.006,s+w+.006,r-w-.006,r+w+.006,h+1.06,h+1.083);
      }
      const len=Math.hypot(y-x,q-p);
      rod(brass,at(j/4+w/len,.42),at((j+1)/4-(j===3?half:.031)/len,.42),.018,8,.018,false);
    }
    // An oak cap with a slim raised bead. Both stop at the newels.
    const cap=(t: number,lo: number,hi: number,c: readonly number[])=>{
      const a=across?t:-half,b=across?-half:t;
      box(c,Math.min(x,y)-a,Math.max(x,y)+a,Math.min(p,q)-b,Math.max(p,q)+b,h+lo,h+hi);
    };
    cap(.049,.967,1.04,oak);
    cap(.017,1.04,1.055,brass);
  }

  use('04','paint',null,'sling');
  // A tapered drawtube, dark leather barrel and two leather slings.
  const z=h+.776, y=-1.13;
  const sleeve=(c: readonly number[],a: number,b: number,r: number,R=r)=>rod(c,[a,y,z],[b,y,z],r,16,R,false);
  sleeve(brass,15.105,15.18,.034);
  sleeve(ink,15.085,15.105,.045);
  sleeve(gold,15.18,15.34,.045,.052);
  sleeve(leather,15.34,15.79,.059,.069);
  sleeve(brass,15.79,15.89,.075,.08);
  sleeve(gold,15.89,15.931,.086);
  rod([.028,.129,.154],[15.918,y,z],[15.925,y,z],.081,16);
  rod(ink,[15.085,y,z],[15.091,y,z],.044,16);
  for(const [a,r] of [[15.18,.054],[15.34,.065],[15.79,.076]])
    sleeve(gold,a-.01,a+.01,r);
  for(const s of [15.268,15.824]) {
    const strap=(t: number)=>[s,y+.091*Math.cos(t),z-.092*Math.sin(t)];
    curve(leather,.016,10,t=>strap(t*Math.PI),7);
    for(const side of [-1,1]) {
      const a=strap(side>0?0:Math.PI);
      rod(leather,a,[s,-1.25+side*.034,h+.986],.016);
    }
  }
  // The oiled coat lies folded over the opposite rail.
  for(let i=0;i<10;i++) {
    const x=16.12+i*.067;
    const fold=(u: number,v: number)=>[x+u*.067,1.25+.084*Math.cos(v),h+1.035+.09*Math.sin(v)+.012*Math.cos((i+u)*2.55)];
    for(let j=0;j<8;j++) {
      const a=j*tau/16,b=(j+1)*tau/16;
      face(yellow,fold(0,a),fold(1,a),fold(1,b),fold(0,b));
    }
    for(const side of [-1,1]) {
      const hem=(u: number)=>[x+u*.067,1.25+side*(.092+.018*Math.cos((i+u)*2.55)),
        h+.67+.11*side+.025*Math.cos((i+u)*1.4)];
      const a=side===1?0:Math.PI;
      face(i%4===1?lining:yellow,fold(0,a),hem(0),hem(1),fold(1,a));
      rod(lining,hem(0),hem(1),.008,5,.008,false);
    }
  }

  // The globe, telescope eye and two waves are incised on brass plates.
  for(const [i,s] of [15.29,15.52,15.75].entries()) {
    box(gold,s-.074,s+.074,-1.201,-1.186,h+.97,h+1.036);
    if(i===2) {
      for(const k of [-.01,.01])
        curve(ink,.003,16,t=>[s-.048+.096*t,-1.183,h+1.003+k+.007*Math.sin(2*tau*t)]);
    } else {
      curve(ink,.003,16,t=>[s+(i ? .041 : .023)*Math.cos(t*tau),-1.183,h+1.003+.022*Math.sin(t*tau)]);
      if(i) rod(ink,[s,-1.186,h+1.003],[s,-1.18,h+1.003],.011,8);
      else {
        rod(ink,[s-.022,-1.183,h+1.003],[s+.022,-1.183,h+1.003],.0025,6,.0025,false);
        rod(ink,[s-.008,-1.183,h+.983],[s+.008,-1.183,h+1.023],.0025,6,.0025,false);
      }
    }
  }
}
