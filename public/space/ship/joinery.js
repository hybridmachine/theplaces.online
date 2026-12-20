// The Celestial's carved work, in ship metres. Static parts go straight into
// the room's indexed batches. Only a shutter, the weight and lamp move.
import {halfWidth} from '../../../shared/ship-plan.js';

const navy=[.014,.048,.096], lapis=[.028,.102,.277], teal=[.026,.185,.21];
const gold=[.98,.56,.107], brass=[.57,.231,.034], copper=[.66,.158,.036];
const ink=[.022,.012,.008], iron=[.054,.074,.086], rose=[.272,.062,.021], oak=[.5,.193,.048];
const ivory=[1,.834,.55], linen=[.83,.622,.35], scarlet=[.55,.009,.008], cyan=[.013,.47,.93];
const tau=2*Math.PI;

export function setHardware(meshes,{shutters,lamp=0,glass=false}) {
  for(const m of meshes) {
    const id=m.userData.shipPart;
    if(id.startsWith('shutter')) {
      const angle=-1.72*(shutters?.[Number(id.at(-1))]??1);
      // Outward-hinged shutters pivot above the sight line.
      m.rotation.z=angle;
      m.position.set(-.048,-.395,0);
    } else if(id==='weight') {
      m.position.set(glass?4.105:4.48,glass?-1.472:-1.465,-2.58);
      m.rotation.y=glass?Math.PI:0;
    } else if(id==='wick' && lamp!==m.userData.intensity) {
      m.userData.intensity=lamp;
      const c=m.geometry.attributes.color;
      for(let j=0;j<c.count;j++) c.setXYZ(j,.096+7*lamp,.054+3.82*lamp,.011+.65*lamp);
      c.needsUpdate=true;
    } else if(id==='shade') {
      m.rotation.y=-lamp*1.75;
      m.position.set(.45,-1.26,-1.87);
    }
  }
}

function tools({face,rod,box}) {
  function turned(colour,s,p,h,profile,steps=12) {
    for(let i=1;i<profile.length;i++){
      const [u,r]=profile[i-1],[v,t]=profile[i];
      rod(colour,[s,p,h+u],[s,p,h+v],r,steps,t);
    }
  }
  function curve(colour,r,n,fn,sides=5) {
    let a=fn(0);
    for(let i=1;i<=n;i++){
      const b=fn(i/n);
      rod(colour,a,b,r,sides,r,false);
      a=b;
    }
  }
  function star(colour,point,r) {
    const at=i=>point(Math.cos(i*tau/16)*r*(i%2?.28:i%4?.63:1),Math.sin(i*tau/16)*r*(i%2?.28:i%4?.63:1));
    for(let i=0;i<16;i++) face(i%2?colour:brass,point(0,0),at(i),at(i+1));
  }
  // Rolled edges catch window light above the matte underside.
  function ledge(colour,a,b,p,q,h,thickness) {
    box(colour,a,b,p,q,h-thickness,h-.014);
    box(colour,a+.015,b-.015,p+.015,q-.015,h-.014,h);
    for(const x of [a+.008,b-.008]) rod(colour,[x,p+.008,h-.014],[x,q-.008,h-.014],.013,7);
    for(const y of [p+.008,q-.008]) rod(colour,[a+.008,y,h-.014],[b-.008,y,h-.014],.013,7);
  }
  function lamp(x,y,z,signal) {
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

function windows({use,box,face,rod}, {turned,curve,star,ledge,lamp}) {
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
    const at=(j,z)=>[.164*Math.cos(j*.225),.164*Math.sin(j*.225),z];
    face(i===0||i===10?gold:brass,at(i-7,-.185),at(i-6,-.185),at(i-6,.144),at(i-7,.144));
  }
  for(let i=0;i<3;i++)rod(ink,[.169,-.071,-.091+i*.058],[.169,i===2?.054:-.005,-.091+i*.058],.008,4);
}

function bench({use,box,rod,face,panel},{curve,star}) {
  use('05','paint',null,'bench');
  const edge=(u,v)=>[.16+.68*u+.088*Math.sin(v*Math.PI),-1.794+3.588*v];
  for(let i=0;i<12;i++){
    const l=i/12,r=(i+1)/12;
    const wall=(v,z)=>[...edge(1,v),z];
    face(i%2?navy:teal,wall(l,-2.45),wall(r,-2.45),wall(r,-2.04),wall(l,-2.04));
    if(i%2===0) star(gold,(q,h)=>[wall((l+r)/2,0)[0]+.014,wall((l+r)/2,0)[1]+q,-2.227+h],.082);
  }
  for(const h of [-2.407,-2.061])curve(brass,.022,12,t=>[...edge(1,t),h]);
  const cushion=(u,v)=>[...edge(u,v),-1.99+.123*Math.sin(u*Math.PI)**.52*(.85+.15*Math.cos(16*Math.PI*v))];
  use('05','fittings',null,'piping');
  for(let i=0;i<10;i++)for(let j=0;j<20;j++) {
    const a=i/10,b=(i+1)/10,p=j/20,q=(j+1)/20;
    panel('cushion',lapis,[cushion(a,p),cushion(b,p),cushion(b,q),cushion(a,q)],[[a,p],[b,p],[b,q],[a,q]]);
  }
  use('05','paint',null,'bench');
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

function desk({use,face,rod,box,panel},{turned,ledge,lamp,star}) {
  use('05','paint',null,'desk');
  for(const x of [3.583,5.057])for(const y of [2.375,2.938]){
    turned(rose,x,y,-2.45,[[0,.082],[.096,.065],[.144,.086],[.24,.054],[.61,.085],[.682,.091]],8);
    for(const z of [-2.329,-1.844]) rod(brass,[x,y,z],[x,y,z+.03],.087);
  }
  box(rose,3.538,5.108,2.288,3,-1.914,-1.666);
  for(let i=0;i<3;i++) {
    const x=3.81+i*.515;
    box(oak,x-.245,x+.245,2.263,2.29,-1.898,-1.691);
    box(rose,x-.217,x+.217,2.258,2.269,-1.881,-1.708);
    rod(gold,[x,2.219,-1.791],[x,2.258,-1.791],.034,9,.02);
  }
  ledge(rose,3.485,5.16,2.246,3.05,-1.58,.09);
  box(gold,3.509,5.14,2.239,2.25,-1.623,-1.612);
  box(teal,3.825,4.88,2.265,2.995,-1.59,-1.572);
  const top=(x,y,lift=0)=>[x,y,-1.554+(y-2.31)*.102+lift];
  const leaf=(x,y,z)=>top(x,y,z+.021*Math.sin(Math.abs(x-4.31)*7));
  use('05','papers',null,'pages');
  for(const side of [-1,1]) for(let i=0;i<8;i++){
    const u=i/8,v=u+.125,a=4.31+side*u*.437,b=4.31+side*v*.437;
    const left=side===1?u:1-u,right=side===1?v:1-v;
    panel(side===1?'log':'map',ivory,[leaf(a,2.31,.028),leaf(b,2.31,.028),leaf(b,2.931,.028),leaf(a,2.931,.028)],
      [[left,0],[right,0],[right,1],[left,1]]);
  }
  use('05','paint',null,'desk');
  box(rose,3.84,4.779,2.287,2.965,-1.572,-1.554);
  for(const y of [2.31,2.931])for(const side of [-1,1])for(let i=0;i<8;i++){
    const a=4.31+side*i*.054625,b=a+side*.054625;
    face(linen,[a,y,-1.556],[b,y,-1.556],leaf(b,y,.028),leaf(a,y,.028));
  }
  for(const x of [3.873,4.747])face(linen,[x,2.31,-1.556],[x,2.931,-1.556],leaf(x,2.931,.028),leaf(x,2.31,.028));
  for(const [j,c] of [scarlet,teal,gold].entries()){
    const x=4.17+j*.076;
    face(c,top(x,2.306,.03),top(x+.036,2.306,.03),[x+.028,2.202,-1.733],[x,2.202,-1.706]);
  }
  lamp(3.68,2.806,-1.577,false);
  turned(navy,4.947,2.832,-1.576,[[0,.078],[.091,.085],[.118,.049],[.158,.041]],8);
  rod(linen,[4.947,2.83,-1.421],[5.102,2.997,-1.113],.014);
  for(let j=0;j<13;j++){
    const y=2.917+j*.007;
    rod(ivory,[5.028+j*.005,y,-1.26+j*.011],[5.05+j*.005,y-.031,-1.22+j*.011],.009);
  }
  for(const x of [4.784,4.818])rod(gold,[x,2.43,-1.572],[x+.076,2.697,-1.572],.01);
  star(brass,(s,h)=>[4.947+s,2.737,-1.512+h],.044);
  use('05','metal',null,'weight');
  const r=[.084,.071,.091,.077,.058,.086,.105,.076];
  const at=(i,z)=>[r[i%8]*Math.cos(tau*i/8),r[i%8]*Math.sin(tau*i/8),z];
  for(let i=0;i<8;i++){
    face(i%2?teal:lapis,at(i,-.022),at(i+1,-.022),at(i+1,.008),at(i,.008));
    face(i%3===0?cyan:lapis,at(i,.008),at(i+1,.008),[.023,0,.061]);
  }
}

function berth({use,box,face,rod,panel},{turned,curve,ledge}) {
  use('05','paint',null,'berth');
  ledge(rose,2.34,4.74,-2.98,-2.1,-1.94,.197);
  for(const s of [2.405,4.665])for(const p of [-2.916,-2.18])
    turned(oak,s,p,-2.45,[[0,.066],[.448,.06],[.505,.082],[.557,.053],[1.93,.044],[1.994,.063],[2.04,.04]],7);
  box(linen,2.376,4.713,-2.923,-2.157,-1.94,-1.737);
  box(ink,2.44,4.615,-2.813,-2.252,-2.449,-2.14);
  box(ivory,2.483,2.914,-2.88,-2.238,-1.739,-1.59);
  box(teal,3.04,4.571,-2.916,-2.133,-1.751,-1.682);
  for(let i=0;i<3;i++)box(gold,3.124+i*.041,3.143+i*.041,-2.92,-2.124,-1.69,-1.677);
  rod(brass,[2.349,-2.174,-.443],[4.723,-2.174,-.443],.026);
  for(const sign of [-1,1]){
    const fold=(t,u)=>[3.54+sign*(1.103-t*(.474+.092*Math.sin(6*u)-.057*Math.sin(Math.PI*u))),
      -2.192+.053*Math.cos(t*26+.66*Math.sin(6*u))+.055*Math.sin(5*u),-.475-1.46*u];
    for(let j=0;j<23;j++)for(let k=0;k<8;k++){
      const a=j/23,b=(j+1)/23,p=k/8,q=p+.125;
      face(k===7?brass:j%6<2?navy:lapis,fold(a,p),fold(b,p),fold(b,q),fold(a,q));
    }
    curve(gold,.009,12,t=>fold(1,t));
    curve(gold,.024,16,t=>[3.54+sign*(1.11-.545*t),-2.066,-1.36+.09*Math.sin(t*Math.PI)]);
    for(let j=0;j<6;j++)rod(gold,[3.54+sign*(.74+.064*j),-2.18,-.47],[3.54+sign*(.74+.064*j),-2.18,-.408],.027);
  }
  // Pinned botanical plate on the small bulkhead above the open bunk.
  use('05','papers',null,'pages');
  panel('botany',ivory,[[3.11,-3.07,-1.467],[3.953,-3.07,-1.467],[3.953,-3.07,-.594],[3.11,-3.07,-.594]]);
  use('05','paint',null,'berth');
  box(rose,3.088,3.973,-3.116,-3.072,-1.484,-.574);
}

function helm({use,face,rod,box,panel},{turned,curve,ledge}) {
  use('01','paint',null,'helm');
  turned(rose,3.337,0,.36,[[0,.202],[.074,.196],[.128,.127],[.606,.116],[.78,.16]]);
  rod(rose,[3.07,0,1.09],[3.464,0,1.09],.172,16);
  for(let i=0;i<8;i++)rod(i===0||i===7?brass:linen,[3.161+i*.033,0,1.09],[3.192+i*.033,0,1.09],.179,14);
  const wheel=(a,r,x=3.1)=>[x,r*Math.cos(tau*a),1.09+r*Math.sin(tau*a)];
  curve(rose,.055,36,t=>wheel(t,.473),8);
  for(const r of [.465,.501])curve(brass,.01,36,t=>wheel(t,r,3.051));
  for(let i=0;i<8;i++){
    const a=i/8;
    for (const [r,R,x,y,c] of [[.086,.157,.058,.043,gold],[.157,.298,.047,.028,oak],[.298,.413,.028,.038,rose],
      [.413,.523,.038,.042,brass],[.523,.577,.03,.044,oak],[.577,.643,.044,.028,oak],[.643,.681,.043,.036,brass]])
      rod(c,wheel(a,r),wheel(a,R),x,8,y);
    rod(gold,wheel(a,.477,3.032),wheel(a,.477,3.054),.019);
  }
  rod(brass,[3.016,0,1.09],[3.073,0,1.09],.102,16,.153);
  rod(gold,[3.003,0,1.09],[3.015,0,1.09],.047,12,.076);
  // Binnacle pocket within the helm's existing starboard envelope.
  turned(navy,3.32,-.547,.36,[[0,.121],[.054,.138],[.14,.092],[.882,.08],[.973,.146]]);
  turned(brass,3.32,-.547,1.333,[[0,.162],[.042,.173],[.075,.15]],16);
  for(let i=0;i<12;i++){
    const edge=(j,h)=>[3.32+.157*Math.cos((j-6)*tau/24),-.547+.157*Math.sin((j-6)*tau/24),h];
    face(navy,edge(i,1.391),edge(i+1,1.391),edge(i+1,1.523),edge(i,1.523));
    face(brass,edge(i,1.52),edge(i+1,1.52),[3.316,-.547,1.57]);
  }
  use('01','fittings',null,'dial');
  for(let i=0;i<24;i++){
    const at=j=>[.5+.5*Math.cos(j*tau/24),.5+.5*Math.sin(j*tau/24)];
    const pos=([x,y])=>[3.32+(x-.5)*.285,-.547+(y-.5)*.285,1.412];
    const uv=[[.5,.5],at(i),at(i+.5),at(i+1)];
    panel('compass',ivory,uv.map(pos),uv);
  }
  use('01','metal',null,'helm');
  for(const side of [-1,1])
    face(side===1?scarlet:ink,[3.318,-.569,1.419],[3.322,-.525,1.419],[3.32+side*.118,-.547+side*.026,1.419]);
  rod(gold,[3.32,-.547,1.42],[3.32,-.547,1.437],.022);
}

function rail({use,rod,face,box},{turned,curve,star}) {
  function bell(x,p,h) {
    turned(gold,x,p,h-.147,[[0,.15],[.022,.142],[.059,.103],[.182,.079],[.219,.045],[.25,.023]],14);
    rod(iron,[x,p,h-.202],[x,p,h-.138],.026);
    rod(brass,[x,p,h+.083],[x,p,h+.226],.018);
    rod(oak,[x+.176,p,h-.605],[x+.176,p,h+.238],.047);
    rod(oak,[x-.056,p,h+.225],[x+.208,p,h+.225],.035);
  }
  use('02','metal',null,'home');
  bell(17.21,-4.42,1.34);
  use('03','metal',null,'watch');
  bell(35.3,1.45,1.55);
  use('03','paint',null,'swallow');
  for(const side of [-1,1]) {
    const at=(s,p,h)=>[s,side*p,h];
    face(gold,at(38.2,.85,1.32),at(38.4,.39,1.607),at(39.04,.008,1.45),at(38.52,.006,1.295));
    face(navy,at(38.24,.87,1.34),at(38.42,.4,1.616),at(37.638,1.103,1.866));
    face(brass,at(38.52,.006,1.31),at(38.743,.15,1.338),at(38,.18,1.18));
  }
  rod(rose,[38.61,0,.72],[38.77,0,1.362],.043);
  rod(oak,[38.61,0,.73],[38.61,0,.352],.083);
  rod(navy,[38.817,0,1.415],[39.08,0,1.49],.124,9,.054);
  rod(brass,[39.07,0,1.49],[39.207,0,1.476],.038,6,.002);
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

export function fitOut(kit) {
  const t=tools(kit);
  for(const build of [windows,bench,desk,berth,helm,rail,cabin]) build(kit,t);
}

function cabin({use,panel,box,face,rod},{curve,turned,lamp,star,ledge}) {
  use('05','fittings','living','carpet');
  const carpet=(x,p)=>[x,p,-2.444];
  panel('panel',[.53,.68,.97],[carpet(1.52,-1.44),carpet(5.14,-1.44),carpet(5.14,1.44),carpet(1.52,1.44)]);
  use('05','paint','living','carpet');
  for(const x of [1.52,5.14])for(let i=0;i<75;i++){
    const p=-1.431+.03825*i;
    const end=x+(x<2?-1:1)*(.065+.02*Math.sin(19*i));
    face(i%6===0?navy:linen,[x,p,-2.445],[x,p+.024,-2.445],[end,p+.03,-2.446],[end,p+.007,-2.446]);
  }
  use('05','metal',null,'carving');
  // Knees curve into the deckhead rather than ending in a square notch.
  for(const s of [1,2.5,4,5.5]) {
    const w=halfWidth('living',s);
    for(const side of [-1,1]){
      const knee=(u,z)=>[s,side*(w-.054-.77*u*u),-.868+.685*(1-(1-u)**2)+z];
      curve(rose,.081,6,t=>knee(t,0),6);
      curve(brass,.013,6,t=>knee(t,-.079));
    }
    rod(rose,[s,-w,-.21],[s,w,-.21],.083,8);
    rod(brass,[s,-w,-.292],[s,w,-.292],.015);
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
    const p=i===0?-1.146:i===1?.996:1.32,colour=i===1?navy:linen;
    const corner=(u,v)=>[.348+.17*(1-v)+.12*Math.sin(v*Math.PI)*Math.sin(u*Math.PI),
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
  const throwAt=(u,v)=>{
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
  // A short shelf of repair ledgers and fresh sprigs above the desk.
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
