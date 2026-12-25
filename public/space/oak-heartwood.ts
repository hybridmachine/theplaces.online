import {hasKey, required} from '../../shared/guards.ts';
import type {OakKit, OakTools} from './oak-kit.ts';
import {niches, spiralPoint, spiralHeight} from '../../shared/oak-heartwood.ts';
import {OAK_PANES} from '../../shared/window-views.ts';
import {nicheDetails, wallLantern, rootLamp} from './oak-details.ts';
import {barkProfile, forkTimbers} from './great-fork.ts';
import {sheet, tube, mergeGeometries} from './geometry.ts';

const oak = [.79,.57,.43], dark = [.37,.25,.18], bark = [2,1.68,1.22];
const honey = [1.56,1.13,.61], stone = [1.25,1.19,1.04], iron = [.33,.34,.31];
const top = spiralHeight(0), bottom = spiralHeight(72);
const shaft = 2.4, lintel = 2.38, cap = 6.7;
const start = {step:0, z:top, id:'start'}, end = {step:0, z:bottom, id:'end'};
const width = (p: typeof ports[number]) => p === start || p === end ? .7 : .75;
const halfArc = (p: typeof ports[number]) => Math.asin(width(p)/shaft) * 12/Math.PI;
const ports = [start,...niches,end];
const green = required(niches.find(p => p.id === 'green'), 'green niche');

// Use the same radial seams for the bark, the niches and the hall's floor.
// Include the Green landing's outer corners where it rises through the hall.
const greenCorner = Math.atan(.75/3.9)*12/Math.PI;
const seams = [...new Set([0,3,8-greenCorner,8+greenCorner,9,15,21,24,
  ...ports.flatMap(p => [-1,1].map(sign => (24 + p.step + sign*halfArc(p))%24))])].sort((a,b)=>a-b);

function sectors(draw: (angle: (t: number) => number, ns: number, openings: typeof ports, mid: number) => void) {
  for (let i=1; i<seams.length; i++) {
    const a=seams[i-1], b=seams[i];
    if (b-a < .0001) continue;
    const mid=(a+b)/2, ns=Math.ceil((b-a)*3);
    const openings=ports.filter(p => Math.abs((mid-p.step+60)%24-12)<halfArc(p)).sort((p,q)=>p.z-q.z);
    draw(t=>a+t*(b-a),ns,openings,mid);
  }
}

export function forkCollar({THREE,lit,rod,box}: Pick<OakKit, 'THREE' | 'lit' | 'rod' | 'box'>) {
  sectors((angle,ns,openings) => {
    const cut=(opens: typeof ports[number]) => openings.includes(opens);
    const span = (s: number,t: number) => {
      const a=angle(s), [x,y]=spiralPoint(a,1);
      const edge=4/Math.max(Math.abs(x),Math.abs(y));
      const delta=(a-green.step)*Math.PI/12;
      const r=cut(green) ? Math.min(.75/Math.abs(Math.sin(delta)),3.9/Math.cos(delta)) : shaft;
      return [...spiralPoint(a, r+(edge-r)*t),top];
    };
    lit(sheet(THREE,span,{ns,nt:4,uvAt:([x,y]: readonly number[])=>[x,y]}),oak,'oak-floor');
    const low=cut(start) ? top+lintel : cut(green) ? green.z+lintel : top;
    lit(sheet(THREE,(s,t)=>{
      const step=angle(s), z=low+(cap-low)*t;
      const relief=barkProfile(step*Math.PI/12,z);
      return [...spiralPoint(step,shaft+relief),z];
    },{
      ns:ns*2,nt:14,outward:([x,y]: readonly number[])=>[x,y,0],tile:1.55,
      colour:([x,y,z]: readonly number[])=>{
        const v=.52+4*(Math.hypot(x,y)-shaft);
        return [v,v,v];
      },
    }),bark,'bark');
  });
  forkTimbers({rod,box});
}

const lamps = [4,12,20,28,36,44,52,60,68].map(step=>({
  step, centre:[...spiralPoint(step,2.327),spiralHeight(step)+1.78],
}));
const returnLamp=[-1.93,-3.18,bottom+1.76];
export const heartLights = [
  ...lamps.map(lamp=>lamp.centre),
  ...niches.map(p=>[...spiralPoint(p.step,3.829,.57),p.z+1.8]),
  [...rootLamp,1.75],[...returnLamp,.57],
];

function balustrade({rod,THREE,lit}: Pick<OakKit, 'rod' | 'THREE' | 'lit'>,upper: boolean) {
  const endStep=upper?-1.5:73.5;
  const at=(s: number,r: number,h: number,size: number)=>[...spiralPoint(s,r),spiralHeight(Math.max(0,Math.min(72,s)))+h,size];
  const cherry=[.88,.425,.213], umber=[.285,.122,.061], brass=[1.75,1.02,.42];
  const post=(s: number,r: number,end: boolean)=>{
    const shape=end ?
      [[.024,.066],[.14,.066],[.17,.078],[.2,.058],[.84,.052],[.87,.073],[.92,.066],
        [1.07,.066],[1.095,.088],[1.12,.055],[1.16,.074],[1.207,.052],[1.23,.002]] :
      [[.044,.042],[.15,.042],[.168,.049],[.195,.029],[.23,.041],[.34,.048],
        [.68,.022],[.73,.035],[.756,.026],[.8,.021],[.88,.038],[1.03,.038]];
    const sides=end?10:6;
    const g=tube(THREE,shape.map(([h,size])=>at(s,r,h,size)),{sides});
    const {color,uv}=g.attributes;
    const tints=end?[.45,.82,1.3,.58,.88,1.33,.53,.7,1.5,.32,.84,1.38,1.1]:
      [.48,.89,1.36,.35,1.2,1,.66,1.44,.41,.61,1.2,.55];
    for(let i=0;i<color.count;i++) {
      const v=tints[Math.floor(i/(sides+1))];
      color.setXYZ(i,v,v,v);
      uv.setXY(i,uv.getY(i)*.6,uv.getX(i));
    }
    lit(g,cherry,'polish');
  };
  for (const [h,r,size,c] of [[.057,.978,.063,umber],[.97,.96,.042,umber],[1.05,.96,.064,[1.24,.672,.33]]] as const) {
    if (upper) {
      // One continuous tube keeps the grain and crown smooth at step 24.
      const curve=[];
      for (let i=-3;i<=147;i++) curve.push(at(i/2,r,h,size));
      rod(curve,c,'polish',h===1.05?12:6);
    }
    if(h>.1) rod([at(endStep,r,h,size),at(endStep,shaft-.068,h,size)],c,'polish');
  }
  for (let s=upper?-1.5:24.5;s<=(upper?23.5:73.5);s++) post(s,.96,s===endStep);
  for(const r of [1.37,1.82,2.09,2.29]) {
    post(endStep,r,r===2.29);
    rod([at(endStep,r,0,.052),at(endStep,r,.105,.052)],umber,'polish',6);
  }
  if(upper) return;
  // A darker length of replacement wood, held by two brass sleeves.
  rod([34,34.5,35,35.5,36].map(s=>at(s,.96,1.05,.068)),cherry,'polish',12);
  for (const s of [34,36]) rod([-.15,-.12,.12,.15].map(d=>at(s+d,.96,1.05,Math.abs(d)>.12?.066:.074)),brass,'polish',12);
}

// The Seed of the Sky hangs entirely inside the unused central well. Split
// the suspension at the room boundary with a 5 mm gap, never shared faces.
export type HeartFrame = {motionSeconds?: number; calendar?: unknown; wind?: number} | undefined;

function seedOfTheSky({THREE, lit, rod, animated}: Pick<OakKit<HeartFrame>, 'THREE' | 'lit' | 'rod' | 'animated'>, upper: boolean) {
  const brass=[2.1,1.31,.46], aged=[1.18,.66,.25];
  const turned=(profile: readonly (readonly number[])[],tint=brass)=>rod(profile.map(([z,r])=>[0,0,z,r]),tint,'bronze',12);
  if (!upper) {
    turned([[bottom+.72,.012],[-.005,.012]]);
    for (const z of [-1.8,-4.2,-6.4]) {
      turned([[z-.065,.013],[z-.047,.027],[z-.025,.036],
        [z+.025,.036],[z+.047,.027],[z+.065,.013]]);
    }
    turned([[bottom+.30,.001],[bottom+.34,.037],[bottom+.43,.098],
      [bottom+.52,.112],[bottom+.575,.102]],aged);
    turned([[bottom+.578,.108],[bottom+.61,.119],[bottom+.65,.095],
      [bottom+.68,.045],[bottom+.72,.014]]);
    // Engraved cap ribs catch light without duplicating the turned surface.
    for(let i=0;i<10;i++) {
      const a=i*Math.PI/5;
      rod([[.113*Math.cos(a),.113*Math.sin(a),bottom+.61,.004],
        [.096*Math.cos(a),.096*Math.sin(a),bottom+.65,.004],
        [.047*Math.cos(a),.047*Math.sin(a),bottom+.68,.002]],aged,'bronze',5);
    }
    return;
  }
  turned([[0,.012],[cap,.012]]);
  const pieces: import('three').BufferGeometry[]=[], centre=3.1;
  const wire=(points: readonly (readonly number[])[],sides=6)=>pieces.push(tube(THREE,points,{sides}));
  // Two inclined meridians and a wider tilted ecliptic, all open wirework.
  for(const [r,tilt,azimuth] of [[.285,1.18,.23],[.335,1.38,1.68],[.379,.31,.72]]) {
    wire(Array.from({length:65},(_,i)=>{
      const a=i*Math.PI/32, x=r*Math.cos(a), y=r*Math.sin(a)*Math.cos(tilt);
      return [x*Math.cos(azimuth)-y*Math.sin(azimuth),
        x*Math.sin(azimuth)+y*Math.cos(azimuth),centre+r*Math.sin(a)*Math.sin(tilt),.006];
    }));
  }
  for(let i=0;i<6;i++) {
    const a=i*Math.PI/3+.17, z=centre+.055*Math.sin(2*a), r=.24+i*.025;
    const point=(r: number,h: number,size: number)=>[r*Math.cos(a),r*Math.sin(a),h,size];
    wire([point(.022,z,.004),point(r,z,.004)],5);
    wire([[-.027,.001],[-.019,.019],[0,.026],[.019,.019],[.027,.001]]
      .map(([h,size])=>point(r,z+h,size)),10);
  }
  const geometry=mergeGeometries(THREE,pieces);
  for(const piece of pieces) piece.dispose();
  if(animated) animated(geometry,brass,'bronze',[0,0,centre],(mesh,frame)=>{
    const seconds = frame?.motionSeconds ?? 0;
      mesh.rotation.y=Number.isFinite(seconds) ? seconds*.035 : 0;
  });
  else lit(geometry,brass,'bronze');

  // Pierced acorn lantern: an open cage around a warm ember, well above
  // the diagonal view through the well at z = .286, x = .18.
  turned([[1.55,.001],[1.59,.039],[1.63,.059]],aged);
  rod([[0,0,1.65,.024],[0,0,1.72,.048],[.012,0,1.79,.027],
    [0,0,1.84,.001]],[10,3.3,.59],'flame',9);
  for(let i=0;i<8;i++) {
    const a=i*Math.PI/4;
    rod([[.053*Math.cos(a),.053*Math.sin(a),1.63,.006],
      [.093*Math.cos(a),.093*Math.sin(a),1.73,.006],
      [.086*Math.cos(a),.086*Math.sin(a),1.84,.006]],brass,'bronze',5);
  }
  turned([[1.845,.091],[1.87,.104],[1.905,.085],[1.94,.043],[1.97,.013]]);
}

export function buildHeartwood(kit: OakKit<HeartFrame> & Pick<OakTools, 'face'>,upper: boolean) {
  const {THREE,lit,rod,face}=kit;
  const panel=(f: (u: number, v: number) => number[],ns: number,nt: number,outward: readonly number[] | ((point: number[]) => readonly number[]),tint: readonly number[],name?: string)=>lit(sheet(THREE,f,{ns,nt,outward}),tint,name);
  const up=[0,0,1], down=[0,0,-1];
  const tint=(i: number)=>i>48 ? stone : oak;
  const point=(s: number,r: number,z: number)=>[...spiralPoint(s,r),z];
  const wheel=(from: number,to: number,r: number,z: number,side: readonly number[],colour: readonly number[])=>panel((s,t)=>point(from+s*(to-from),r*(1-t),z),72,3,side,colour);

  // A continuous inner skin with holes at the four alcoves and at the two
  // ends of the flight. The root landing has its own stone wall below grade.
  sectors((angle,ns,openings) => {
    const low=upper?0:bottom-.45, high=upper?cap:0;
    let cursor=low;
    function wall(high: number) {
      if (high<=cursor) return;
      // Follow the same wandering grain across the sectors on either side
      // of each recess. Five repeats around the shaft join at the seam.
      const mid=angle(.5)*Math.PI/12;
      const phase=([x,y,z]: readonly number[])=>{
        const a=Math.atan2(-x,-y);
        return a+2*Math.PI*Math.round((mid-a)/(2*Math.PI))+.056*Math.sin(1.62*z+x)+.041*Math.sin(z*.87+y);
      };
      lit(sheet(THREE,(s,t)=>point(angle(s),shaft,cursor+(high-cursor)*t),{
        ns:ns*2,nt:Math.ceil((high-cursor)/.37),outward:([x,y]: readonly number[])=>[-x,-y,0],
        uvAt:(p: readonly number[])=>[phase(p)*5/(2*Math.PI),p[2]/1.64],
        colour:(p: readonly number[])=>{
          const a=phase(p), v=.74+.25*Math.sin(19*a)+.13*Math.cos(38*a+1.3);
          return [v*1.34,v*.8,v*.64];
        },
      }),bark,'bark');
    }
    for (const p of openings) {
      wall(Math.min(p.z,high));
      cursor=Math.max(cursor,p.z+lintel);
    }
    wall(high);
  });
  if(upper) wheel(0,24,shaft,cap,down,dark);
  else wheel(0,24,shaft,bottom-.45,up,iron);

  // A wedge has a pickable top, a closed underside, one riser and a fascia
  // facing the open well. The rail runs across joints without a level break.
  function tread(a: number,b: number,h: number,colour: readonly number[]) {
    const ns=Math.ceil((b-a)*3);
    const hue=.9+.14*Math.cos(b*9);
    // Ease the outer lip under the level floor at each landing. The slight
    // overlap closes the gap between the radial and rectangular grids.
    const landing = a<0 || a===72 || b===72 || niches.some(n=>n.step===b);
    const step=sheet(THREE,(s,t)=>point(a+s*(b-a),1+t*1.402,h-(landing && t===1 ? .0008 : 0)),{
      ns,nt:5,swapUv:colour===oak,tile:1.66,uvOffset:[.23*b,.42*b],
    });
    // The walker wears a light strip across the exposed leading edge.
    const wear=[.4,.93,1.21,1.17,.94,.34];
    for(let j=0;j<6;j++) for(let i=0;i<=ns;i++) {
      const v=hue*wear[j]*(i===ns?1.46:i===0?.55:1);
      step.attributes.color.setXYZ(j*(ns+1)+i,v,v,v);
    }
    lit(step,colour,colour===stone?'oak-stone-floor':'oak-floor');
    panel((s,t)=>point(a+s*(b-a),1+t*1.402,h-.17),ns,1,down,dark);
    panel((s,t)=>point(a+s*(b-a),1,h-.17*t),ns,1,([x,y])=>[-x,-y,0],dark);
    panel((s,t)=>point(b,1+1.4*s,h-.17*t),3,1,[...spiralPoint(b,0,1),0],colour===stone?iron:oak,colour===stone?'stone':'joinery');
    if (a>=0 && b<=72) panel((s,t)=>point(a,1+1.4*s,h-.17*t),1,1,[...spiralPoint(a,0,-1),0],dark);
    if (b===72) return;
    rod([[...point(b,1,h-.02),.019],[...point(b,2.4,h-.02),.019]],colour===stone?stone:honey,undefined,5);
  }
  if(upper) tread(-1.5,0,top,oak);
  for (let i=upper?1:25;i<=(upper?24:72);i++) tread(i-1,i,spiralHeight(i),tint(i));
  if(!upper) tread(72,73.5,bottom,stone);
  balustrade(kit,upper);
  if(!kit.bare) seedOfTheSky(kit,upper);
  for (const {step,centre} of lamps) if((step<24)===upper) wallLantern(rod,centre,spiralPoint(step,0,-1));
  if(!upper) for(let i=27;i<=69;i+=3) {
    if(i===48) continue;
    const curled=(j: number)=>i+.39*Math.sin(i+j*.62)+.044*j;
    const base=spiralHeight(i)-.36;
    for (const sign of [0,1,-1]) {
      const root=[];
      for(let j=0;j<=10;j++) {
        const a=curled(j)+sign*(.22+.16*Math.sin(.74*j)+.017*j);
        const size=(sign?.034:.066)*(.16+.92*j/10)*(i<48?.7:1);
        root.push([...point(a,2.4+size*.25,base+.42*j),size]);
      }
      rod(root,sign?[1.45,.85,.46]:[2.35,1.53,.78],'bark',6);
    }
  }

  for (const niche of niches) {
    const {id,step,z}=niche;
    if((step<=24)!==upper) continue;
    const point=(offset: number,r: number,h: number)=>[...spiralPoint(step,r,offset),z+h];
    const inward=[...spiralPoint(step,-1),0];
    const r0=(x: number)=>Math.sqrt(shaft**2-x*x);
    for (const s of [-1,1]) {
      const frame=[[.78,0,.032],[.817,.37,.061],[.8,1.37,.047],[.795,1.97,.052],
        [.742,2.19,.066],[.598,2.355,.08],[.29,2.412,.059],[0,2.428,.045]];
      rod(frame.map(([a,h,r])=>[...point(s*a,r0(a),h),r]),[2.1,1.35,.72],'bark');
    }
    for (const [h,n,tint,name] of [[0,up,oak,'oak-floor'],[lintel,down,dark]] as const) {
      panel((s,t)=>{
        const x=1.5*s-.75;
        return point(x,r0(x)-.006+(3.906-r0(x))*t,h);
      },12,3,n,tint,name);
    }
    for (const sign of [-1,1]) {
      const side=(s: number,t: number)=>point(sign*.75,r0(.75)+s*(3.9-r0(.75)),t*lintel);
      panel(side,3,4,[...spiralPoint(step,0,-sign),0],oak);
      if (id==='green') panel(side,3,4,[...spiralPoint(step,0,sign),0],dark);
    }
    const pane=hasKey(OAK_PANES, id) ? OAK_PANES[id] : undefined;
    const back=(a: number,b: number,l: number,h: number)=>panel((s,t)=>point(a+s*(b-a),3.9,l+t*(h-l)),2,3,inward,oak);
    if (pane) {
      const [w,h]=pane.half, middle=pane.centre[2]-z;
      back(-.75,-w,0,lintel);
      back(w,.75,0,lintel);
      back(-w,w,0,middle-h);
      back(-w,w,middle+h,lintel);
    } else back(-.75,.75,0,lintel);
    if (id==='green') {
      // The recess rises into the hall as a writing ledge. Its solid back
      // conceals the live foliage view from visitors on the other side.
      panel((s,t)=>point(s*1.5-.75,3.92,t*lintel),3,4,[...spiralPoint(step,1),0],dark);
      panel((s,t)=>point(s*1.54-.77,2.25+t*1.68,lintel+.012),3,3,up,oak);
      for (const a of [-.75,.75]) rod([[...point(a,3.9,1.32),.045],[...point(a,3.9,lintel),.045]],honey);
      rod([[...point(-.76,3.9,lintel),.045],[...point(.76,3.9,lintel),.045]],honey);
    }
    nicheDetails(kit,niche);
  }

  if(upper) return;
  // Follow the outside of the cylinder along the north side of the root
  // landing, leaving a 1.4 m throat onto the last tread.
  const edge=(x: number)=>Math.min(-1.7,-Math.sqrt(shaft**2-x*x));
  for (const [z,n,tint,name] of [[bottom,up,stone,'oak-stone-floor'],[bottom+lintel,down,iron,'stone']] as const) {
    lit(sheet(THREE,(s,t)=>{
      const x=4*s-2;
      return [x,-4.7+(4.708+edge(x))*t,z];
    },{ns:48,nt:10,outward:n,uvAt:([x,y]: readonly number[])=>[x*.33,y*.33],
      colour:([x,y]: readonly number[])=>{
        const border=Math.min(1,(2-Math.abs(x))*2.8,(y+4.7)*4);
        const v=(.26+.74*border)*(.65+.76*Math.exp(-1.65*(x*x+(y+4.15)**2)));
        return [v,v,v];
      }}),tint,name);
  }
  for (const sign of [-1,1]) {
    panel((s,t)=>{
      const x=sign*(.7+1.3*s);
      return [x,edge(x),bottom+lintel*t];
    },16,4,[0,-1,0],stone,'stone');
    face([sign*2,-4.7,bottom],[0,3,0],[0,0,lintel],[-sign,0,0],[.71,.64,.57],'stone');
    for (const y of [-2.6,-3.94]) {
      const bend=y===-2.6?-.14:.16;
      rod([[sign*2,y,bottom,.18],[sign*1.97,y+bend,bottom+.42,.125],
        [sign*1.98,y-bend,bottom+1,.09],[sign*1.99,y+.02,bottom+1.64,.1],
        [sign*1.985,y-.1,bottom+2,.095],[sign*1.88,y-.06,bottom+2.35,.12],
        [sign*1.53,y+.12,bottom+2.37,.13],[sign*1.25,y+.3,bottom+2.56,.18]],bark,'bark');
    }
  }
  wallLantern(rod,returnLamp,[0,-1],.73);
  lit(sheet(THREE,(s,t)=>[4*s-2,-4.7,bottom+t*lintel],{
    ns:24,nt:16,outward:[0,1,0],tile:2.8,
    colour:([x,,z]: readonly number[])=>{
      const v=.22+.78*Math.exp(-3*((x-rootLamp[0])**2+(z-rootLamp[2])**2));
      return [v,v,v];
    }
  }),[.93,.78,.6],'stone');
}
