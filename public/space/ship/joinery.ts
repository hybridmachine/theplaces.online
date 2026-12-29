import type {Mesh} from 'three';
import type {ShipKit, Parts, Surface, Point} from './model.ts';
import type {ShipControls} from '../../../shared/ship-actions.ts';
// The Celestial's carved work, in ship metres. Static parts go straight into
// the room's indexed batches. Only working hardware gets its own pivot.
import {CARPET,halfWidth} from '../../../shared/ship-plan.ts';

const navy=[.014,.048,.096], lapis=[.028,.102,.277], teal=[.026,.185,.21];
const gold=[.98,.56,.107], brass=[.57,.231,.034], copper=[.66,.158,.036];
const ink=[.022,.012,.008], iron=[.054,.074,.086], rose=[.272,.062,.021], oak=[.5,.193,.048];
const ivory=[1,.834,.55], linen=[.83,.622,.35], scarlet=[.55,.009,.008], cyan=[.013,.47,.93];
const tau=2*Math.PI;

export function setHardware(meshes: Parts,{shutters = undefined,lamp=0,glass=false,helm=0}: ShipControls) {
  for(const m of meshes) {
    const id=m.userData.shipPart;
    if(id.startsWith('shutter')) {
      const angle=-1.72*(shutters?.[Number(id.at(-1))]??1);
      // Outward-hinged shutters pivot above the sight line.
      m.rotation.z=angle;
      m.position.set(-.048,-.395,0);
    } else if(id==='weight') {
      m.position.set(glass?3.105:3.48,glass?-1.472:-1.465,-2.58);
      m.rotation.y=glass?Math.PI:0;
    } else if(id==='wick' && lamp!==m.userData.intensity) {
      m.userData.intensity=lamp;
      const c=m.geometry.attributes.color;
      for(let j=0;j<c.count;j++) c.setXYZ(j,.096+7*lamp,.054+3.82*lamp,.011+.65*lamp);
      c.needsUpdate=true;
    } else if(id==='shade') {
      m.rotation.y=-lamp*1.75;
      m.position.set(.45,-1.26,-1.87);
    } else if((id==='wheel'||id==='pointer'||id==='rope'||id.startsWith('tiller')) && m.userData.helm!==helm) {
      m.userData.helm=helm;
      steer(m,id,helm);
    }
  }
}

function tools({face,rod,box,curve}: ShipKit) {
  function turned(colour: readonly number[],s: number,p: number,h: number,profile: readonly (readonly number[])[],steps=12) {
    for(let i=1;i<profile.length;i++){
      const [u,r]=profile[i-1],[v,t]=profile[i];
      rod(colour,[s,p,h+u],[s,p,h+v],r,steps,t);
    }
  }
  function star(colour: readonly number[],point: Surface,r: number) {
    const at=(i: number)=>point(Math.cos(i*tau/16)*r*(i%2?.28:i%4?.63:1),Math.sin(i*tau/16)*r*(i%2?.28:i%4?.63:1));
    for(let i=0;i<16;i++) face(i%2?colour:brass,point(0,0),at(i),at(i+1));
  }
  // Rolled edges catch window light above the matte underside.
  function ledge(colour: readonly number[],a: number,b: number,p: number,q: number,h: number,thickness: number) {
    box(colour,a,b,p,q,h-thickness,h-.014);
    box(colour,a+.015,b-.015,p+.015,q-.015,h-.014,h);
    for(const x of [a+.008,b-.008]) rod(colour,[x,p+.008,h-.014],[x,q-.008,h-.014],.013,7);
    for(const y of [p+.008,q-.008]) rod(colour,[a+.008,y,h-.014],[b-.008,y,h-.014],.013,7);
  }
  function lamp(x: number,y: number,z: number,signal: boolean) {
    turned(ink,x,y,z,[[0,.16],[.039,.183],[.063,.155],[.094,.131]]);
    for(const up of [.07,.41]) turned(gold,x,y,z+up,[[0,.132],[.023,.161],[.041,.129]]);
    if(!signal) rod([5,2.95,.78],[x,y,z+.11],[x,y,z+.41],.114,10,.126);
    for(let i=0;i<8;i++){
      const a=tau*i/8,s=x+.137*Math.cos(a),p=y+.137*Math.sin(a);
      rod(brass,[s,p,z+.092],[s,p,z+.438],.011,5);
    }
    turned(navy,x,y,z,[[.45,.185],[.512,.109],[.554,.067],[.563,.053]]);
    turned(brass,x,y,z,[[.559,.07],[.569,.073],[.587,.024]]);
    if(!signal) curve(gold,.011,12,t=>[x+.055*Math.cos(t*tau),y,z+.622+.055*Math.sin(t*tau)]);
  }
  return {turned,curve,star,ledge,lamp};
}

function windows({use,box,face,rod}: ShipKit, {turned,curve,star,ledge,lamp}: ReturnType<typeof tools>) {
  use('05','metal',null,'carving');
  // The original five clear lights keep their exact centre lines.
  for(let i=0;i<6;i++){
    const p=-2.4+.96*i;
    turned(rose,.123,p,-1.69,[[0,.1],[.13,.082],[.19,.066],[1.096,.046],[1.16,.087],[1.29,.094]],9);
    for(const z of [-1.59,-1.51,-.598,-.53]) rod(gold,[.123,p,z],[.123,p,z+.026],.09,10);
    rod(brass,[.173,p,-1.476],[.173,p,-.62],.018,6);
    // A curved knee rises from the panel to the overhead beam.
    for(const side of [-1,1]) curve(oak,.047,5,t=>[.16,p+.335*side*t*t,-.67+.287*(1-(1-t)**2)]);
  }
  for(let i=0;i<5;i++){
    const p=-1.92+i*.96;
    curve(gold,.018,12,t=>[.187,p+.88*(t-.5),-.501+.096*Math.sin(Math.PI*t)]);
    star(gold,(x,z)=>[.122,p+x,-.265+z],.107);
    for(const y of [-.31,.31]) rod(rose,[.14,p+y,-1.62],[.14,p+y,-.495],.013,5);
    for(const z of [-1.33,-.697]) rod(oak,[.147,p-.42,z],[.147,p+.42,z],.014,6);
    use('05','paint',null,'shutter'+i);
    box(navy,-.015,.015,p-.428,p+.428,-1.306,.018);
    for(let j=0;j<8;j++)box(j%2?teal:navy,.015,.036,p-.392,p+.392,-1.226+j*.144,-1.089+j*.144);
    for(const u of [-1,1]){
      const v=p+u*.406;
      box(rose,.012,.067,v-.028,v+.028,-1.29,-.012);
      box(brass,.051,.076,v-.047,v+.047,-.173,0);
      rod(gold,[.068,v,-1.1],[.089,v,-1.1],.021);
    }
    star(gold,(y,z)=>[.048,p+y,-.63+z],.14);
    use('05','metal',null,'carving');
  }
  ledge(rose,.006,.313,-2.57,2.57,-1.665,.096);
  ledge(navy,.21,.692,1.625,2.123,-1.579,.088);
  lamp(.45,1.87,-1.552,true);
  use('05','paint',null,'wick');
  rod(ink,[.45,1.87,-1.446],[.45,1.87,-1.141],.127,9);
  use('05','metal',null,'shade');
  for(let i=0;i<11;i++) {
    const at=(j: number,z: number)=>[.164*Math.cos(j*.225),.164*Math.sin(j*.225),z];
    face(i===0||i===10?gold:brass,at(i-7,-.185),at(i-6,-.185),at(i-6,.144),at(i-7,.144));
  }
  for(let i=0;i<3;i++)rod(ink,[.169,-.071,-.091+i*.058],[.169,i===2?.054:-.005,-.091+i*.058],.008,4);
}

// Each mitred profile owns the strip up to the next reveal. The recessed
// field closes the opening, with no other panel at the same depth.
function moulding(face: ShipKit['face'],point: Point,width: number,height: number,frame: readonly number[],field: readonly number[],back?: (h: number) => number) {
  const ring=(d: number,z: number)=>[[d,d],[width-d,d],[width-d,height-d],[d,height-d]].map(([u,v])=>point(u,v,z));
  let rim=ring(0,0);
  if(back) {
    const returns=[[0,0],[width,0],[width,height],[0,height]].map(([u,h])=>point(u,h,back(h)));
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      face(frame,rim[i],returns[i],returns[j],rim[j]);
    }
  }
  for(const [inset,depth,c] of [[.035,0,frame],[.05,.014,oak],[.06,.014,brass],[.074,-.012,frame]] as const) {
    const next=ring(inset,depth);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      face(c,rim[i],rim[j],next[j],next[i]);
    }
    rim=next;
  }
  face(field,rim[0],rim[1],rim[2],rim[3]);
}

function lining({use,face}: ShipKit) {
  use('05','paint',null,'carving');
  // Stop below the side light and fit each bay between the curved knees.
  // Follow the hull stations at the change of flare near the desk.
  for(const side of [-1,1]) for(const [a,b] of [[.12,.91],[1.09,2.41],[2.59,3.91],[4.2,5.41]]) {
    if(side<0 && a===2.59) continue; // Behind the sleeping berth.
    const at=(u: number,h: number,z: number)=>{
      const s=side>0?a+u:b-u;
      return [s,side*(halfWidth('living',s)-.045-z),-2.307+h];
    };
    // Return the four edges into the flared planking.
    moulding(face,at,b-a,.385,rose,[.39,.103,.038],h=>-.061-.064*h);
  }
}

function bench({use,box,rod,face,panel}: ShipKit,{curve,star}: ReturnType<typeof tools>) {
  use('05','paint',null,'bench');
  const span=3.588, bay=span/5;
  const edge=(u: number,v: number)=>[.16+.68*u+.088*Math.sin(v*Math.PI),span*(v-.5)];
  for(let i=0;i<5;i++){
    const at=(u: number,h: number,z: number)=>{
      const [x,y]=edge(1,(i+u/bay)/5);
      return [x+z,y,-2.45+h];
    };
    moulding(face,at,bay,.41,navy,teal);
    star(gold,(u,v)=>at(bay/2+u,.205+v,0),.091);
  }
  const cushion=(u: number,v: number)=>[...edge(u,v),-1.99+.125*Math.sin(u*Math.PI)**.52*(.82-.18*Math.cos(10*Math.PI*v))];
  use('05','fittings',null,'piping');
  for(let i=0;i<10;i++)for(let j=0;j<20;j++) {
    const a=i/10,b=(i+1)/10,p=j/20,q=(j+1)/20;
    panel('cushion',lapis,[cushion(a,p),cushion(b,p),cushion(b,q),cushion(a,q)],[[a,p],[b,p],[b,q],[a,q]]);
  }
  use('05','paint',null,'bench');
  for(let i=1;i<5;i++)curve(navy,.008,10,u=>cushion(u,i/5));
  for(const u of [0,1]){
    curve(gold,.012,20,t=>cushion(u,t));
    curve(lapis,.064,20,t=>[...edge(u,t),-2.026]);
  }
  for(const v of [0,1])curve(lapis,.078,10,t=>[...edge(t,v),cushion(t,v)[2]-.053]);
  for(const side of [-1,1]){
    const p=side*1.5;
    rod(lapis,[.225,p,-1.834],[.783,p,-1.834],.169,12);
    for(const s of [.248,.292,.725,.768]) rod(gold,[s,p,-1.834],[s+.013,p,-1.834],.172,12);
    rod(brass,[.783,p,-1.834],[.805,p,-1.834],.056,10);
  }
  box(navy,.189,.77,-1.807,1.807,-2.06,-2.005);
}

// A dog-eared tally on the log. Seven fathoms in the captain's hand,
// sixteen in a scrawled red correction. Ink and paper share one surface.
function soundingSlip(face: ShipKit['face'],top: Point) {
  const hinge=.028+.021*Math.sin(.2185*7);
  const at=(u: number,v: number)=>top(3.5285+u*.001,2.719+v*.001-u*.000145,hinge+.00007*u);
  // In millimetres along the tally. The second hand runs uphill.
  const rows: [number, number, number[][]][]=[
    [0,13,[]],
    [13,22,[[40,50],[105,116],[138,185]]],
    [22,44,[[40,50,55,65],[108,116,112,120],[138,147,142,151],[176,185,182,190]]],
    [44,53,[[55,65],[112,120,114,122],[142,190]]],
    [53,74,[[55,65,69,79],[114,122,119,127],[142,151,151,160]]],
    [74,83,[[23,79],[110,127],[151,192]]],
    [83,99,[]]
  ];
  for(const [lo,hi,strokes] of rows){
    let x=0,y=0;
    for(const [a,b,l=a,r=b] of strokes){
      face(ivory,at(x,lo),at(a,lo),at(l,hi),at(y,hi));
      face(a<100?ink:scarlet,at(a,lo),at(b,lo),at(r,hi),at(l,hi));
      x=b;y=r;
    }
    face(ivory,at(x,lo),at(211,lo),at(211,hi),at(y,hi));
  }
  face(linen,at(211,0),[3.77,2.712,-1.423],at(211,99));
}

function desk({use,face,rod,box,panel}: ShipKit,{turned,ledge,lamp,star}: ReturnType<typeof tools>) {
  use('05','paint',null,'desk');
  for(const x of [2.583,4.057])for(const y of [2.375,2.938]){
    turned(rose,x,y,-2.45,[[0,.082],[.096,.065],[.144,.086],[.24,.054],[.61,.085],[.682,.091]],8);
    for(const z of [-2.329,-1.844]) rod(brass,[x,y,z],[x,y,z+.03],.087);
  }
  box(rose,2.538,4.108,2.288,3,-1.914,-1.666);
  for(let i=0;i<3;i++) {
    const x=2.81+i*.515;
    box(oak,x-.245,x+.245,2.263,2.29,-1.898,-1.691);
    box(rose,x-.217,x+.217,2.258,2.269,-1.881,-1.708);
    rod(gold,[x,2.219,-1.791],[x,2.258,-1.791],.034,9,.02);
  }
  ledge(rose,2.485,4.16,2.246,3.05,-1.58,.09);
  box(gold,2.509,4.14,2.239,2.25,-1.623,-1.612);
  box(teal,2.825,3.88,2.265,2.995,-1.59,-1.572);
  const top=(x: number,y: number,lift=0)=>[x,y,-1.554+(y-2.31)*.102+lift];
  const leaf=(x: number,y: number,z: number)=>top(x,y,z+.021*Math.sin(Math.abs(x-3.31)*7));
  use('05','papers',null,'pages');
  for(const side of [-1,1]) for(let i=0;i<8;i++){
    const u=i/8,v=u+.125,a=3.31+side*u*.437,b=3.31+side*v*.437;
    const left=side===1?u:1-u,right=side===1?v:1-v;
    panel(side===1?'log':'map',ivory,[leaf(a,2.31,.028),leaf(b,2.31,.028),leaf(b,2.931,.028),leaf(a,2.931,.028)],
      [[left,0],[right,0],[right,1],[left,1]]);
  }
  use('05','paint',null,'desk');
  soundingSlip(face,top);
  box(rose,2.84,3.779,2.287,2.965,-1.572,-1.554);
  for(const y of [2.31,2.931])for(const side of [-1,1])for(let i=0;i<8;i++){
    const a=3.31+side*i*.054625,b=a+side*.054625;
    face(linen,[a,y,-1.556],[b,y,-1.556],leaf(b,y,.028),leaf(a,y,.028));
  }
  for(const x of [2.873,3.747])face(linen,[x,2.31,-1.556],[x,2.931,-1.556],leaf(x,2.931,.028),leaf(x,2.31,.028));
  // Fold the three ribbons over the desk lip, clear of the drawer fronts.
  for(const [j,c] of [scarlet,teal,gold].entries()){
    const x=3.17+j*.076;
    const end=-1.746+j*.022;
    face(c,top(x,2.31,.03),top(x+.036,2.31,.03),[x+.036,2.219,-1.559],[x,2.219,-1.559]);
    const tail=(v: number,h: number)=>[x+.036*v+.29*(h+1.559),2.219+.066*(h+1.559),h];
    face(c,tail(0,-1.559),tail(1,-1.559),tail(1,end+.02),tail(0,end+.02));
    for(const side of [0,1]) face(c,tail(side,end+.02),tail(.5,end+.02),tail(side,end));
  }
  lamp(2.68,2.806,-1.577,false);
  turned(navy,3.947,2.832,-1.576,[[0,.078],[.091,.085],[.118,.049],[.158,.041]],8);
  rod(linen,[3.947,2.83,-1.421],[4.102,2.997,-1.113],.014);
  for(let j=0;j<13;j++){
    const y=2.917+j*.007;
    rod(ivory,[4.028+j*.005,y,-1.26+j*.011],[4.05+j*.005,y-.031,-1.22+j*.011],.009);
  }
  for(const x of [3.784,3.818])rod(gold,[x,2.43,-1.572],[x+.076,2.697,-1.572],.01);
  star(brass,(s,h)=>[3.947+s,2.737,-1.512+h],.044);
  use('05','metal',null,'weight');
  const r=[.084,.071,.091,.077,.058,.086,.105,.076];
  const at=(i: number,z: number)=>[r[i%8]*Math.cos(tau*i/8),r[i%8]*Math.sin(tau*i/8),z];
  for(let i=0;i<8;i++){
    face(i%2?teal:lapis,at(i,-.022),at(i+1,-.022),at(i+1,.008),at(i,.008));
    face(i%3===0?cyan:lapis,at(i,.008),at(i+1,.008),[.023,0,.061]);
  }
}

function berth({use,box,face,rod,panel}: ShipKit,{turned,curve,ledge}: ReturnType<typeof tools>) {
  use('05','paint',null,'berth');
  ledge(rose,2.34,4.74,-2.98,-2.1,-1.94,.197);
  for(const s of [2.405,4.665])for(const p of [-2.916,-2.18])
    turned(oak,s,p,-2.45,[[0,.066],[.448,.06],[.505,.082],[.557,.053],[1.93,.044],[1.994,.063],[2.04,.04]],7);
  box(linen,2.376,4.713,-2.923,-2.157,-1.94,-1.737);
  box(rose,2.44,4.615,-2.813,-2.252,-2.45,-2.137);
  for(let i=0;i<3;i++){
    const x=2.448+i*.721;
    moulding(face,(u,v,z)=>[x+.713-u,-2.207+z,-2.444+v],.713,.3,rose,oak,()=>-.045);
    rod(brass,[x+.356,-2.219,-2.294],[x+.356,-2.17,-2.294],.03,8,.019,false);
    rod(gold,[x+.356,-2.17,-2.294],[x+.356,-2.15,-2.294],.036,8);
  }
  // Unbleached canvas holds its folds in the bright stern light.
  const canvas=[.58,.42,.27], shade=[.43,.294,.175];
  box(canvas,2.483,2.914,-2.88,-2.238,-1.739,-1.59);
  box(teal,3.04,4.571,-2.916,-2.133,-1.751,-1.682);
  for(let i=0;i<3;i++)box(gold,3.124+i*.041,3.143+i*.041,-2.92,-2.124,-1.69,-1.677);
  rod(brass,[2.349,-2.131,-.443],[4.723,-2.131,-.443],.026);
  for(const sign of [-1,1]){
    // The loose linen gathers at the cord and flares out below it.
    const fold=(t: number,u: number)=>{
      const gather=Math.sin(Math.PI*u)**2;
      return [3.54+sign*(1.103-t*(.512-.289*gather)),
        -2.076+(.042-.025*gather)*Math.cos(t*26+.66*Math.sin(6*u)),-.475-1.444*u];
    };
    for(let j=0;j<24;j++)for(let k=0;k<12;k++){
      const a=j/24,b=(j+1)/24,p=k/12,q=(k+1)/12;
      const colour=k===10||j===21?scarlet:k===11||j===23?brass:j%6<3?canvas:shade;
      face(colour,fold(a,p),fold(b,p),fold(b,q),fold(a,q));
    }
    curve(gold,.009,12,t=>fold(1,t));
    const x=3.54+sign*.987;
    curve(gold,.016,14,t=>[x+.132*Math.cos(t*tau),-2.088+.063*Math.sin(t*tau),-1.197]);
    rod(scarlet,[x,-2.025,-1.197],[x,-2.012,-1.397],.013,6,.042);
    rod(gold,[x,-2.022,-1.25],[x,-2.02,-1.28],.033,8);
    for(let j=0;j<6;j++){
      const [s,p,h]=fold((j+.5)/6,0);
      rod(gold,[s,p,h-.01],[s,-2.131,-.424],.014,6);
    }
  }
  // Pinned botanical plate on the small bulkhead above the open bunk.
  use('05','papers',null,'pages');
  panel('botany',ivory,[[3.11,-3.07,-1.467],[3.953,-3.07,-1.467],[3.953,-3.07,-.594],[3.11,-3.07,-.594]]);
  use('05','paint',null,'berth');
  box(rose,3.088,3.973,-3.116,-3.072,-1.484,-.574);
}

// Helm and barrel share a shaft. The rope slides across the tiller at a
// fixed station, so its travel is the tangent of the rudder angle.
const hub=1.09, stock=-.30, lead=2.65, barrel=.172, pitch=.031;
function steer(mesh: Mesh,id: string,helm: number) {
  const rudder=helm*Math.PI*24/180;
  const travel=(lead-stock)*Math.tan(rudder);
  const turn=travel/barrel;
  if(id==='wheel'||id==='pointer') {
    const a=id==='wheel'?turn:rudder*3;
    mesh.rotation.x=a;
    mesh.position.set(0,hub*(1-Math.cos(a)),-hub*Math.sin(a));
  } else if(id==='rope') {
    // Screw the winding across the barrel while the two falls stay plumb.
    mesh.position.x=-pitch*turn/tau;
  } else if(id==='tiller') {
    mesh.rotation.y=rudder;
    mesh.position.set(stock*(1-Math.cos(rudder)),0,stock*Math.sin(rudder));
  } else if(id==='tillerSlide') {
    mesh.position.z=-travel;
  }
}

function helm({use,face,rod,box,panel}: ShipKit,{turned}: ReturnType<typeof tools>) {
  use('01','paint',null,'helm');
  turned(rose,3.451,0,.36,[[0,.094],[.074,.092],[.128,.069],[.48,.059],[.525,.078]]);
  // The bearing sits on the turned post. The spindle projects past its
  // shoulder, leaving a single uninterrupted brass end on the forward side.
  box(ink,3.477,3.519,-.091,.091,.885,hub);
  rod(brass,[3.466,0,hub],[3.54,0,hub],.127,16);
  for(const sign of [-1,1]) {
    const x=sign===1?3.406:3.202;
    const p=sign*barrel;
    box(rose,x-.092,x+.092,p-.049,p+.049,.36,.395);
    box(brass,x-.082,x+.082,p-.04,p+.04,.395,.408);
    box(ink,x-.065,x+.065,p-.024,p+.024,.408,.411);
  }

  use('01','paint',null,'wheel');
  rod(rose,[3.073,0,hub],[3.456,0,hub],.158,20,.158,false);
  for(const x of [3.123,3.461]) rod(brass,[x-.005,0,hub],[x+.005,0,hub],.19,20);
  const wheel=(a: number,r: number,x=3.1)=>[x,r*Math.cos(tau*a),hub+r*Math.sin(tau*a)];
  // Lathe the wheel rim and its two raised brass beads together.
  const section=[[.418,3.077],[.439,3.049],[.448,3.048],[.456,3.042],
    [.46,3.049],[.495,3.049],[.501,3.042],[.508,3.048],[.527,3.071],
    [.527,3.13],[.5,3.151],[.44,3.151],[.418,3.133]];
  for(let i=0;i<48;i++) for(let j=0;j<section.length;j++) {
    const point=(u: number,v: number)=>wheel(u/48,...section[v%section.length] as [number, number]);
    const c=[2,3,5,6].includes(j)?brass:i%6<3?rose:[.32,.085,.027];
    face(c,point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1));
  }
  for(let i=0;i<8;i++){
    const a=i/8;
    for (const [r,R,x,y,c] of [[.13,.174,.058,.043,gold],[.174,.298,.047,.028,oak],[.298,.41,.028,.038,rose],
      [.41,.426,.04,.042,brass],[.522,.577,.03,.044,oak],[.577,.643,.044,.028,oak],[.643,.681,.043,.036,brass]] as const)
      rod(c,wheel(a,r),wheel(a,R),x,8,y,r===.643);
    rod(gold,wheel(a,.477,3.032),wheel(a,.477,3.049),.019);
  }
  // The red whipping identifies the king spoke from either side.
  for(let i=0;i<5;i++){
    const r=.554+i*.009;
    rod(i===2?ivory:scarlet,wheel(.25,r),wheel(.25,r+.008),.046,9,.046,false);
  }
  rod(brass,[3.019,0,hub],[3.073,0,hub],.141,24,.165);

  use('01','paint',null,'rope');
  const rope=(i: number,j: number)=>{
    const t=i*tau/20, a=j*tau/6, r=barrel+.014*Math.cos(a);
    return [3.202+pitch*i/20+.014*Math.sin(a),-r*Math.cos(t),hub+r*Math.sin(t)];
  };
  for(let i=0;i<130;i++) for(let j=0;j<6;j++)
    face((i+j)%4?linen:ivory,rope(i,j),rope(i+1,j),rope(i+1,j+1),rope(i,j+1));
  for(const sign of [-1,1]){
    const x=3.202+(sign===1?6.5*pitch:0);
    rod(linen,[x,sign*barrel,.411],[x,sign*barrel,hub],.014,6,.014,false);
  }

  // A stationary quadrant carried by the end of the spindle. Only the
  // needle swings. The true compass in the binnacle stays at its bearing.
  use('01','paint',null,'helm');
  rod(navy,[3.014,0,hub],[3.019,0,hub],.122,24);
  for(let i=-4;i<=4;i++){
    const t=.25-i/20, u=i%2?.092:.083;
    rod(i===0?ivory:i>0?scarlet:teal,wheel(t,u,3.012),wheel(t,.11,3.012),.003,5);
  }
  use('01','paint',null,'pointer');
  face(gold,[3.006,.015,hub],[3.006,0,hub+.103],[3.006,-.015,hub],[3.006,0,hub-.037]);
  rod(brass,[3.001,0,hub],[3.013,0,hub],.014);

  use('01','paint',null,'helm');
  // Binnacle pocket within the helm's existing starboard envelope.
  turned(navy,3.32,-.547,.36,[[0,.121],[.054,.138],[.14,.092],[1.052,.08],[1.143,.146]]);
  turned(brass,3.32,-.547,1.503,[[0,.162],[.042,.173],[.075,.15]],16);
  for(let i=0;i<12;i++){
    const edge=(j: number,h: number)=>[3.32+.157*Math.cos((j-6)*tau/24),-.547+.157*Math.sin((j-6)*tau/24),h];
    face(navy,edge(i,1.561),edge(i+1,1.561),edge(i+1,1.693),edge(i,1.693));
    face(brass,edge(i,1.69),edge(i+1,1.69),[3.316,-.547,1.74]);
  }
  use('01','fittings',null,'dial');
  for(let i=0;i<24;i++){
    const at=(j: number)=>[.5+.5*Math.cos(j*tau/24),.5+.5*Math.sin(j*tau/24)];
    const pos=([x,y]: number[])=>[3.32+(x-.5)*.285,-.547+(y-.5)*.285,1.582];
    const uv=[[.5,.5],at(i),at(i+.5),at(i+1)];
    panel('compass',ivory,uv.map(pos),uv);
  }
  use('01','metal',null,'helm');
  for(const side of [-1,1])
    face(side===1?scarlet:ink,[3.318,-.569,1.589],[3.322,-.525,1.589],[3.32+side*.118,-.547+side*.026,1.589]);
  rod(gold,[3.32,-.547,1.59],[3.32,-.547,1.607],.022);

  // A striped wool mitten tucked under the starboard side of the hood.
  use('01','paint',null,'mitten');
  const wool=[.59,.036,.016];
  turned(wool,3.277,-.645,1.326,[[0,.028],[.023,.057],[.094,.064],[.166,.046],[.19,.056]]);
  rod(wool,[3.266,-.617,1.441],[3.259,-.56,1.381],.032,9,.022);
  for(let j=0;j<4;j++) {
    const z=1.463+j*.009;
    rod(j===1||j===3?ivory:scarlet,[3.277,-.645,z],[3.277,-.645,z+.008],.058,9);
  }
}

// The tiller runs through the closed lazarette into the steering locker.
// The blade and the tiller share a stock. A sliding block transmits the
// transverse pull of the wire through a pin in the slot of the arm.
function steering({use,face,rod,box}: ShipKit) {
  use('shell','paint',null,'tiller');
  rod(iron,[stock,0,-5.06],[stock,0,-3.29],.106,14);
  box(rose,-1.25,stock,-.069,.069,-4.99,-3.69);
  box(copper,-1.25,stock,-.07,.07,-5.08,-4.99);
  for(const z of [-4.81,-4.07,-3.888])
    box(brass,-1.21,stock,-.079,.079,z,z+.072);
  box(rose,stock,2.45,-.121,.121,-4.138,-3.968);
  for(const side of [-1,1]) {
    const p=.092*side;
    box(oak,2.45,3.066,p-.043,p+.043,-4.123,-3.983);
  }
  box(brass,3.066,3.143,-.139,.139,-4.134,-3.974);

  use('11','paint',null,'tillerSlide');
  rod(gold,[lead,0,-4.168],[lead,0,-3.822],.044,10);
  rod(scarlet,[lead,-.105,-3.85],[lead,.105,-3.85],.082,10);
  for(const side of [-1,1])
    rod(brass,[lead,.08*side,-3.85],[lead,.1*side,-3.85],.089,10);

  use('shell','paint',null,'pintle');
  // Pintles behind the transom's copper belt carry the stock.
  for(const z of [-4.57,-3.54]){
    rod(brass,[stock,0,z],[stock,0,z+.084],.119,14);
    box(iron,stock+.105,0,-.056,.056,z+.005,z+.079);
  }
  use('11','paint',null,'steering');
  box(navy,2.142,3.192,-1.8,1.8,-4.9,-4.32);
  for(const side of [-1,1]){
    const p=side*1.75;
    box(rose,2.133,3.211,p-.05,p+.05,-4.32,-3.5);
    rod(brass,[lead,p-side*.034,-3.85],[lead,p-side*.156,-3.85],.116,12);
    // End pilasters and lower rail leave a clear view through the grille.
    rod(rose,[3.184,p*.81,-4.237],[3.184,p*.81,-3.564],.029,10);
  }
  rod(linen,[lead,-1.594,-3.85],[lead,1.594,-3.85],.025,8);
  box(rose,3.155,3.213,-1.7,1.7,-4.32,-4.237);
  box(rose,3.123,3.218,-1.7,1.7,-3.564,-3.49);
  for(let i=-6;i<=6;i++) {
    const p=i*.208+.042;
    rod(brass,[3.184,p,-4.237],[3.184,p,-3.564],.012,7,.012,false);
  }
  for(let i=-5;i<=5;i++) {
    const p=i*.257;
    const z=i===0?-3.56:-3.55;
    face(i===0?ivory:gold,[3.221,p-.035,-3.496],[3.221,p+.035,-3.496],[3.221,p,z]);
  }
}

// The lettering faces outboard. Looking down across the stern cap one
// reads the name upside down, between two compass stars.
function transom({use,box,rod,face}: ShipKit,{star}: ReturnType<typeof tools>) {
  use('01','paint',null,'transom');
  for(const side of [-1,1]) {
    const p=1.16*side;
    rod(rose,[0,p,.78],[0,p,1.26],.051,10);
    rod(brass,[0,p,1.193],[0,p,1.25],.059,10);
  }
  box(navy,-.127,.085,-.628,.628,1.394,1.45);
  for(const x of [-.119,.077])
    box(brass,x-.008,x+.008,-.628,.628,1.45,1.459);
  for(const side of [-1,1])
    star(gold,(x,y)=>[-.021+x,side*.539+y,1.452],.071);
  // Cut the gilded capitals in horizontal sections. The flared ends
  // and the counters are in the outlines, with no stacked strokes.
  const stem=[[0,0,12],[2,0,12],[2,1,3],[14,1,3],[14,0,12],[16,0,12]];
  const middle=[[7,3,9],[9,3,9]];
  const upright=[[0,0,12],[2,0,12],[2,5,7],[13,5,7],[15,4,8],[15,2,10],[16,2,10]];
  const letters: Record<string, number[][][]>={
    C:[[[0,4,12],[2,2,12],[2,2,5],[5,0,3],[8,0,2],[11,0,3],[14,2,5],[14,2,12],[16,4,12]]],
    E:[stem,middle],
    L:[[[0,0,6],[1,0,6],[1,1,5],[2,1,3],[14,1,3],[14,0,12],[16,0,12]],[[11,11.5,12],[14,9,12]]],
    S:[[[0,3,12],[2,1,12],[2,1,4],[5,0,3],[7,3,8],[9,7,12],[11,9,12],
      [14,8,11],[14,0,11],[16,0,9]]],
    T:[upright],
    I:[[[0,2,10],[1,2,10],[1,4,8],[3,5,7],...upright.slice(3)]],
    A:[[[0,5,7],[4,3.75,8.25]],[[4,3.75,6],[16,0,2.25]],[[4,6,8.25],[16,9.75,12]],
      [[10,4.125,7.875],[12,3.5,8.5]]]
  };
  for(const [i,c] of [...'CELESTIAL'].entries()) for(const stroke of letters[c]){
    let last: [number,number[],number[]] | undefined;
    for(const [row,l,r] of stroke) {
      const point=(u: number)=>[.045-row*.00825,(4-i)*.099+(6-u)*.0063,1.452];
      if(last && last[0]!==row) face(gold,last[1],point(l),point(r),last[2]);
      last=[row,point(l),point(r)];
    }
  }
}

function rail({use,rod,face,box}: ShipKit,{turned,curve,star}: ReturnType<typeof tools>) {
  function bell(x: number,p: number,h: number,foot: number) {
    turned(gold,x,p,h-.147,[[0,.15],[.022,.142],[.059,.103],[.182,.079],[.219,.045],[.25,.023]],14);
    rod(iron,[x,p,h-.202],[x,p,h-.138],.026);
    rod(brass,[x,p,h+.083],[x,p,h+.226],.018);
    rod(oak,[x+.176,p,foot],[x+.176,p,h+.238],.047);
    rod(oak,[x-.056,p,h+.225],[x+.208,p,h+.225],.035);
  }
  use('02','metal',null,'home');
  bell(17.21,-4.42,1.34,.735);
  use('03','metal',null,'watch');
  bell(35.3,1.45,1.55,.36);
  use('03','paint',null,'swallow');
  for(const side of [-1,1]) {
    const at=(s: number,p: number,h: number)=>[s+5.4,side*p,h];
    face(gold,at(38.2,.85,1.32),at(38.4,.39,1.607),at(39.04,.008,1.45),at(38.52,.006,1.295));
    face(navy,at(38.24,.87,1.34),at(38.42,.4,1.616),at(37.638,1.103,1.866));
    face(brass,at(38.52,.006,1.31),at(38.743,.15,1.338),at(38,.18,1.18));
  }
  rod(rose,[44.01,0,.72],[44.17,0,1.362],.043);
  rod(oak,[43,0,.58],[44.01,0,.73],.083);
  rod(navy,[44.217,0,1.415],[44.48,0,1.49],.124,9,.054);
  rod(brass,[44.47,0,1.49],[44.607,0,1.476],.038,6,.002);
  for(const side of [-1,1])for(const s of [8,16,21,30]){
    use(s>29?'03':'02','paint',null,'blocks');
    const p=side*(halfWidth('weather',s)+.13);
    rod(navy,[s,p,.39],[s,p,1.215],.066);
    for(let i=0;i<4;i++){
      const z=.557+i*.081;
      curve(linen,.015,12,t=>[s+.131*Math.cos(t*tau),p-side*(.174+.025*Math.sin(t*tau)),z+.209*Math.sin(t*tau)]);
    }
    rod(brass,[s-.162,p,1.072],[s+.162,p,1.072],.034);
    rod(rose,[s,p-side*.088,1.162],[s,p+side*.088,1.162],.121,12);
    rod(gold,[s,p-side*.109,1.162],[s,p-side*.079,1.162],.035,8);
  }
}

export function fitOut(kit: ShipKit) {
  const t=tools(kit);
  for(const build of [windows,lining,bench,desk,berth,helm,steering,transom,rail,cabin]) build(kit,t);
}

function cabin({use,panel,box,face,rod}: ShipKit,{curve,turned,lamp,star,ledge}: ReturnType<typeof tools>) {
  use('05','fittings','living','carpet');
  const {s0,s1,p0,p1,h}=CARPET, carpet=(x: number,p: number)=>[x,p,h];
  panel('panel',[.53,.68,.97],[carpet(s0,p0),carpet(s1,p0),carpet(s1,p1),carpet(s0,p1)]);
  use('05','paint','living','carpet');
  for(const x of [s0,s1])for(let i=0;i<75;i++){
    const p=-1.431+.03825*i;
    const end=x+(x<2?-1:1)*(.065+.02*Math.sin(19*i));
    face(i%6===0?navy:linen,[x,p,-2.445],[x,p+.024,-2.445],[end,p+.03,-2.446],[end,p+.007,-2.446]);
  }
  use('05','metal',null,'carving');
  // Knees curve into the deckhead rather than ending in a square notch.
  for(const s of [1,2.5,4,5.5]) {
    const w=halfWidth('living',s);
    for(const side of [-1,1]){
      const knee=(u: number,z: number)=>[s,side*(w-.054-.77*u*u),-.868+.685*(1-(1-u)**2)+z];
      curve(rose,.081,6,t=>knee(t,0),6);
      curve(brass,.013,6,t=>knee(t,-.079));
    }
    rod(rose,[s,-w,-.21],[s,w,-.21],.083,8);
    rod(brass,[s,-w+.081,-.292],[s,w-.081,-.292],.015);
  }
  // A caged hanging lamp above standing height, with a narrow drop chain.
  rod(brass,[2.15,0,-.11],[2.15,0,-.157],.017);
  turned(ink,2.15,0,-.34,[[0,.087],[.022,.115],[.031,.102]]);
  rod([3,1.37,.36],[2.15,0,-.31],[2.15,0,-.179],.081);
  for(let i=0;i<6;i++) {
    const x=2.15+.1*Math.cos(i*tau/6),p=.1*Math.sin(i*tau/6);
    rod(brass,[x,p,-.32],[x,p,-.156],.009);
  }
  turned(brass,2.15,0,-.178,[[0,.135],[.053,.061],[.078,.046]]);
  use('05','paint',null,'bench');
  for(let i=0;i<3;i++){
    const p=i===0?-1.146:i===1?.872:1.32,colour=i===1?navy:linen;
    const corner=(u: number,v: number)=>[.348+.17*(1-v)+.12*Math.sin(v*Math.PI)*Math.sin(u*Math.PI),
      p+.41*(u-.5)+v*(i===0?.071:-.071),-1.948+.403*v+.015*Math.sin(u*Math.PI*3)];
    for(let j=0;j<6;j++)for(let k=0;k<6;k++){
      const a=j/6,b=(j+1)/6,z=k/6,t=(k+1)/6;
      face(colour,corner(a,z),corner(b,z),corner(b,t),corner(a,t));
    }
    for(const edge of [0,1]){
      curve(gold,.009,6,t=>corner(edge,t));
      curve(gold,.009,6,t=>corner(t,edge));
    }
    star(i===1?gold:navy,(u,v)=>{const p=corner(.5+2.45*u,.5+2.45*v);p[0]+=.018;return p;},.091);
  }
  const throwAt=(u: number,v: number)=>{
    const p=-1.266+.549*u-.071*v;
    return [.724+.261*Math.min(1,v*2.44)+.021*Math.cos(21*u),p,
      -1.83-.447*Math.max(0,v-.301)*1.56+.011*Math.sin(u*25)];
  };
  for(let j=0;j<20;j++)for(let k=0;k<9;k++){
    const a=j/20,b=(j+1)/20,z=k/9,t=(k+1)/9;
    face(j%14===3||k===7?linen:j%8===0||k===6?oak:scarlet,throwAt(a,z),throwAt(b,z),throwAt(b,t),throwAt(a,t));
  }
  for(let i=0;i<22;i++){
    const [s,p,h]=throwAt(i/22,1);
    rod(linen,[s,p,h],[s+.008,p+.004,h-.046],.006,4);
  }
  // A short shelf of repair ledgers and fresh sprigs forward of the desk.
  use('05','paint',null,'desk');
  ledge(rose,4.935,5.728,3.332,3.946,-1.129,.078);
  for(const s of [5.011,5.648]){
    box(rose,s-.036,s+.036,3.8,halfWidth('living',s)+.07,-1.51,-.749);
    rod(oak,[s,3.361,-1.183],[s,3.957,-1.476],.04);
  }
  for(let i=0;i<6;i++){
    const a=5.001+i*.071,b=a+.065,k=-.77+i*.023;
    box([navy,rose,teal][i%3],a,b,3.421,3.74,-1.129,k);
    for(const h of [k-.048,-1.087])box(brass,a+.003,b-.003,3.415,3.425,h,h+.01);
  }
  turned(teal,5.539,3.531,-1.128,[[0,.052],[.11,.082],[.16,.032],[.211,.041]]);
  for(let i=0;i<12;i++){
    const a=i*tau/12,x=5.539+.17*Math.cos(a),p=3.531+.109*Math.sin(a),h=-.626+.125*Math.cos(i*8);
    rod(teal,[5.539,3.531,-.941],[x,p,h],.005,4);
    rod(i%3===1?gold:ivory,[x,p,h],[x,p,h+.035],.027,5,.044);
  }
}
