import {niches, spiralPoint, spiralHeight} from '../../shared/oak-heartwood.js';
import {OAK_PANES} from '../../shared/window-views.js';
import {nicheDetails} from './oak-details.js';
import {sheet} from './geometry.js';

const oak = [.79,.57,.43], dark = [.37,.25,.18], bark = [2,1.68,1.22];
const honey = [1.56,1.13,.61], stone = [1.25,1.19,1.04], iron = [.33,.34,.31];
const top = spiralHeight(0), bottom = spiralHeight(72);
const shaft = 2.4, lintel = 2.38, cap = 6.7;
const start = {step:0, z:top, id:'start'}, end = {step:0, z:bottom, id:'end'};
const width = p => p === start || p === end ? .7 : .75;
const halfArc = p => Math.asin(width(p)/shaft) * 12/Math.PI;
const ports = [start,...niches,end];
const green = niches.find(p => p.id === 'green');

// Use the same radial seams for the bark, the niches and the hall's floor.
// Include the Green landing's outer corners where it rises through the hall.
const greenCorner = Math.atan(.75/3.9)*12/Math.PI;
const seams = [...new Set([0,3,8-greenCorner,8+greenCorner,9,15,21,24,
  ...ports.flatMap(p => [-1,1].map(sign => (24 + p.step + sign*halfArc(p))%24))])].sort((a,b)=>a-b);

function sectors(draw) {
  for (let i=1; i<seams.length; i++) {
    const a=seams[i-1], b=seams[i];
    if (b-a < .0001) continue;
    const mid=(a+b)/2, ns=Math.ceil((b-a)*3);
    const openings=ports.filter(p => Math.abs((mid-p.step+60)%24-12)<halfArc(p)).sort((p,q)=>p.z-q.z);
    draw(t=>a+t*(b-a),ns,openings,mid);
  }
}

export function forkCollar({THREE,lit,rod,box}) {
  sectors((angle,ns,openings) => {
    const cut=opens => openings.includes(opens);
    const span = (s,t) => {
      const a=angle(s), [x,y]=spiralPoint(a,1);
      const edge=4/Math.max(Math.abs(x),Math.abs(y));
      const delta=(a-green.step)*Math.PI/12;
      const r=cut(green) ? Math.min(.75/Math.abs(Math.sin(delta)),3.9/Math.cos(delta)) : shaft;
      return [...spiralPoint(a, r+(edge-r)*t),top];
    };
    lit(sheet(THREE,span,{ns,nt:4,uvAt:([x,y])=>[x,y]}),oak,'oak-floor');
    const low=cut(start) ? top+lintel : cut(green) ? green.z+lintel : top;
    lit(sheet(THREE,(s,t)=>[...spiralPoint(angle(s),shaft),low+(cap-low)*t],{
      ns,nt:4,outward:([x,y])=>[x,y,0],
    }),bark,'bark');
  });
  // A low segmental arch, with the curved part entirely above head height.
  const arch=[[-.79,-2.34,top,.085]];
  for (let i=0;i<=16;i++) arch.push([-.79*Math.cos(Math.PI*i/16),-2.34,top+2.26+.25*Math.sin(Math.PI*i/16),.085]);
  rod([...arch,[.79,-2.34,top,.085]],honey);
  for (const sign of [-1,1]) box(sign*.82,-2.26,top+1.11,.22,.26,2.22,dark);
}

const lamps = [4,12,20,28,36,44,52,60,68];
export const heartLights = [
  ...lamps.map(i=>[...spiralPoint(i,2.31),spiralHeight(i)+1.86]),
  ...niches.map(p=>[...spiralPoint(p.step,3.81,.57),p.z+1.8]),
  [-.9,-4.6,bottom+1.6],[.9,-4.6,bottom+1.6],
];

export function buildHeartwood(kit) {
  const {THREE,lit,rod,box,face}=kit;
  const panel=(f,ns,nt,outward,tint,name)=>lit(sheet(THREE,f,{ns,nt,outward}),tint,name);
  const up=[0,0,1], down=[0,0,-1];
  const tint=i=>i>48 ? stone : oak;
  const point=(s,r,z)=>[...spiralPoint(s,r),z];
  const wheel=(from,to,r,z,side,colour)=>panel((s,t)=>point(from+s*(to-from),r*(1-t),z),72,3,side,colour);

  // A continuous inner skin with holes at the four alcoves and at the two
  // ends of the flight. The root landing has its own stone wall below grade.
  sectors((angle,ns,openings) => {
    let cursor=bottom-.45;
    function wall(high) {
      if (high<=cursor) return;
      panel((s,t)=>point(angle(s),shaft,cursor+(high-cursor)*t),ns,Math.ceil((high-cursor)/.6),
        ([x,y])=>[-x,-y,0],bark,'bark');
    }
    for (const p of openings) {
      wall(p.z);
      cursor=p.z+lintel;
    }
    wall(cap);
  });
  wheel(0,24,shaft,cap,down,dark);
  wheel(0,24,shaft,bottom-.45,up,iron);

  // A wedge has a pickable top, a closed underside, one riser and a fascia
  // facing the open well. The rail runs across joints without a level break.
  function tread(a,b,h,colour) {
    const ns=Math.ceil((b-a)*3);
    const skin=(z,n,tint,name)=>panel((s,t)=>point(a+s*(b-a),1+t*1.402,z),ns,3,n,tint,name);
    skin(h,up,colour.map(c => c*(.9+.115*Math.cos(b*9))),colour===stone?'oak-stone-floor':'oak-floor');
    skin(h-.17,down,dark);
    panel((s,t)=>point(a+s*(b-a),1,h-.17*t),ns,1,([x,y])=>[-x,-y,0],dark);
    panel((s,t)=>point(b,1+1.4*s,h-.17*t),3,1,[...spiralPoint(b,0,1),0],colour);
    if (a>=0 && b<=72) panel((s,t)=>point(a,1+1.4*s,h-.17*t),3,1,[...spiralPoint(a,0,-1),0],dark);
    if (b===72) return;
    rod([[...point(b,1,h-.017),.017],[...point(b,2.4,h-.017),.017]],colour===stone?iron:dark);
  }
  tread(-1.5,0,top,oak);
  for (let i=1;i<=72;i++) tread(i-1,i,spiralHeight(i),tint(i));
  tread(72,73.5,bottom,stone);
  const railHeight=s=>spiralHeight(Math.max(0,Math.min(72,s)));
  for (const h of [.47,1.05]) {
    const rail=[];
    for (let i=-3;i<=147;i++) rail.push([...point(i/2,.957,railHeight(i/2)+h),h===.47?.025:.042]);
    rod(rail,h===.47?dark:honey);
  }
  for (let s=-1.5;s<=73.5;s+=1.5) {
    const post=h=>[...point(s,.978,railHeight(s)+h),.035];
    rod([post(-.13),post(1.05)],s>48?iron:oak);
  }
  for (const s of [-1.5,73.5]) {
    for (const h of [.47,1.05]) rod([[...point(s,.96,railHeight(s)+h),.039],[...point(s,shaft,railHeight(s)+h),.039]],honey);
    for (const r of [1.44,1.92,2.36]) rod([[...point(s,r,railHeight(s)),.035],[...point(s,r,railHeight(s)+1.05),.035]],oak);
  }

  for (const i of lamps) {
    const z=spiralHeight(i)+1.86;
    const pin=(r,h)=>[...point(i,2.345,z+h),r];
    rod([pin(.053,-.19),pin(.053,-.13),pin(.038,-.1),pin(.038,.1),pin(.053,.13),pin(.053,.19)],honey);
    rod([pin(.045,-.10),pin(.045,.10)],[5.4,3.3,1.32]);
    for (const h of [-.16,.16]) rod([[...point(i,shaft,z+h),.022],pin(.022,h)],dark);
  }
  for (let i=28;i<72;i+=4) {
    if (i===48) continue;
    const root=[];
    for (let j=0;j<=8;j++) root.push([...point(i+.19*Math.sin(j),2.39,spiralHeight(i)+.06+.46*j),.02+.007*j]);
    rod(root,dark,'bark');
  }

  for (const niche of niches) {
    const {id,step,z}=niche;
    const point=(offset,r,h)=>[...spiralPoint(step,r,offset),z+h];
    const inward=[...spiralPoint(step,-1),0];
    const r0=x=>Math.sqrt(shaft**2-x*x);
    for (const [h,n,tint,name] of [[0,up,oak,'oak-floor'],[lintel,down,dark]]) {
      panel((s,t)=>{
        const x=1.5*s-.75;
        return point(x,r0(x)-.006+(3.906-r0(x))*t,h);
      },12,3,n,tint,name);
    }
    for (const sign of [-1,1]) {
      const side=(s,t)=>point(sign*.75,r0(.75)+s*(3.9-r0(.75)),t*lintel);
      panel(side,3,4,[...spiralPoint(step,0,-sign),0],oak);
      if (id==='green') panel(side,3,4,[...spiralPoint(step,0,sign),0],dark);
    }
    const pane=OAK_PANES[id];
    const back=(a,b,l,h)=>panel((s,t)=>point(a+s*(b-a),3.9,l+t*(h-l)),2,3,inward,oak);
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

  // Follow the outside of the cylinder along the north side of the root
  // landing, leaving a 1.4 m throat onto the last tread.
  const edge=x=>Math.min(-1.7,-Math.sqrt(shaft**2-x*x));
  for (const [z,n,tint,name] of [[bottom,up,stone,'oak-stone-floor'],[bottom+lintel,down,iron,'stone']]) {
    panel((s,t)=>{
      const x=4*s-2;
      return [x,-4.7+(4.708+edge(x))*t,z];
    },48,5,n,tint,name);
  }
  for (const sign of [-1,1]) {
    panel((s,t)=>{
      const x=sign*(.7+1.3*s);
      return [x,edge(x),bottom+lintel*t];
    },16,4,[0,-1,0],stone,'stone');
    face([sign*2,-4.7,bottom],[0,3,0],[0,0,lintel],[-sign,0,0],stone,'stone');
    box(sign*.66,-4.65,bottom+1.12,.12,.1,2.24,dark);
    for (const y of [-2.6,-3.94]) {
      rod([[sign*2,y,bottom,.18],[sign*1.97,y-.05,bottom+1,.085],
        [sign*1.985,y+.15,bottom+2.33,.1],[sign*1.25,y+.3,bottom+2.44,.18]],bark,'bark');
    }
  }
  box(0,-4.65,bottom+2.26,1.48,.1,.12,dark);
  face([-2,-4.7,bottom],[4,0,0],[0,0,lintel],[0,1,0],stone,'stone');
}
