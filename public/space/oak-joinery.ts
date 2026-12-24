import type {OakKit} from './oak-kit.ts';
import {sheet} from './geometry.ts';

const oak = [.64,.36,.17], walnut = [.225,.10,.045], recess = [.085,.046,.035];
const porcelain = [.98,.82,.58], celadon = [.16,.43,.31], ink = [.042,.13,.17];
const honey = [.93,.44,.102], clay = [.7,.19,.068], jade = [.058,.184,.14];
const curve = (steps: number,point: (u: number) => number[]) => Array.from({length:steps+1},(_,i)=>point(i/steps));

// Local plan coordinates. Keep the return over a ceramic lip in the same
// profile so the inner wall is visible when looking down into the vessel.
function worktop({THREE,box,rod,lit}: Pick<OakKit, 'THREE' | 'box' | 'rod' | 'lit'>,x: number,y: number,z: number) {
  const block = (a: number,b: number,h: number,w: number,d: number,t: number,c: readonly number[],name?: string) => box(x+a,y+b,z+h,w,d,t,c,name);
  const line = (path: readonly (readonly number[])[],c: readonly number[],name='glaze',sides=8) => rod(path.map(([a,b,h,r])=>[x+a,y+b,z+h,r]),c,name,sides);
  const turn = (a: number,b: number,h: number,profile: readonly (readonly number[])[],c: readonly number[],name='glaze',sides=18) => {
    const section = profile.map(([height,r])=>new THREE.Vector2(r,height));
    const g = new THREE.LatheGeometry(section,sides);
    g.normalizeNormals();
    // A cool half-tone on the shaded side gives the clay its volume even
    // when the room switches to the flat fallback.
    const n=g.attributes.normal, colours=new THREE.BufferAttribute(new Float32Array(n.count*3),3);
    for (let i=0;i<n.count;i++) {
      const key=.53+.56*Math.max(0,.45*n.getX(i)+.68*n.getY(i)-.57*n.getZ(i));
      colours.setXYZ(i,key,key*.94+.06,key*.88+.12);
    }
    g.setAttribute('color',colours);
    g.translate(x+a,z+h,-y-b);
    lit(g,c,name);
  };
  // Tiny convex pulls have a neck, a rounded shoulder and a closed end.
  const knob = (a: number,b: number,h: number,r: number) => turn(a,b,h,[[0,r*.6],[r*.55,r*.52],[r,r],[r*1.5,r*.83],[r*1.7,0]],honey,'bronze',12);
  return {block,line,turn,knob};
}

export {oak, walnut, recess, porcelain, celadon, ink, honey, clay, jade, curve, worktop};

// On a vertical dial, u runs to the viewer's right and t towards the
// viewer. All dimensions are fractions of the bezel radius. Use the same
// turning for the Old Gallery clock and the smaller weather instruments.
export function dial(kit: OakKit,[x,y,z]: readonly number[],[nx,ny]: readonly number[],radius: number) {
  const p=(u: number,h: number,t: number,r: number)=>[x+radius*(nx*t-ny*u),y+radius*(ny*t+nx*u),z+radius*h,r*radius];
  const stroke=(path: readonly (readonly number[])[],c: readonly number[],name='paper',sides=6)=>kit.rod(path.map(([u,h,t,r])=>p(u,h,t,r)),c,name,sides);
  const disk=(profile: readonly (readonly number[])[],c: readonly number[],name='bronze',segments=48)=>{
    const {THREE}=kit;
    const g=new THREE.LatheGeometry(profile.map(([t,r])=>new THREE.Vector2(radius*r,radius*t)),segments);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(nx,0,-ny)));
    g.translate(x,z,-y);
    kit.lit(g,c,name);
  };
  const tick=(angle: number,inner: number,outer: number,thickness: number,c: readonly number[])=>{
    const mark=(r: number)=>[r*Math.sin(angle),r*Math.cos(angle),.067,thickness];
    stroke([mark(inner),mark(outer)],c,'paper',4);
  };
  const needle=(angle: number,length: number,width: number,t: number,c: readonly number[])=>{
    const end=(r: number,w: number)=>[r*Math.sin(angle),r*Math.cos(angle),t,w];
    stroke([end(-.156,.004),end(-.117,width),end(.11,width*.64),
      end(length*.75,width),end(length,.002)],c,'paper',8);
  };
  disk([[-.044,.967],[.034,1],[.083,.982],[.103,.942],[.084,.899],[.042,.894]],honey);
  disk([[.056,.898],[.057,0]],porcelain,'paper');
  disk([[.067,.898],[.076,.911],[.079,.916]],recess);
  return {stroke,disk,tick,needle};
}

// A pair of curved cloth faces sewn along one perimeter. The local u and v
// coordinates also locate the buttons and the dimples beneath them.
export function upholsteredPad(kit: OakKit,point: (u: number, v: number, h: number) => number[],outward: readonly number[],depth: number,cloth: readonly number[] | null,piping: readonly number[],buttons: readonly (readonly number[])[]=[],weave: ((u: number, v: number) => readonly number[]) | null=null) {
  const segments=16;
  const shape=(u: number,v: number,h: number)=>point(u*(1-.106*v**8),v*(1-.123*u**8),h);
  const tuck=(u: number,v: number)=>buttons.reduce((n,[a,b])=>n+Math.exp(-42*((u-a)**2+(v-b)**2)),0);
  for(const side of [-1,1]) {
    const pad=sheet(kit.THREE,(s,t)=>{
      const u=2*s-1,v=2*t-1, loft=Math.sqrt((1-u**4)*(1-v**4));
      return shape(u,v,side*depth*loft*(1-.48*tuck(u,v)));
    },{ns:segments,nt:segments,outward:outward.map(a=>a*side)});
    const {color}=pad.attributes;
    for(let i=0;i<color.count;i++) {
      const u=2*(i%(segments+1))/segments-1, v=2*Math.floor(i/(segments+1))/segments-1;
      const shade=1-.47*tuck(u,v)-.42*Math.max(u**6,v**6)+.05*Math.cos(21*u+v);
      if(weave) {
        const [r,g,b]=weave(u,v);
        color.setXYZ(i,r*shade,g*shade,b*shade);
      } else color.setXYZ(i,shade,shade,shade);
    }
    kit.lit(pad,cloth,'linen');
  }
  const rim=[];
  for (const sign of [1,-1]) {
    for(let i=0;i<segments;i++) rim.push([...shape(sign*(2*i/segments-1),-sign,0),.008]);
    for(let i=0;i<segments;i++) rim.push([...shape(sign,sign*(2*i/segments-1),0),.008]);
  }
  // Meet in the middle of a straight seam so both end tangents agree.
  kit.rod([...rim.slice(segments/2),...rim.slice(0,segments/2+1)],piping,'linen',6);
  for(const [u,v] of buttons) {
    const h=.52*depth*Math.sqrt((1-u**4)*(1-v**4));
    kit.rod([[...shape(u,v,h-.01),.013],[...shape(u,v,h+.008),.014],
      [...shape(u,v,h+.013),.001]],piping,'linen',8);
  }
}

// The deck instrument has space for a longer tube and a wider stance.
// The smaller one keeps its feet clear of the Cottage Lookout sill.
export function lookoutScope(kit: OakKit,[x,y]: readonly number[],z: number,deck=false) {
  const {THREE,lit}=kit, {line,turn}=worktop(kit,x,y,z);
  const black=[.027,.022,.018], gold=[1.03,.56,.147];
  for(let i=0;i<3;i++) {
    const angle=i*2*Math.PI/3+(deck ? .39 : 0);
    const foot=(h: number,r: number)=>{
      const s=.239-.163*h+(deck ? .19*(1-h/1.15) : 0);
      return [s*Math.cos(angle),s*Math.sin(angle),h,r];
    };
    const [a,b]=foot(0,0);
    turn(a,b,0,[[0,.03],[.03,.031],[.066,.024],[.066,0]],black,'bronze',10);
    line([foot(.029,.019),foot(.593,.027),foot(.627,.037),foot(1.151,.043)],walnut,'joinery',10);
    for(const h of [.074,.573,1.088]) {
      const r=h<.1?.026:h<1?.032:.046;
      line([foot(h,r),foot(h+.031,r),foot(h+.036,r-.006)],gold,'bronze',10);
    }
    line([foot(.53,.009),[0,0,.416,.009]],honey,'bronze');
  }
  turn(0,0,.398,[[0,.007],[.024,.027],[.042,.008],[.188,.008],[.201,.001]],walnut);
  turn(0,0,.579,[[0,.008],[.009,.135],[.03,.143],[.031,0]],oak,'joinery');
  turn(0,0,1.12,[[0,0],[0,.11],[.032,.11],[.055,.105],[.065,.08],[.083,.081],[.092,.052],[.17,.044]],honey,'bronze');
  const yaw=deck ? Math.atan(.54) : 0;
  for (const sign of [-1,1]) {
    const axle=(s: number,h: number,r: number)=>{
      const offset=sign*s*(deck ? 1.38 : 1);
      return [-offset*Math.sin(yaw),offset*Math.cos(yaw),h,r];
    };
    line([[0,0,1.234,.04],axle(.086,1.273,.032),axle(.1,1.365,.033)],honey,'bronze');
    line([axle(0,1.365,.024),axle(.126,1.365,.024),axle(.133,1.365,.041),
      axle(.15,1.365,.041),axle(.155,1.365,.001)],black,'bronze',14);
    line([axle(.145,1.365,.026),axle(.162,1.365,.023),axle(.165,1.365,.001)],gold,'bronze',12);
  }
  const axis=(deck ? new THREE.Vector3(-1,.57,.54) : new THREE.Vector3(1,.134,.357)).normalize();
  const rotation=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis);
  const barrel=(profile: readonly (readonly number[])[],colour: readonly number[],name='bronze')=>{
    const g=new THREE.LatheGeometry(profile.map(([u,r])=>new THREE.Vector2(r*(deck ? 1.42 : 1),u*(deck ? 1.9 : 1))),28);
    g.applyQuaternion(rotation);
    g.translate(x,z+1.365,-y);
    const n=g.attributes.normal, shade=new THREE.BufferAttribute(new Float32Array(n.count*3),3);
    for(let i=0;i<n.count;i++) {
      const k=Math.max(0,.654*n.getY(i)+.739*n.getZ(i));
      const v=.48+.53*Math.max(0,n.getY(i))+.83*k**25;
      shade.setXYZ(i,v,v,v);
    }
    g.setAttribute('color',shade);
    lit(g,colour,name);
  };
  barrel([[-.249,0],[-.249,.039],[-.239,.044],[-.215,.044],[-.209,.033],[-.179,.032]],black);
  barrel([[-.251,0],[-.25,.022],[-.248,.026]],jade,'glaze');
  barrel([[-.196,.03],[-.186,.049],[-.104,.05],[-.089,.067],[-.059,.069]],gold);
  barrel([[-.091,.064],[-.078,.074],[.13,.085],[.154,.094]],jade,'glaze');
  for(const [u,r] of [[-.161,.051],[-.083,.077],[.022,.082],[.116,.088]]) {
    barrel([[u-.006,r-.006],[u,r],[u+.012,r],[u+.016,r-.004]],gold);
  }
  barrel([[.13,.084],[.145,.103],[.212,.103],[.221,.096],[.221,.085],[.196,.081]],gold);
  barrel([[.199,.103],[.202,.105],[.21,.105],[.211,.103]],black);
  barrel([[.208,.084],[.194,.078],[.191,.045],[.188,0]],ink,'glaze');
  if (deck) {
    // A little finder runs parallel to the main tube on two saddles.
    const p=(u: number,h: number,r: number)=>[axis.x*u, -axis.z*u, 1.365+u*axis.y+h,r];
    for (const u of [-.11,.077])
      line([p(u,.09,.014),p(u,.184,.012)],gold,'bronze');
    line([p(-.212,.182,0),p(-.211,.182,.016),p(-.161,.182,.027),p(.122,.182,.03)],black,'bronze',12);
    for(const u of [-.176,.094])
      line([p(u,.182,.034),p(u+.036,.182,.034),p(u+.037,.182,.001)],gold,'bronze',12);
  }
}
