import type {ShipKit, DeckFrame, Parts} from './model.ts';
import {required} from '../../../shared/guards.ts';
// Room 10. The hanging canvas, punched stars and stitching share one
// catenary. The empty berth below has a separate eye from the walking pose.
import {OBSTACLES} from '../../../shared/ship-plan.ts';

const berth=required(OBSTACLES.find(o=>o.id==='hammock'), 'hammock');
const centre=(berth.s0+berth.s1)/2, across=(berth.p0+berth.p1)/2;
export const restTarget={surface:'living',at:[centre,across,-1.66],half:[1.2,.34,.54],reach:1.78};
export const restView=[centre,-3.54,-1.565,0,1.535];
const tau=2*Math.PI, cos=Math.cos, sin=Math.sin;
const walnut=[.19,.064,.023], oak=[.48,.179,.045], coal=[.026,.022,.016], cream=[1.25,.989,.63];
const sail=[.822,.603,.351], hemp=[.529,.333,.153], red=[.655,.119,.039], gold=[1.27,.61,.087];
const brass=[.561,.239,.034], navy=[.021,.068,.167], denim=[.049,.166,.381], chalk=[1.35,1.306,1.103];
// Haul the unused berth up against the hull by its inboard edge. The
// punched lining then faces both the open doorway and the sleeping eye.
const upper={p:-3.61,h:-.755,sag:.216,span:.88,half:.22,lip:.06,tilt:.205,hook:-.194};
const lower={p:-3.43,h:-1.918,sag:.378,span:.942,half:.215,lip:.152,tilt:0,hook:-1.147};

function cloth(tier: typeof upper,u: number,v: number) {
  const rise=tier.sag*(Math.cosh(u*1.68)-1)/(Math.cosh(1.68)-1);
  const width=tier.half*(1-.39*u*u);
  const tuck=.013*(.27+u*u)*sin(v*22+u);
  return [centre+tier.span*u,tier.p+width*v,tier.h+rise+tier.lip*v*v+tier.tilt*v+tuck];
}
const cols=24,rows=12;
const fabric=(tier: typeof upper,i: number,j: number)=>cloth(tier,2*i/cols-1,2*j/rows-1);
const marks=[[8,7],[9,5],[11,6],[12,4],[13,5],[15,4],[15,7]];
const skyCloth=[.025,.07,.165];
export const starPositions=marks.map(([i,j])=>fabric(upper,i+.5,j+.5));

// Trace a star within the cell. Four triangle fans meet along the diagonal
// stitches at the corners. There is no face across the light itself.
function perforation(face: ShipKit['face'],i: number,j: number) {
  const at=(u: number,v: number)=>fabric(upper,i+.5+u,j+.5+v);
  const ray=(k: number)=>{
    const r=k%2?.216:k%4?.34:.475;
    return at(r*cos(k*tau/16),r*sin(k*tau/16));
  };
  for(let n=0;n<4;n++) {
    const here=at(n===0||n===3?.5:-.5,n<2?.5:-.5);
    const next=at(n===0||n===1?-.5:.5,n===0||n===3?.5:-.5);
    for(let k=n*4;k<(n+1)*4;k++) face(skyCloth,here,ray(k),ray(k+1));
    face(skyCloth,here,ray(4*n+4),next);
  }
}

function hammock({face,rod}: ShipKit,tier: typeof upper) {
  for(let i=0;i<cols;i++) for(let j=0;j<rows;j++) {
    if(tier===upper && marks.some(([u,v])=>u===i && v===j)) {
      perforation(face,i,j);
      continue;
    }
    const c=j===0||j===rows-1?hemp:j===2||j===9?cream:
      tier===upper && j>=3 && j<9?skyCloth:sail;
    face(c,fabric(tier,i,j),fabric(tier,i,j+1),fabric(tier,i+1,j+1),fabric(tier,i+1,j));
  }
  for(const side of [-1,1]) {
    const anchor=[centre+side*1.148,tier.p,tier.hook];
    for(let i=0;i<cols;i++) {
      const y=side===1?rows:0;
      rod(cream,fabric(tier,i,y),fabric(tier,i+1,y),.009,5,.009,false);
    }
    for(let j=0;j<=rows;j+=2) {
      const eye=cloth(tier,side,2*j/rows-1);
      rod(cream,eye,anchor,.006,5,.008,false);
      const binding=eye.map((v,k)=>v+.084*(anchor[k]-v));
      rod(hemp,eye,binding,.011,5,.011,false);
    }
    rod(brass,anchor,[anchor[0]+side*.036,anchor[1],anchor[2]],.029,9);
  }
}

function patchwork({face,rod}: ShipKit,tier: typeof upper,side: number) {
  const point=(i: number,j: number)=>{
    const u=side*(.39+.032*i), v=Math.min(1,j*.2-.6);
    const [s,p,h]=cloth(tier,u,v);
    const hang=Math.max(0,j-8);
    return [s,p+(hang?.017+.007*cos(4*i):0),h+.027-hang*.051+.006*sin(4*i)];
  };
  for(let i=0;i<10;i++) for(let j=0;j<15;j++) {
    const patch=(Math.floor(i/2)+Math.floor(j/3)*3)%7;
    const c=i===1||j===13?red:patch===1?cream:patch%3===0?denim:navy;
    face(c,point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1));
    if(j===14) {
      const [x,y,z]=point(i,j+1);
      rod(cream,[x,y,z],[x+.008,y,z-.042-.007*cos(i)],.004,4);
    }
  }
}

function constellation({face,rod,use,curve}: ShipKit) {
  // Follow the curved surface between the punched rays with gold thread.
  for(let k=1;k<marks.length;k++) {
    const [i,j]=marks[k-1],[x,y]=marks[k];
    const at=(t: number)=>{
      const [s,p,h]=fabric(upper,.5+i+(x-i)*t,.5+j+(y-j)*t);
      return [s,p,h-.008];
    };
    for(let n=0;n<4;n++) rod(gold,at(.24+.144*n),at(.337+.144*n),.0025,4);
  }
  // A sickle sewn to the lower surface. Each hem stitch runs along the
  // cloth, with a short standing loop where the thread turns.
  const moon=(j: number,inner: boolean)=>{
    const a=.5*Math.PI+j*Math.PI/22;
    const [x,y,z]=cloth(upper,(.051+.056*cos(a)*(inner?.14:1))/upper.span,.262+.197*sin(a));
    return [x,y,z-.012];
  };
  for(let i=0;i<22;i++) {
    const a=moon(i,false),b=moon(i+1,false),c=moon(i+1,true),d=moon(i,true);
    if(i===0) face(gold,a,b,c);
    else if(i===21) face(gold,a,b,d);
    else face(i%3?gold:cream,a,b,c,d);
  }
  for(const inner of [false,true]) curve(hemp,.002,22,t=>moon(22*t,inner),4);
  // The blue pocket seam wanders round the holes, away from the light.
  for(const v of [-.73,.82]) for(let i=0;i<40;i++) {
    const point=(t: number)=>{
      const [x,y,z]=cloth(upper,t,v);
      return [x,y,z-.007];
    };
    const u=i*.028-.56;
    rod(denim,point(u),point(u+.018),.0027,4,.0027,false);
  }
  // Fit the hood parallel to the hauled canvas. Its outboard edge covers
  // the grazing rays from the door, the inboard edge those from the bed.
  const corner=(x: number,p: number,h: number)=>[centre+x,upper.p+p,upper.h+p*upper.tilt/upper.half+h];
  const rim=(h: number): [number[],number[],number[],number[]]=>[corner(-.425,-.217,h),corner(.425,-.217,h),
    corner(.425,.118,h),corner(-.425,.118,h)];
  const glass=rim(.126), back=rim(.153);
  face(navy,...back);
  for(let i=0;i<4;i++) {
    const j=(i+1)%4;
    face(navy,glass[i],glass[j],back[j],back[i]);
    rod(hemp,glass[i],cloth(upper,(glass[i][0]-centre)/upper.span,i<2?-.87:.54),.006,6);
  }
  use('10','paint',null,'berth-lamp');
  face(chalk,...glass);
}

function trunks({box,rod,face}: ShipKit) {
  const floor=berth.h;
  for(const side of [-1,1]) {
    const s=centre+side*1.173;
    box(walnut,s-.026,s+.026,upper.p-.045,lower.p+.045,floor,-.1);
    for(const tier of [upper,lower]) {
      const h=tier.hook;
      box(brass,s-.027,s+.027,upper.p-.049,lower.p+.049,h-.037,h+.037);
    }
  }
  for(let i=0;i<3;i++) {
    const x=centre+(i-1)*.711,y=across+.27,h=floor+[.416,.292,.394][i];
    box(i===1?navy:oak,x-.325,x+.325,y-.535,y,floor,h-.056);
    box(i===1?denim:walnut,x-.331,x+.331,y-.54,y+.006,h-.056,h);
    for(const s of [x-.243,x+.243]) {
      box(coal,s-.026,s+.026,y-.543,y+.014,h-.046,h+.006);
      box(brass,s-.022,s+.022,y,y+.01,floor+.021,h-.046);
      for(const z of [floor+.046,h-.071]) rod(gold,[s,y+.01,z],[s,y+.016,z],.009,6);
    }
    box(brass,x-.031,x+.031,y+.006,y+.019,h-.102,h-.009);
    rod(coal,[x,y+.019,h-.072],[x,y+.024,h-.072],.009,6);
    const star=(j: number)=>{
      const a=j*tau/16,r=j%2?.022:j%4?.051:.079;
      return [x+r*cos(a),y+.004,floor+.102+r*sin(a)];
    };
    for(let j=0;j<16;j++)face(j%2?cream:gold,[x,y+.004,floor+.102],star(j),star(j+1));
  }
}

// The dog on the outboard partition is inlaid in shallow layers of
// walnut, chalk and ochre. Its red collar matches the patched blanket.
function portrait({box,rod,face}: ShipKit) {
  const x=25.664,p=-4.042,h=-1.156;
  box(walnut,x-.368,x+.368,p-.04,p,h-.296,h+.296);
  box(navy,x-.321,x+.321,p,p+.004,h-.249,h+.249);
  for(const side of [-1,1]) {
    const s=x+.336*side,z=h+.265*side;
    rod(gold,[s,p,h-.265],[s,p,h+.265],.016);
    rod(gold,[x-.336,p,z],[x+.336,p,z],.016);
  }
  function dab(c: readonly number[],u: number,v: number,r: number,w: number,layer: number,tilt: number=0) {
    const point=(a: number)=>[x+u+r*cos(a),p+.007+layer*.002,h+v+w*sin(a)+tilt*cos(a)];
    for(let i=0;i<14;i++)
      face(c,[x+u,p+.007+layer*.002,h+v],point(i*tau/14),point((i+1)*tau/14));
  }
  dab(denim,0,-.155,.3,.045,0);
  for(const u of [-.097,.11]) {
    dab(hemp,u+.032,-.095,.021,.087,1);
    dab(cream,u,-.091,.018,.089,2);
    dab(chalk,u+.01,-.171,.031,.013,3);
  }
  dab(cream,-.175,.065,.064,.027,1,-.046);
  dab(chalk,-.014,.01,.163,.077,3);
  dab(walnut,-.066,.039,.09,.049,4);
  dab(cream,.113,.068,.063,.098,4);
  dab(red,.125,.089,.066,.013,5,-.013);
  dab(gold,.166,.066,.011,.018,6);
  dab(oak,.132,.147,.07,.064,6);
  dab(chalk,.203,.131,.054,.026,7);
  dab(coal,.253,.145,.017,.014,8);
  dab(walnut,.076,.133,.031,.064,8,.012);
  dab(coal,.159,.161,.013,.014,8);
  dab(chalk,.164,.164,.004,.004,9);
}

function knots({box,rod}: ShipKit) {
  box(oak,23.05,23.079,-3.315,-2.125,-1.284,-.635);
  for(let j=0;j<7;j++) {
    const p=-3.2+.16*j;
    rod(brass,[23.079,p,-.719],[23.142,p,-.719],.019,7);
    const turn=(t: number)=>[23.119+.017*sin((2+j%3)*t),p+.059*sin(t*(1+j%3))*(1-.19*cos(t)),
      -.931+.135*cos(t*(1+Math.floor(j/3)))];
    const c=j===4?red:j%2?cream:sail;
    rod(c,[23.118,p,-.706],turn(0),.009,5);
    for(let i=0;i<32;i++) rod(c,turn(i*tau/32),turn((i+1)*tau/32),.01,4,.01,false);
    box(brass,23.079,23.083,p-.061,p+.061,-1.226,-1.173);
    box(walnut,23.083,23.086,p-.034,p+.034,-1.207,-1.194);
  }
}

function lantern({rod}: ShipKit) {
  const at=(h: number)=>[23.638,-3.303,h];
  rod(brass,at(-.1),at(-.338),.012,7);
  rod(walnut,at(-.338),at(-.398),.046,10,.116);
  rod(gold,at(-.398),at(-.428),.126,10);
  rod([3.2,1.41,.26],at(-.428),at(-.606),.083,12);
  rod(gold,at(-.606),at(-.635),.112,10);
  rod(brass,at(-.635),at(-.667),.094,10,.042);
  for(let i=0;i<8;i++){
    const x=23.638+.099*cos(i*tau/8), y=-3.303+.099*sin(i*tau/8);
    rod(brass,[x,y,-.428],[x,y,-.606],.009,5);
  }
}

export function berthRoom(kit: ShipKit) {
  kit.use('10','paint',null,'detail');
  portrait(kit);
  knots(kit);
  lantern(kit);
  trunks(kit);
  hammock(kit,lower);
  hammock(kit,upper);
  patchwork(kit,lower,1);
  patchwork(kit,upper,-1);
  constellation(kit);
}

export function updateBerths(meshes: Parts,{calendar = undefined}: DeckFrame={}) {
  const dusk=(calendar?.light??1)<.45;
  for(const m of meshes) {
    if(m.userData.shipPart!=='berth-lamp' || m.userData.dusk===dusk) continue;
    const c=m.geometry.attributes.color;
    const glow=dusk?[6,3,.43]:[2.9,4.2,5.6];
    for(let i=0;i<c.count;i++) c.setXYZ(i,glow[0],glow[1],glow[2]);
    c.needsUpdate=true;
    m.userData.dusk=dusk;
  }
}
