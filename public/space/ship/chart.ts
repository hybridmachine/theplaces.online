import type {ShipKit, DeckFrame, Parts, Point} from './model.ts';
import {required} from '../../../shared/guards.ts';
// The working chart faces aft. Paper coordinates are millimetres, x to
// port and y towards the reader. The flat enlargement shares these marks.
import {LAKESIDE_INTERIOR} from '../../../shared/lakeside-interior.ts';
import {OBSTACLES} from '../../../shared/ship-plan.ts';
import {SHEETS} from '../../../shared/ship-living.ts';

const table=required(OBSTACLES.find(o=>o.id==='chart-table'), 'chart-table');
const top=table.h+table.height, s=(table.s0+table.s1)/2, p=(table.p0+table.p1)/2;
const tau=Math.PI*2, ivory=[1,.83,.53], gold=[1,.61,.16], brass=[.63,.29,.058];
const walnut=[.22,.067,.024], oak=[.47,.18,.057], dark=[.066,.025,.012];
const navy=[.013,.058,.152], ink=[.011,.027,.049], red=[.62,.041,.016], teal=[.028,.29,.31];

// Survey of the six vertices along the free hem of throw-daybed, in
// millimetres from the bed centre. Enlarge its ripples like a relief map.
// The mesh test resamples the original drape so changing it prompts a resurvey.
const hem=[[440,-434.28],[524,-419.88],[608,-436.40],[692,-415.78],[776,-431.26],[860,-416.48]];
const fixture=(id: string)=>required(LAKESIDE_INTERIOR.furniture.find(f=>f.id===id)?.at, id);
const [a,d]=fixture('daybed');
function landmark(id: string) {
  const [x,y]=fixture(id);
  return [Math.round(188*(x-a+.31)),Math.round(188*(d-y-.73))];
}
export const CHART={
  centre:[s,p,top+.018],
  // An asymmetric pair prevents a second registration half a turn away.
  pins:[[-415,0],[404,95]],
  coast:hem.map(([x,y])=>[Math.round((x-650)*1.19),Math.round(-90-5*(y+426))]),
  eye:landmark('telescope'),stool:landmark('sky-obs-stool'),
  depths:[[-250,57,2],[-158,13,5],[-47,200,8],[44,-26,4],[143,103,7],[243,9,3]],
  bottle:[[-240,-94],[-222,-147],[-177,-168],[88,-168],[136,-143],[158,-80],
    [217,-80],[217,10],[158,10],[136,89],[88,114],[-177,114],[-222,93],[-240,40],[-240,-94]],
  route:[[-184,34],[-116,-33],[-40,-13],[62,-75],[152,-187],[249,-208]]
};

// A narrow painted stroke with a shared edge at every bend. No overlapping
// rectangle caps on the reverse side of the star plate or the chart.
function pen(face: ShipKit['face'],point: Point) {
  function line(c: readonly number[],width: number,z: number,path: readonly (readonly number[])[]) {
    let previous;
    const closed=path[0][0]===path[path.length-1][0] && path[0][1]===path[path.length-1][1];
    for(let i=0;i<path.length;i++) {
      const [x,y]=path[i];
      const [u,v]=path[i-1]??(closed?path.at(-2):path[i]);
      const [w,t]=path[i+1]??(closed?path[1]:path[i]);
      const k=width*.5/Math.hypot(w-u,t-v), dx=(t-v)*k, dy=(u-w)*k;
      const next=[point(x+dx,y+dy,z),point(x-dx,y-dy,z)];
      if(previous) face(c,previous[0],previous[1],next[1],next[0]);
      previous=next;
    }
  }
  function ring(c: readonly number[],x: number,y: number,r: number,width: number,z: number,n=36) {
    const at=(i: number,t: number)=>point(x+t*Math.cos(i*tau/n),y+t*Math.sin(i*tau/n),z);
    for(let i=0;i<n;i++) {
      if(width>=r) face(c,point(x,y,z),at(i+1,r),at(i,r));
      else face(c,at(i,r),at(i,r-width),at(i+1,r-width),at(i+1,r));
    }
  }
  function star(c: readonly number[],x: number,y: number,r: number,z: number) {
    const at=(i: number)=>point(x+r*(i%2?.24:i%4?.6:1)*Math.cos(i*tau/16),
      y+r*(i%2?.24:i%4?.6:1)*Math.sin(i*tau/16),z);
    for(let i=0;i<16;i++) face(i%2?c:brass,point(x,y,z),at(i+1),at(i));
  }
  return {line,ring,star};
}

function paper(x: number,y: number,z: number) {
  return [s+y/1000,p+x/1000,top+z/1000];
}

function chart({use,box,rod,face}: ShipKit) {
  const {line,ring,star}=pen(face,paper);
  const {coast,pins,eye,stool,bottle,route,depths}=CHART;
  use('06','paint',null,'detail');
  box(ivory,s-.49,s+.49,p-.5,p+.5,top,top+.006);
  for(const [x,y] of pins) {
    rod(brass,paper(x,y,6),paper(x,y,35),.011,12,.009);
    rod(gold,paper(x,y,35),paper(x,y,40),.009,12,.006);
  }
  for(let i=-450;i<=450;i+=75) {
    line([.67,.51,.31],1.6,7,[[i,-480],[i,480]]);
    line([.67,.51,.31],1.6,8,[[-490,i],[490,i]]);
  }
  for(const x of [-1,1]) for(const y of [-1,1]) {
    rod(brass,paper(452*x,444*y,6),paper(452*x,444*y,30),.034,10,.027);
    rod(gold,paper(452*x,444*y,30),paper(452*x,444*y,39),.026,10,.022);
  }
  line(ink,5,10,coast);
  ring(red,...eye as [number, number],32,5,10);
  ring(ink,...stool as [number, number],23,4,10);
  ring(brass,0,0,389,3,10,80);
  for(let j=0;j<72;j++) {
    const radial=(r: number)=>[Math.cos(tau*j/72)*r,Math.sin(tau*j/72)*r];
    if(j%36) line(ink,3,10,[radial(395),radial(j%6===0?425:408)]);
  }
  star(navy,-376,-363,67,11);
  for(const sheet of SHEETS) {
    use('06','paint',null,'chart-'+sheet);
    const night=sheet==='night';
    const ground=night?navy:sheet==='depth'?[.58,.86,.81]:[.97,.8,.52];
    const edge=night?gold:ink;
    ring(ground,0,0,379,379,15,80);
    ring(brass,0,0,371,4,16,80);
    ring(edge,0,0,360,2,16,80);
    // Two pierced wings of the tracing and a brass thumb tab.
    for(const [x,y] of pins) {
      line(brass,18,17,[[x*.88,y*.88],[x*.945,y*.945]]);
      ring(gold,x,y,27,10,18,16);
    }
    line(brass,42,17,[[0,369],[0,421]]);
    ring(gold,0,421,21,21,18,16);
    ring(navy,0,420,10,10,19,12);
    if(night) {
      line([.26,.52,.68],8,17,bottle);
      for(let i=0;i<route.length-1;i++) {
        const [x,y]=route[i],[u,v]=route[i+1];
        const at=(t: number)=>[x+t*(u-x),y+t*(v-y)];
        for(let j=0;j<3;j++) line(ivory,7,19,[at(j/3),at((j+.60)/3)]);
      }
      for(const [x,y] of [[-170,-225],[-261,135],[172,205],[-84,258],[46,226],route[route.length-1]])
        star(gold,x,y,24,21);
    } else {
      // The same hem is the near shore on both daylight sheets.
      for(let i=0;i<coast.length-1;i++) {
        const [x,y]=coast[i], [u,v]=coast[i+1];
        face(sheet==='depth'?teal:[.43,.51,.18],paper(x,y,17),paper(u,v,17),
          paper(u,v-44,17),paper(x,y-44,17));
      }
      line(ink,7,19,coast);
      for(const step of [20,37]) line(teal,3,18,coast.map(([x,y])=>[x,y+step]));
      if(sheet==='depth') {
        // Sounding numerals follow a seven-segment hydrographic stencil.
        const strokes=[[[0,0],[1,0]],[[1,0],[1,1]],[[1,1],[1,2]],[[1,2],[0,2]],
          [[0,2],[0,1]],[[0,1],[0,0]],[[0,1],[1,1]]];
        for(const [x,y,value] of depths) {
          const mask=[0,0,91,79,102,109,125,7,127][value];
          // Leave a paper bridge at each junction of the stencil.
          strokes.forEach(([[a,b],[u,v]],j)=>{
            if(!(mask & 1<<j)) return;
            const at=(t: number)=>[x+18*(a-.5)+t*(u-a),y+18*(b-1)+t*(v-b)];
            line(navy,5,21,[at(3),at(15)]);
          });
        }
      } else {
        for(const [x,y] of coast.slice(1,5)) {
          line(ink,4,19,[[x-28,y-63],[x,y-96],[x+29,y-63]]);
          line(brass,4,19,[[x-12,y-56],[x,y-75],[x+12,y-56]]);
        }
        star(red,178,159,60,19);
        ring(brass,178,159,46,4,18);
      }
    }
    // The Great Brass Eye and its stool sit on the same bearing as upstairs.
    ring(edge,...eye as [number, number],43,7,22);
    ring(red,...eye as [number, number],19,19,22,16);
    ring(edge,...stool as [number, number],24,6,22,16);
  }
}

export function updateChart(meshes: Parts,{actions={}}: DeckFrame={}) {
  const angle=(actions.chartAngle??0)*Math.PI/180;
  const c=Math.cos(angle), r=Math.sin(angle);
  for(const mesh of meshes) {
    const part=mesh.userData.shipPart;
    if(!part.startsWith('chart-')) continue;
    mesh.userData.hidden=!!actions.chartLift || part!=='chart-'+(actions.chart??'coast');
    mesh.rotation.y=-angle;
    // Raise the sheet above both pegs before turning it on its centre.
    mesh.position.set(s-c*s-r*p,angle===0?0:.03,-p+c*p-r*s);
  }
}

function desk({use,box,rod,face}: ShipKit) {
  const {s0:a,s1:b,p0:l,p1:r,h}=table;
  use('06','boards',null,'detail');
  // A bowed front rail follows the full width of the chart case.
  const edge=(i: number,z: number)=>[b-.087*(i/6)**2,p+(r-l)*i/12,z];
  const back=(i: number,z: number)=>[a,edge(i,z)[1],z];
  for(let i=-6;i<6;i++) {
    face(oak,back(i,top),edge(i,top),edge(i+1,top),back(i+1,top));
    face(walnut,back(i+1,top-.086),edge(i+1,top-.086),edge(i,top-.086),back(i,top-.086));
    for(const [c,u,v] of [[walnut,0,.022],[gold,.022,.031],[walnut,.031,.086]] as const)
      face(c,edge(i,top-u),edge(i,top-v),edge(i+1,top-v),edge(i+1,top-u));
  }
  for(const i of [-6,6]) face(oak,back(i,top),edge(i,top),edge(i,top-.086),back(i,top-.086));
  face(walnut,[a,l,top],[a,r,top],[a,r,top-.086],[a,l,top-.086]);
  for(const x of [a+.088,b-.16]) for(const y of [l+.098,r-.098]) {
    rod(walnut,[x,y,h],[x,y,h+.35],.044,8,.069);
    rod(brass,[x,y,h+.034],[x,y,h+.055],.052,8);
    rod(oak,[x,y,h+.31],[x,y,h+.363],.08,8,.077);
  }
  box(dark,a+.047,b-.123,l+.068,r-.068,h+.363,top-.086);
  for(let j=0;j<4;j++) for(const y of [p-.344,p+.344]) {
    const z=h+.433+j*.118;
    box((j%2)?walnut:oak,b-.123,b-.081,y-.333,y+.333,z-.055,z+.055);
    // Cut the pull into the moulded lip. The dark field is the recess.
    box(dark,b-.081,b-.078,y-.098,y+.098,z-.033,z+.033);
    box(brass,b-.078,b-.053,y-.098,y+.098,z+.009,z+.033);
    box(gold,b-.053,b-.049,y-.098,y+.098,z+.009,z+.017);
    box(ivory,b-.081,b-.076,y-.271,y-.152,z-.022,z+.022);
    for(let n=0;n<=j;n++) {
      const v=y-.25+n*.024;
      face(ink,[b-.075,v,z-.014],[b-.075,v+.004,z-.014],[b-.075,v+.012,z+.014],[b-.075,v+.008,z+.014]);
    }
  }
}

function instruments({use,rod,box,face}: ShipKit) {
  use('06','paint',null,'detail');
  // A marine clock cradled in a hinged mahogany case.
  const x=s-.26,y=p+.63;
  box(walnut,x-.121,x+.121,y-.117,y+.117,top,top+.091);
  box(dark,x-.116,x+.116,y-.112,y+.112,top+.091,top+.101);
  box(oak,x-.144,x-.121,y-.114,y+.114,top+.033,top+.318);
  box(walnut,x-.121,x-.116,y-.092,y+.092,top+.126,top+.296);
  for(const dir of [-1,1]) {
    rod(brass,[x,y+dir*.089,top+.112],[x,y+dir*.114,top+.112],.012,6);
    rod(gold,[x-.122,y+dir*.048,top+.099],[x-.122,y+dir*.092,top+.099],.009,7);
  }
  rod(brass,[x,y,top+.101],[x,y,top+.145],.099,28);
  rod(ivory,[x,y,top+.145],[x,y,top+.149],.086,28);
  const dial=pen(face,(u,v,h)=>[x+v/1000,y+u/1000,top+h/1000]);
  for(let i=0;i<12;i++) {
    const at=(r: number)=>[r*Math.cos(i*tau/12),r*Math.sin(i*tau/12)];
    dial.line(ink,i%3?4:7,151,[at(i%3?64:56),at(78)]);
  }
  dial.line(ink,7,153,[[-23,-31],[0,0],[56,-18]]);
  dial.ring(red,0,0,7,7,154,10);

  // Both points of the dividers rest on the wood.
  const pivot=[s+.101,p+.619,top+.021];
  for(const side of [-1,1]) {
    const point=[s+.347,p+.619+.081*side,top+.003];
    rod(gold,pivot,point,.015,7,.002);
  }
  rod(brass,[pivot[0],pivot[1],top],[pivot[0],pivot[1],top+.041],.033,12);
  rod(gold,[pivot[0],pivot[1],top+.041],[pivot[0],pivot[1],top+.049],.015,8);
  for(const [i,v] of [p-.68,p-.569].entries()) {
    const point=(t: number)=>[s-.468+t,v,top+.047];
    const len=i?.512:.577;
    rod(ivory,point(0),point(len),.047,14);
    rod(oak,point(len),point(len+.004),.033,12);
    rod(ink,point(len+.004),point(len+.008),.017,12);
    rod(red,point(.217),point(.245),.052,14);
  }
  const penX=s+.31,penY=p-.61;
  box(brass,penX-.085,penX+.085,penY-.085,penY+.085,top,top+.014);
  rod(navy,[penX,penY,top+.014],[penX,penY,top+.097],.065,8,.048);
  rod(gold,[penX,penY,top+.097],[penX,penY,top+.122],.04,10);
  rod(ink,[penX,penY,top+.122],[penX,penY,top+.125],.026,10);

  // A caged lantern hangs above the rolls, within the table footprint.
  const lamp=(h: number)=>[s-.31,p-.596,h];
  rod(brass,lamp(-.425),lamp(-.1),.012,6);
  rod(gold,lamp(-.484),lamp(-.417),.123,10,.041);
  rod([3.5,1.83,.36],lamp(-.668),lamp(-.484),.087,10,.078);
  rod(brass,lamp(-.706),lamp(-.668),.084,10,.127);
  for(let i=0;i<6;i++) {
    const at=(h: number)=>[s-.31+.104*Math.cos(tau*i/6),p-.596+.104*Math.sin(tau*i/6),h];
    rod(brass,at(-.668),at(-.484),.009,5);
  }
}

function starPlate({use,rod,face,box,panel}: ShipKit) {
  use('06','paint',null,'detail');
  const y=3.414,z=-.822;
  rod(walnut,[11.65,y,z],[11.695,y,z],.518,48);
  rod(gold,[11.695,y,z],[11.713,y,z],.504,48);
  rod(navy,[11.713,y,z],[11.719,y,z],.482,48);
  const {line,ring,star}=pen(face,(u,v,h)=>[11.719+h/1000,y+u/1000,z-v/1000]);
  for(const r of [144,284,437]) ring(brass,0,0,r,4,3,48);
  for(let i=0;i<36;i++) {
    const at=(r: number)=>[r*Math.cos(tau*i/36),r*Math.sin(tau*i/36)];
    line(gold,6,4,[at(i%3?451:396),at(471)]);
    if(i%3===0) line([.1,.24,.37],3,5,[at(50),at(394)]);
  }
  for(const path of [
    [[-376,23],[-237,-112],[-139,-54],[-69,-176],[32,-145],[23,-247],[138,-190],[215,-299]],
    [[-272,79],[-104,120],[-164,226],[11,365],[77,298],[130,337]],
    [[89,125],[214,187],[311,88],[293,-49],[147,-27],[87,-92]]
  ]) {
    line([.38,.49,.49],4,7,path);
    for(const [x,v] of path) star(ivory,x,v,18,9);
  }
  star(gold,0,0,69,8);
  // The volumes to the left balance the plate. Their bindings repeat on
  // the far bulkhead beside the rolled coastal survey.
  for(const [wall,dir,offset] of [[11.65,1,2.24],[16.95,-1,2.35]]) {
    const end=wall+dir*.184;
    const board=(c: readonly number[],a: number,b: number,...limits: [number, number, number, number])=>box(c,Math.min(a,b),Math.max(a,b),...limits);
    board(oak,wall,end,offset-.071,offset+.58,-1.329,-1.284);
    for(let j=0;j<7;j++) {
      const v=offset+j*.071, cap=-1.05+.053*(j%3);
      board([navy,red,walnut,teal][j%4],wall,end-dir*.019,v,v+.067,-1.284,cap);
      for(const level of [-1.235,cap-.043])
        board(gold,end-dir*.019,end-dir*.015,v,v+.067,level,level+.012);
    }
  }
  use('06','papers',null,'detail');
  const sheet=(y: number,h: number)=>[16.94,y,h];
  // A survey pinned to the forward wall is visible looking back to the mess.
  panel('map',ivory,[sheet(3.91,-1.51),sheet(3.08,-1.51),sheet(3.08,-.48),sheet(3.91,-.48)]);
  use('06','paint',null,'detail');
  for(const h of [-1.51,-.48]) rod(oak,sheet(3.04,h),sheet(3.95,h),.025,8);
}

function surveyRack({rod,box,face}: ShipKit) {
  // The brass sextant hangs beside the chronometer. Two pins hold its
  // graduated limb away from the hull and clear of the window jamb.
  const pivot=[12.32,4.057,-.59];
  const polar=(i: number,r: number,y=pivot[1])=>[pivot[0]+r*Math.sin(i*tau/144),y,pivot[2]-r*Math.cos(i*tau/144)];
  for(const i of [-12,0,12]) rod(brass,pivot,polar(i,.672),.018,7,.026);
  for(const i of [-10,10]) rod(walnut,polar(i,.643,4.069),polar(i,.643,4.208),.022,8);
  for(let i=-12;i<12;i++) {
    face(gold,polar(i,.615),polar(i,.684),polar(i+1,.684),polar(i+1,.615));
    rod(brass,polar(i,.356),polar(i+1,.356),.012,6,.012,false);
    rod(ink,polar(i,i%4?.652:.627,4.053),polar(i,.682,4.053),.003,4,.003,false);
  }
  rod(walnut,polar(0,0,4.205),polar(0,0,4.038),.044,10);
  rod(gold,polar(0,0,4.038),polar(0,0,4.023),.038,10);
  rod(navy,polar(0,0,4.023),polar(0,0,4.013),.02,10);
  rod(brass,polar(0,0,4.03),polar(5,.719,4.03),.014,7);
  // Spare rolls sit behind two retaining bars above the skirting.
  for(let i=0;i<6;i++) {
    const x=16.139+i*.122, z=-.61-(i*17%5)*.087;
    const axis=(h: number)=>[x,4.175,h];
    rod(i%2?ivory:[.79,.57,.32],axis(-1.66),axis(z),.049,9);
    rod(walnut,axis(z),axis(z+.003),.033,9);
    rod(i%3?red:teal,axis(z-.095),axis(z-.073),.053,9);
  }
  box(oak,16.08,16.812,4.087,4.28,-1.71,-1.66);
  for(const x of [16.059,16.833]) box(walnut,x-.021,x+.021,4.079,4.285,-1.71,-1.041);
  for(const h of [-1.123,-1.536]) rod(gold,[16.08,4.095,h],[16.812,4.095,h],.014,7);
}

export function chartRoom(kit: ShipKit) {
  desk(kit);
  chart(kit);
  instruments(kit);
  starPlate(kit);
  surveyRack(kit);
}
