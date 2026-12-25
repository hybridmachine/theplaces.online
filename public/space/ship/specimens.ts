import type {Mesh} from 'three';
import type {ShipKit, DeckFrame, Parts, Trace, Point} from './model.ts';
import {required} from '../../../shared/guards.ts';
// The naturalist's bench, in ship metres. The inset under the glass is a
// second scale of the same drawing as the specimen in the enamel tray.
import {OBSTACLES, OPENINGS} from '../../../shared/ship-plan.ts';
import {SAMPLES} from '../../../shared/ship-living.ts';

const cabinet=required(OBSTACLES.find(o=>o.id==='field-case'), 'field-case');
const port=required(OPENINGS.find(o=>o.id==='study-window'), 'study-window');
const top=cabinet.h+cabinet.height, centre=-3.29;
const tau=2*Math.PI, cos=Math.cos, sin=Math.sin;
const pine=[.036,.224,.145], sage=[.085,.38,.247], dark=[.018,.077,.055];
const honey=[.62,.245,.057], walnut=[.225,.071,.029], gold=[1.24,.665,.148], bronze=[.47,.182,.04];
const ink=[.016,.047,.068], blue=[.042,.19,.74], enamel=[1.45,1.4,1.14], paper=[1.3,.995,.57];
const ruby=[1,.04,.02], sky=[.56,1.5,1.72], rust=[.68,.15,.036];
const glass=[15.83,centre,-.988], mirror=[15.82,centre-.264,-1.07];
export const specimenTarget={surface:'living',at:[15.89,centre,-1.13],half:[.56,.67,.35],reach:2.1};
export const specimenView=[15.05,centre,-.73,Math.PI/2,-.53];
export const specimenClose=[15.4,centre,-.706,Math.PI/2,-.58];

function line(rod: ShipKit['rod'],c: readonly number[],r: number,n: number,path: Trace) {
  let a=path(0);
  for(let i=1;i<=n;i++) {
    const b=path(i/n);
    rod(c,a,b,r,4,r,false);
    a=b;
  }
}

// A brass reveal turns the existing square hull opening into a round port.
function porthole({face,rod}: ShipKit) {
  const s=(port.s0+port.s1)/2, p=port.p0+.097, h=port.h+port.height/2;
  const at=(i: number,r: number,depth=0)=>[s+r*cos(i*tau/32),p+depth,h+r*sin(i*tau/32)];
  const corner=(i: number)=>[s+.68*cos(i*tau/32)/Math.max(Math.abs(cos(i*tau/32)),Math.abs(sin(i*tau/32))),
    p,h+.605*sin(i*tau/32)/Math.max(Math.abs(cos(i*tau/32)),Math.abs(sin(i*tau/32)))];
  for(let i=0;i<32;i++) {
    face(pine,corner(i),corner(i+1),at(i+1,.54),at(i,.54));
    face(bronze,at(i,.54),at(i+1,.54),at(i+1,.5,.025),at(i,.5,.025));
    face(gold,at(i,.5,.025),at(i+1,.5,.025),at(i+1,.451,.025),at(i,.451,.025));
    face(honey,at(i,.451,.025),at(i+1,.451,.025),at(i+1,.45,-.088),at(i,.45,-.088));
    if(!(i%2)) rod(bronze,at(i,.477,.011),at(i,.477,.04),.014,6);
  }
  for(let i=0;i<4;i++) rod(honey,corner(4+8*i),corner(12+8*i),.023,6);
}

// Pressed fronds, paired drawings on the aft partition and the naturalist’s
// striped wipe over the edge of the worktop.
function keepsakes({use,rod,box,face,panel}: ShipKit) {
  const wall=required(OBSTACLES.find(o=>o.id==='living-11.6-starboard'), 'starboard wall').s1;
  for(const [y,r,z] of [[-3.064,.45,-.985],[-3.79,.167,-1.196],[-2.367,.139,-.847]]) {
    box(walnut,wall,wall+.025,y-r-.033,y+r+.033,z-r-.033,z+r+.033);
    use('07','papers',null,'detail');
    panel('botany',enamel,[[wall+.027,y-r,z-r],[wall+.027,y+r,z-r],[wall+.027,y+r,z+r],[wall+.027,y-r,z+r]]);
    use('07','paint',null,'detail');
    for(const side of [-1,1]) rod(gold,[wall+.03,y+side*r,z-r],[wall+.03,y+side*r,z+r],.009,6);
  }
  const x=15.83, p=centre+.507;
  rod(enamel,[x,p,top],[x,p,top+.143],.071,12,.091,false);
  rod(enamel,[x,p,top+.143],[x,p,top+.204],.091,12,.043,false);
  rod(blue,[x,p,top+.204],[x,p,top+.222],.048,12,.048,false);
  for(let j=-2;j<=2;j++) {
    const stem=(t: number)=>[x+.058*t*sin(j*5),p+.055*t*j,top+.17+t*(.51-.086*Math.abs(j))];
    rod(sage,stem(0),stem(1),.005,5,.002);
    for(let i=0;i<12;i++) {
      const [s,y,z]=stem(.21+i*.064);
      const w=(i%2?1:-1)*(.082-i*.005);
      face(i%3?[.52,.66,.097]:[.32,.59,.16],[s,y,z],[s-.009,y+w*.55,z+.052],
        [s-.032,y+w,z+.072],[s-.026,y+w*.63,z+.019]);
    }
  }
  const cloth=(i: number,j: number)=>[15.339+Math.max(0,7-j)*.071-.006*cos(i*1.5),
    centre-.544+i*.014,top+.014+.006*sin(i*1.5)-.044*Math.max(0,j-7)];
  for(let i=0;i<14;i++) for(let j=0;j<12;j++)
    face(i===2||i===10||j===10?rust:paper,cloth(i,j),cloth(i,j+1),cloth(i+1,j+1),cloth(i+1,j));
  const y=centre-.469, at=(z: number)=>[15.78,y,z];
  rod(gold,at(-.1),at(-.418),.01,7);
  rod(bronze,at(-.418),at(-.493),.048,8,.117);
  rod([4,2.1,.58],at(-.493),at(-.685),.082,10);
  rod(gold,at(-.685),at(-.722),.107,8,.078);
  for(let i=0;i<6;i++){
    const [u,v]=[15.78+.092*cos(i*tau/6),y+.092*sin(i*tau/6)];
    rod(bronze,[u,v,-.493],[u,v,-.685],.008,5);
  }
  for(let i=0;i<3;i++) {
    const a=15.948+i*.083, h=top+.238+.037*sin(5*i);
    box([rust,dark,ink][i],a,a+.075,centre-.627,centre-.387,top,h);
    for(const z of [top+.043,h-.044]) box(gold,a-.003,a+.078,centre-.631,centre-.383,z,z+.009);
  }
}

function casework({box,rod,use,panel}: ShipKit) {
  const {s0:a,s1:b,p0:p,p1:q,h}=cabinet;
  use('07','boards',null,'detail');
  box(walnut,a+.092,b-.03,p+.03,q-.03,h,h+.11);
  box(honey,a,b,p,q,top-.069,top);
  box(walnut,a+.01,a+.041,p+.012,q-.012,top-.089,top-.069);
  use('07','paint',null,'detail');
  box(dark,a+.078,b-.02,p+.02,q-.02,h+.11,top-.069);
  for(let i=0;i<3;i++) for(let j=0;j<5;j++) {
    const y=centre+(i-1)*.43, z=top-.172-j*.187;
    box((i+j)%3?pine:sage,a+.045,a+.078,y-.207,y+.207,z-.086,z+.086);
    box(dark,a+.039,a+.045,y-.079,y+.079,z-.028,z+.028);
    rod(gold,[a+.027,y-.072,z],[a+.027,y+.072,z],.011);
    for(const edge of [-.062,.062]) rod(bronze,[a+.027,y+edge,z],[a+.039,y+edge,z],.009);
  }
  // Upright case with shallow shelves. Light and dark boards show through
  // the pressed marine plants around the pinned botanical plate.
  box(pine,b-.045,b,p+.01,q-.01,top,-.264);
  for(const y of [p+.051,q-.051]) box(dark,b-.26,b-.045,y-.029,y+.029,top,-.259);
  for(const z of [-.864,-.372]) box(sage,b-.27,b-.045,p+.08,q-.08,z-.045,z);
  for(const side of [-1,1]) {
    for(let i=0;i<2;i++) {
      const y=centre+side*(.365+.151*i);
      const x=b-.155, z=-.864, neck=z+.24+.068*Number(i===0);
      rod(ink,[x,y,z],[x,y,z+.025],.072,10);
      rod(side===1?bronze:pine,[x,y,z+.025],[x,y,neck],.068,10,.065,false);
      rod(sky,[x,y,neck],[x,y,neck+.03],.065,10,.036,false);
      rod(honey,[x,y,neck+.03],[x,y,neck+.063],.033,9,.037);
      box(paper,x-.071,x-.059,y-.035,y+.035,z+.076,z+.15);
      rod(ink,[x-.071,y,z+.113],[x-.075,y,z+.113],.015,7);
    }
  }
  use('07','papers',null,'detail');
  panel('botany',enamel,[[b-.062,centre+.244,-.851],[b-.062,centre-.244,-.851],
    [b-.062,centre-.244,-.398],[b-.062,centre+.244,-.398]]);
  use('07','paint',null,'detail');
  for(const y of [centre-.214,centre+.214]) rod(gold,[b-.03,y,-.42],[b-.07,y,-.42],.013,6);
}

function instrument({rod,face,box,use}: ShipKit) {
  // Turned enamel dish, with a rolled cobalt lip and an open interior.
  const tray=(i: number,r: number,z: number)=>[15.81+r*cos(tau*i/24),centre+1.38*r*sin(tau*i/24),top+z];
  for(let i=0;i<24;i++){
    face(enamel,tray(i,0,.019),tray(i,.12,.019),tray(i+1,.12,.019));
    face(enamel,tray(i,.12,.019),tray(i,.17,.071),tray(i+1,.17,.071),tray(i+1,.12,.019));
    face(enamel,tray(i,.18,.071),tray(i,.125,0),tray(i+1,.125,0),tray(i+1,.18,.071));
    rod(blue,tray(i,.175,.071),tray(i+1,.175,.071),.007,8,.007,false);
  }
  for(const side of [-1,1]) {
    const y=centre+.268*side;
    const z=side===1?glass[2]:mirror[2]-.103;
    rod(bronze,[15.83,y,top],[15.83,y,top+.045],.081,14,.044);
    rod(gold,[15.83,y,top+.045],[15.83,y,z+(side===1?.038:0)],.014,8);
    rod(bronze,[15.83,y,z-.021],[15.83,y,z+.022],.028,8);
    if(side===1) {
      rod(gold,[15.83,y,z],[15.83,centre+.165,z],.019);
      rod(bronze,[15.83,centre+.179,z],[15.83,centre+.155,z],.027,8);
    }
  }
  const rim=(i: number,r: number,z: number)=>lens(r*cos(i*tau/32),r*sin(i*tau/32),z);
  for(let i=0;i<32;i++) {
    face(bronze,rim(i,.164,-.019),rim(i+1,.164,-.019),rim(i+1,.164,.015),rim(i,.164,.015));
    face(gold,rim(i,.164,.015),rim(i+1,.164,.015),rim(i+1,.143,.015),rim(i,.143,.015));
    face(honey,rim(i,.143,.015),rim(i+1,.143,.015),rim(i+1,.143,-.019),rim(i,.143,-.019));
    face(gold,rim(i,.143,-.019),rim(i+1,.143,-.019),rim(i+1,.164,-.019),rim(i,.164,-.019));
    if(i>=8&&i<=12 || i>=26&&i<=28)
      face(sky,rim(i,.131,.009),rim(i+1,.131,.009),rim(i+1,.124,.011),rim(i,.124,.011));
  }
  // The specimen tags hang from a horizontal rail behind the glass.
  for(const y of [centre-.523,centre+.523]) box(bronze,16.198,16.222,y-.012,y+.012,top,-.831);
  rod(gold,[16.21,centre-.552,-.867],[16.21,centre+.552,-.867],.012,8);
  use('07','metal',null,'specimen-mirror');
  rod(gold,[-.012,0,0],[.016,0,0],.084,20);
  rod(sky,[-.015,0,0],[-.012,0,0],.074,20);
}

// A single local basis gives the glass, highlights and illustrations the
// same tilt. The free aperture stays transparent until magnification.
const lens=(u: number,v: number,w: number)=>[glass[0]+.554*v-.833*w,centre-u,glass[2]+.833*v+.554*w];

const cardY=(name: string)=>centre+.332*(1-SAMPLES.indexOf(name));
function cards({use,face,rod,box}: ShipKit,name: string) {
  const p=cardY(name), x=16.21;
  use('07','paint',null,'specimen-card-'+name);
  box(paper,x-.004,x+.004,p-.153,p+.153,-1.218,-.917);
  const front=(u: number,v: number)=>[x-.007,p-u,v-1.067];
  for(const k of [-1,1]) {
    const u=k*.072;
    line(rod,blue,.005,10,t=>[x+.021*cos(t*tau),p-u,-.907+.061*sin(t*tau)]);
    // Sketch the found form and its imagined counterpart in different inks.
    if(name==='gilt') {
      line(rod,k<0?rust:ink,.003,21,t=>front(u+.05*t*cos(12*t),.068*t*sin(12*t)));
    } else if(name==='thread') {
      for(const j of [-1,1]) line(rod,j===1?rust:ink,.003,13,t=>
        front(u+.025*sin(13*t+j),-.078+t*.156));
    } else {
      for(const j of [-1,1]) line(rod,k<0?blue:pine,.003,9,t=>
        front(u+.025*cos(t*tau),j*.04+.034*sin(t*tau)));
    }
    if(k>0) for(let i=0;i<5;i++) rod(gold,front(u-.035+i*.016,.065),front(u-.032+i*.016,.089),.003,4);
    rod(ink,front(u-.043,-.106),front(u+.043,-.106),.003,4);
  }
  for(let i=0;i<7;i++) {
    const z=-1.134+i*.031;
    box(ink,x+.004,x+.006,p-.105,p+.091+.03*sin(i*5),z,z+.008);
  }
  rod(rust,[x+.004,p+.093,-1.163],[x+.011,p+.093,-1.163],.025,9);
}

// Reuse the same profile in the tray and under the lens. The expanding
// chambers meet at the centre and the gilt sits inside the open lip.
function shell({face,rod}: ShipKit,at: Point) {
  const shellPoint=(i: number,t: number)=>{
    const a=i*tau/56+.54*t, r=.097*(1-.66*t);
    return at(r*cos(a),r*sin(a),.016+.026*sin(Math.PI*t)+.003*sin(i*Math.PI/2));
  };
  for(let i=0;i<56;i++) {
    for(let j=0;j<5;j++) face(i%4===0?rust:i%4===1?honey:paper,
      shellPoint(i,j/5),shellPoint(i+1,j/5),shellPoint(i+1,(j+1)/5),shellPoint(i,(j+1)/5));
    const edge=(k: number)=>at(.097*cos(k*tau/56),.097*sin(k*tau/56),-.006);
    face(honey,edge(i),edge(i+1),shellPoint(i+1,0),shellPoint(i,0));
  }
  line(rod,enamel,.003,36,t=>at(.033*t*cos(tau*t),.033*t*sin(tau*t),.018));
  face([2.4,1.33,.087],at(-.026,-.021,.022),at(.024,-.017,.024),at(.018,.023,.023),at(-.017,.019,.022));
  face(gold,at(-.026,-.021,.022),at(.024,-.017,.024),at(.021,-.004,.026),at(.004,-.008,.028));
  // This pigment is picked out by the mirror and nearly lost in daylight.
  const stroke=(i: number,k: number)=>at(-.017+.0034*i,.005+.004*sin(.7*i)+k*.004,.031);
  for(let i=0;i<10;i++) face(sea,stroke(i,-1),stroke(i+1,-1),stroke(i+1,1),stroke(i,1));
}

const sea=[.016,.382,.83], plankton=[.22,1.52,1.38];
function sample(kit: ShipKit,name: string,zoom: boolean) {
  const {use,rod,face}=kit;
  use('07','paint',null,'specimen-'+(zoom?'lens-':'tray-')+name);
  const at=zoom ? (u: number,v: number,w: number)=>lens(1.12*u,1.12*v,w-.009) :
    (u: number,v: number,w: number)=>[15.81+.24*v-.86*w,centre-.76*u,top+.102+.712*v+.286*w];
  if(zoom) {
    const edge=(i: number)=>lens(.143*cos(tau*i/32),.143*sin(tau*i/32),-.018);
    for(let i=0;i<32;i++) face(name==='water'?ink:[.08,.174,.151],lens(0,0,-.018),edge(i),edge(i+1));
  } else {
    // A small blue cradle seats each specimen above the enamel.
    rod(blue,[15.81,centre,top+.019],[15.81,centre,top+.055],.049,10,.068);
    rod(ink,[15.81,centre,top+.055],[15.81,centre,top+.091],.028,8,.022);
  }
  if(name==='gilt') shell(kit,at);
  if(name==='thread') {
    for(let i=0;i<3;i++){
      const angle=(t: number)=>tau*(i/3+2.5*t);
      line(rod,[ruby,[.44,.009,.004],[1.44,.197,.043]][i],.011,40,t=>
        at(.19*t-.095,.072*t-.036+.014*cos(angle(t)),.02+.013*sin(angle(t))));
    }
  }
  if(name==='water') {
    const circle=(i: number,r: number,w: number)=>at(r*cos(i*tau/28),r*sin(i*tau/28),w);
    for(let i=0;i<28;i++) {
      face([.015,.22,.32],at(0,0,.008),circle(i,.084,.002),circle(i+1,.084,.002));
      face(i<7?sky:blue,circle(i,.084,.002),circle(i,.09,0),circle(i+1,.09,0),circle(i+1,.084,.002));
    }
    for(const [u,v,r] of [[-.036,.029,.018],[.04,.02,.012],[-.007,-.032,.014]]) {
      line(rod,plankton,.0027,12,t=>at(u+r*cos(t*tau),v+1.16*r*sin(t*tau),.017));
      line(rod,plankton,.0019,7,t=>at(u+.006*sin(8*t),v-1.16*r-.022*t,.017));
      rod(sky,at(u,v,.014),at(u,v,.021),.004,6);
    }
  }
}

export function specimenRoom(kit: ShipKit) {
  casework(kit);
  keepsakes(kit);
  porthole(kit);
  instrument(kit);
  for(const name of SAMPLES) {
    cards(kit,name);
    sample(kit,name,false);
    sample(kit,name,true);
  }
}

// Recolour only on a change of light source or at dusk. The same vertex
// colours survive the fallback to unlit materials.
function illuminate(mesh: Mesh,lamp: boolean,dusk: boolean) {
  const data=mesh.userData, c=mesh.geometry.attributes.color;
  if(data.lamp===lamp && data.dusk===dusk) return;
  data.lamp=lamp;
  data.dusk=dusk;
  data.base??=c.array.slice();
  for(let i=0;i<c.count;i++) {
    const r=data.base[3*i],g=data.base[3*i+1],b=data.base[3*i+2];
    if(r===Math.fround(sea[0]) && b===Math.fround(sea[2])) {
      const [red,green,blue]=lamp?[.01,.69,1.9]:gold;
      c.setXYZ(i,red,green,blue);
    } else if(r===Math.fround(plankton[0]) && b===Math.fround(plankton[2])) {
      const [red,green,blue]=dusk?[.46,5.7,6.5]:[.28,.93,.91];
      c.setXYZ(i,red,green,blue);
    } else c.setXYZ(i,r*(lamp?1.63:1),g*(lamp?1.17:1.03),b*(lamp?.76:1.23));
  }
  c.needsUpdate=true;
}

export function updateSpecimens(meshes: Parts,{actions={},calendar = undefined}: DeckFrame={}) {
  const {specimen='gilt',specimenLamp=false,specimenZoom=false,specimenBack=false}=actions;
  for(const mesh of meshes) {
    const data=mesh.userData;
    if(!data.shipPart.startsWith('specimen-')) continue;
    const [,part,name]=data.shipPart.split('-');
    if(part==='mirror') {
      mesh.position.set(mirror[0],mirror[2],-mirror[1]);
      mesh.rotation.y=specimenLamp?.72:-.42;
      illuminate(mesh,specimenLamp,false);
    } else if(part==='card') {
      const reverse=specimenBack && specimen===name;
      mesh.rotation.y=reverse?Math.PI:0;
      mesh.position.set(reverse?2*16.21:0,0,reverse?-2*cardY(name):0);
    } else {
      data.hidden=specimen!==name || (part==='lens' && !specimenZoom);
      if(!data.hidden) illuminate(mesh,specimenLamp,(calendar?.light??1)<.48);
    }
  }
}
