// One ship in local [station, port, height] metres. The hull follows the walk
// sections. No mesh coordinates are fed back to the movement model.
import {GUARD, HEADROOM, DECKS, FLIGHTS, STEPS, OPENINGS, OBSTACLES, deckHeight, halfWidth, roomAt} from '../../../shared/ship-plan.js';
import {V, basis} from '../geometry.js';
import {createInteriorLight} from '../interior/light.js';
import {boards} from './study.js';
import {mainTop} from './lookout.js';
import {shipLighting} from './lighting.js';
import {shipCell} from '../../../shared/lakeside-ship-art.js';
import {fitOut, setHardware} from './joinery.js';
import {forecastle, netWalk, setBowHardware} from './forecastle.js';

const tau = 2*Math.PI;
const oak=[.39,.16,.058], honey=[.59,.31,.118], walnut=[.145,.048,.023], ebony=[.036,.021,.018];
const brass=[.91,.49,.093], copper=[.63,.184,.045], blue=[.018,.066,.133], teal=[.034,.185,.19];
const iron=[.075,.093,.098], sail=[.84,.69,.45], paper=[.9,.8,.56], glow=[2.8,1.7,.43], glass=[.032,.49,.62];
const tint = (c,k) => c.map(v=>v*k);
const midpoint = (a,b) => (a+b)*.5;
const ordered = xs => [...new Set(xs)].sort((a,b)=>a-b);
const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
const mix = (a,b,t) => a+(b-a)*t;
const deckH = s => deckHeight('weather',s);
const netStart = DECKS.weather.polygon.find(([s,p])=>s>38 && Math.abs(p+.75)<1e-5)[0];
const weatherWidth = s => halfWidth('weather',s) + .13*clamp((netStart-s)/(netStart-38.5),0,1);

// The living deck ceiling continues over the hold lockers. The water mesh
// meets the same lower hull section on both sides, including through the swell.
export function hullHalfWidth(s,h) {
  if(s<0 || s>38.5) return 0;
  const a=halfWidth('living',s), b=halfWidth('hold',s);
  if(h>=-2.45) return mix(a,weatherWidth(s),clamp((h+2.45)/(deckH(s)+2.45),0,1));
  return mix(b,a,clamp((h+4.9)/2.45,0,1));
}

// Write a small number of indexed meshes directly, one per cell, finish and
// pick surface. The UV basis follows the wood on horizontal and vertical faces.
function batches() {
  const sets = new Map();
  let batch;
  // Furniture on one surface shares a draw per finish. Keep only moving
  // hardware independent so a shutter can turn about its own hinge.
  const movable=/^(shade|wick|weight|shutter|wheel|rope|pointer|tiller|bow)/;
  function use(room,finish='paint',surface=null,part='') {
    if(part && !movable.test(part)) part='detail';
    const key=[room,finish,surface].join('/')+part;
    if (!sets.has(key)) sets.set(key,{room,finish,surface,part,key,index:[],position:[],normal:[],color:[],uv:[],light:[]});
    batch=sets.get(key);
  }
  function face(c,a,b,d,e,uv) {
    const n=V.norm(V.cross(V.sub(b,a),V.sub(d,a)));
    const first=batch.position.length/3;
    const [x,y,z]=n.map(Math.abs), wall=z<.5;
    const shade=.48+.37*z+.23*n[0]+.115*n[1]+.08*n[2];
    const metal=c===brass || c===copper;
    for (const p of e?[a,b,d,e]:[a,b,d]) {
      const [s,q,h]=p;
      const outside=h>=-.005, low=h< -2.52;
      const edge = outside ? clamp((weatherWidth(s)-Math.abs(q))*1.35,0,1) : 1;
      const day=outside ? .54+.50*edge : low ? .07 : .26+.115*Math.abs(q);
      const pool = .95/(1+.7*((s%4.5-1.5)**2+(Math.abs(q)-2.6)**2));
      const lantern = outside ? .13 : .46+.76*pool*pool;
      const foot = low ? -4.9 : -2.45;
      const join = outside ? 1 : .65+.35*clamp((h-foot)/.45,0,1);
      batch.light.push(day*shade*join,lantern*shade*join,c===glow ? 2 : 0,0);
      batch.position.push(s,h,-q);
      batch.normal.push(n[0],n[2],-n[1]);
      if(uv) batch.uv.push(...uv[batch.uv.length/2-first]);
      else batch.uv.push((wall && x>y?q:s)/4.8,(wall?h:q)/1.5);
      batch.color.push(...(metal && z>.8?tint(c,1.2):c));
    }
    batch.index.push(first,first+1,first+2);
    if (e) batch.index.push(first,first+2,first+3);
  }
  function box(c,a,b,p,q,h,k) {
    const A=[a,p,h],B=[b,p,h],C=[b,q,h],D=[a,q,h],E=[a,p,k],F=[b,p,k],G=[b,q,k],H=[a,q,k];
    face(c,E,F,G,H); face(c,D,C,B,A);
    face(c,A,B,F,E); face(c,B,C,G,F); face(c,C,D,H,G); face(c,D,A,E,H);
  }
  function rod(c,a,b,r,steps=7,R=r,caps=true) {
    const [u,v]=basis(V.norm(V.sub(b,a)));
    const at=i=>V.add(V.scale(u,Math.cos(i*tau/steps)),v,Math.sin(i*tau/steps));
    let x=V.add(a,u,r),y=V.add(b,u,R);
    for(let i=1;i<=steps;i++) {
      const n=at(i),z=V.add(a,n,r),w=V.add(b,n,R);
      face(c,x,z,w,y);
      if(caps) { face(c,a,z,x); face(c,b,y,w); }
      x=z; y=w;
    }
  }
  function panel(name,c,points,coords=[[0,0],[1,0],[1,1],[0,1]]) {
    face(c,...points,coords.map(([u,v])=>shipCell(name,u,v)));
  }
  return {use,face,panel,box,rod,sets};
}

// No renderer, image or DOM dependencies. Identical worker and synchronous
// paths produce transferable, tightly packed buffers in a stable draw order.
export function deckBuffers() {
  const kit=batches();
  for(const level of Object.keys(DECKS)) floorAndCeiling(kit,level);
  hull(kit); stairs(kit); guards(kit); sounding(kit); fittings(kit);
  fitOut(kit);
  forecastle(kit);
  const result=[];
  for(const b of kit.sets.values()) {
    if(!b.index.length) continue;
    const Index=b.position.length/3>=65536?Uint32Array:Uint16Array;
    b.index=new Index(b.index);
    for(const name of ['position','normal','color','uv','light']) b[name]=new Float32Array(b[name]);
    result.push(b);
  }
  return result;
}

function floorAndCeiling({use,face,box},level) {
  const {polygon}=DECKS[level], xs=polygon.map(p=>p[0]);
  const lo=Math.min(...xs),hi=Math.max(...xs);
  const width=s=>level==='weather'?weatherWidth(s):halfWidth(level,s);
  const cuts = OPENINGS.filter(o=>o.surface===level && (o.kind==='stair'||o.kind==='grating'));
  if (level==='hold') cuts.push({s0:34.32,s1:35.68,p0:-.68,p1:.68});
  const steps=level==='weather'?STEPS:[];
  const stations=ordered([...xs,38.5,...cuts.flatMap(o=>[o.s0,o.s1]),...steps.map(o=>o.s),
    ...Array.from({length:Math.floor(hi-lo)},(_,i)=>lo+i+1)].filter(x=>x>=lo&&x<=hi));
  for(let i=1;i<stations.length;i++) {
    const a=stations[i-1], b=stations[i], s=midpoint(a,b), h=deckHeight(level,s);
    const gaps=cuts.filter(o=>o.s0<s && o.s1>s).sort((x,y)=>x.p0-y.p0);
    const left=width(a), right=width(b);
    let p=-left,q=-right;
    for(const g of [...gaps,null]) {
      const t=g?g.p0:left, u=g?g.p0:right;
      if (p<t || q<u) {
        use('shell','boards',level);
        face(honey,[a,p,h],[b,q,h],[b,u,h],[a,t,h]);
        use('shell','boards');
        face(oak,[a,t,h-.1],[b,u,h-.1],[b,q,h-.1],[a,p,h-.1]);
      }
      if (g) p=q=g.p1;
    }
  }
  use('shell','boards');
  for (const {s,before,after} of steps) {
    const w=width(s);
    face(walnut,[s,-w,Math.min(before,after)-.1],[s,w,Math.min(before,after)-.1],[s,w,Math.min(before,after)],[s,-w,Math.min(before,after)]);
    face(honey,[s,-w,before],[s,w,before],[s,w,after],[s,-w,after]);
    const high=Math.max(before,after);
    box(brass,s-.009,s+.009,-w,w,high-.045,high+.003);
  }
  // Cap the planking between the top and underside at every open cut.
  for(const o of cuts) if (o.kind==='stair') {
    const {s0:a,s1:b,p0:p,p1:q}=o,h=deckHeight(level,a);
    for (const v of [p,q]) face(walnut,[a,v,h],[b,v,h],[b,v,h-.1],[a,v,h-.1]);
    for (const s of [a,b]) face(walnut,[s,p,h],[s,q,h],[s,q,h-.1],[s,p,h-.1]);
  }
  for (const o of cuts) if(o.kind==='grating') {
    const {s0:a,s1:b,p0:p,p1:q}=o,h=deckHeight(level,a);
    use('shell','paint',level);
    const n=Math.ceil((b-a)/.17),m=Math.ceil((q-p)/.17);
    for(let i=0;i<=n;i++) {
      const s=mix(a,b,i/n);
      box(i===0||i===n?brass:walnut,s-.023,s+.023,p,q,h-.095,h+.003);
    }
    for(let i=0;i<=m;i++) {
      const y=mix(p,q,i/m);
      // Stagger both faces of the lattice, including the view from below.
      box(i===0||i===m?brass:oak,a,b,y-.022,y+.022,h-.09,h+.001);
    }
  }
}

const railDepth=.055;
// A swept grip with eased edges. Both ends are plumb cuts against the
// newels, even on a steep rake. The flat underside seats the spindles.
function handrail(face,colour,from,to,halfWidth) {
  const across=from[0]===to[0], bevel=.006;
  // Wind the top face upwards on both the forward and aft flights.
  if(from[0]<to[0]) [from,to]=[to,from];
  const point=([x,y,z],u,h)=>[x+(across?u:0),y+(across?0:u),z+h];
  const profile=[[-halfWidth,-railDepth],[halfWidth,-railDepth],[halfWidth,-bevel],[halfWidth-bevel,0],
    [-halfWidth+bevel,0],[-halfWidth,-bevel]];
  for(let i=0;i<profile.length;i++) {
    const a=profile[i],b=profile[(i+1)%profile.length];
    face(colour,point(from,...a),point(to,...a),point(to,...b),point(from,...b));
  }
}

function companionwayRails({face,box,rod},f,colour) {
  const {s0:a,s1:b,p0:p,p1:q,cutEnd}=f, d=Math.sign(b-a), r=GUARD/2;
  const top=deckHeight(f.top,a), end=cutEnd+d*r, centre=midpoint(p,q);
  const stairHalf=.021, deckHalf=.026, inset=stairHalf+.010;
  const grip=s=>deckHeight(f.id,s)+.89;
  const cap=top+.965, waist=top+.51;

  // The little brass cap overhangs the timber. Its underside and the
  // ferrule are on separate levels, leaving a dark reveal between them.
  function newel(x,y,w,depth,foot,h) {
    box(walnut,x-w,x+w,y-depth,y+depth,foot,h+.018);
    box(brass,x-w-.002,x+w+.002,y-depth-.002,y+depth+.002,h-.102,h-.085);
    box(brass,x-w-.003,x+w+.003,y-depth-.002,y+depth+.002,h+.018,h+.038);
  }
  for(const side of [-1,1]) {
    const edge=side<0?p:q, outside=edge+side*r, inside=edge-side*inset;
    // One broad head post receives the two rails on different parts of
    // its face. Keep the descending grip entirely inside the opening.
    const head=a+d*.035, start=head+d*.035, last=b-d*.065;
    const inner=inside-side*stairHalf, outer=outside+side*deckHalf;
    newel(head,midpoint(inner,outer),.035,Math.abs(outer-inner)/2,top,cap);
    // The inboard heel continues to the first step, clear of the deck lip.
    box(walnut,head-.031,head+.031,inside-stairHalf,inside+stairHalf,f.treads[0].h,top);
    newel(last,inside,.029,stairHalf,f.treads.at(-1).h,grip(last)+.04);
    const stop=last-d*.029;
    handrail(face,colour,[start,inside,grip(start)],[stop,inside,grip(stop)],stairHalf);

    // Cut the top of each timber to the rake and land its foot squarely
    // on a tread, away from the brass nosing.
    for(let i=2;i<f.treads.length-1;i+=2) {
      const t=f.treads[i],x=midpoint(t.s0,t.s1), w=.015;
      const corners=[[x-w,inside-w],[x+w,inside-w],[x+w,inside+w],[x-w,inside+w]];
      for(let j=0;j<4;j++) {
        const [u,v]=corners[j],[m,n]=corners[(j+1)%4];
        face(walnut,[u,v,t.h],[m,n,t.h],[m,n,grip(m)-railDepth],[u,v,grip(u)-railDepth]);
      }
      box(brass,x-.018,x+.018,inside-.018,inside+.018,t.h+.005,t.h+.038);
    }

    // The deck rail stands outside the cut. Fit the brass bars between
    // posts and carry the cap to the corner post before turning across.
    newel(end,outside,deckHalf,deckHalf,top,cap);
    const corner=end-d*deckHalf;
    handrail(face,colour,[start,outside,cap],[corner,outside,cap],deckHalf);
    const bar=(x,y)=>rod(brass,[x,outside,waist],[y,outside,waist],.014,8,.014,false);
    let prev=start;
    for(let i=1;i<4;i++) {
      const x=mix(start,corner,i/4);
      box(walnut,x-.022,x+.022,outside-.022,outside+.022,top,cap-railDepth);
      box(brass,x-.025,x+.025,outside-.025,outside+.025,top+.008,top+.05);
      bar(prev,x-d*.022);
      prev=x+d*.022;
    }
    bar(prev,corner);
    // The emblem itself joins the two halves of the end bar.
    rod(brass,[end,outside-side*deckHalf,waist],[end,centre+side*.23,waist],.014,8,.014,false);
  }
  handrail(face,colour,[end,p-r+deckHalf,cap],[end,q+r-deckHalf,cap],deckHalf);
}

// Meet the bearing surfaces without end caps. Keep the grain along the
// timber, within a single board of the planking texture.
function frameTimber(face,c,from,to) {
  for(let i=0;i<4;i++) {
    const j=(i+1)%4;
    const grain=k=>.04+Math.hypot(...V.sub(to[k],from[k]))/4.8;
    face(c,from[i],from[j],to[j],to[i],[[.04,.024],[.04,.099],[grain(j),.099],[grain(i),.024]]);
  }
}

// The rake touches the underside of each board at its uphill edge. A cut
// stringer fills the small triangle under each tread, then runs as one
// continuous timber to a level cut at the deck.
function stairFrame({use,face},f,board,inset,lowerSign) {
  const {s0:a,s1:b,p0:p,p1:q,going,rise}=f, d=Math.sign(b-a);
  const floor=deckHeight(f.bottom,b), head=f.treads[0].h-board, slope=rise/going;
  const soffit=.045, depth=.17, width=.092, centre=midpoint(p,q);
  const foot=drop=>a+d*(head-drop-floor)/slope;
  use('shell','boards');
  const inner=inset+width;
  const toe=foot(soffit);
  const [left,right]=d>0?[p+inner,q-inner]:[q-inner,p+inner];
  face(walnut,[a,left,head-soffit],[a,right,head-soffit],[toe,right,floor],[toe,left,floor]);
  face(walnut,[a,p+inner,head],[a,q-inner,head],[a,q-inner,head-soffit],[a,p+inner,head-soffit]);

  for(const side of [-1,1]) {
    const edge=side<0?p:q, outer=edge-side*inset, inside=edge-side*inner;
    const bevel=outer-side*.012;
    function cheek(c,...points) {
      if(d!==side) points.reverse();
      const grain=points.map(([s,,h])=>[.04+Math.abs(s-a)/4,.06+.28*(h-head+slope*Math.abs(s-a))]);
      face(c,points[0],points[1],points[2],points[3],grain);
    }
    // Each edge of the moulding ends at its own intersection with the deck.
    function strip(c,y,drop,z,other) {
      cheek(c,[a,y,head-drop],[foot(drop),y,floor],[foot(other),z,floor],[a,z,head-other]);
    }
    for(const t of f.treads) {
      const x=d>0?t.s0:t.s1, y=d>0?t.s1:t.s0, h=t.h-board;
      const low=Math.max(floor,h-rise);
      cheek(oak,[x,outer,h],[y,outer,h],[y,outer,low]);
      if(low===floor) cheek(oak,[x,outer,h],[y,outer,low],[foot(0),outer,floor]);
    }
    strip(oak,outer,0,outer,.104);
    strip(brass,outer,.104,outer,.117);
    strip(walnut,outer,.117,outer,depth-.016);
    strip(honey,outer,depth-.016,bevel,depth);
    strip(walnut,bevel,depth,inside,depth);
    strip(oak,inside,depth,inside,soffit);
    face(oak,[a,outer,head],[a,inside,head],[a,inside,head-depth],[a,bevel,head-depth]);
    face(oak,[a,outer,head],[a,bevel,head-depth],[a,outer,head-depth+.016]);

    const u=bevel-side*.004, v=inside+side*.004, front=.11;
    const corners=[[.02,u],[front,u],[front,v],[.02,v]];
    if(d===side) corners.reverse();
    const level=h=>corners.map(([x,y])=>[a+d*x,y,floor+h]);
    const beam=(x,y)=>[a+d*x,y,head-depth-slope*x];
    frameTimber(face,walnut,level(0),level(.105));
    frameTimber(face,brass,level(.105),level(.125));
    frameTimber(face,walnut,level(.125),corners.map(([x,y])=>beam(x,y)));

    // Cut each end of the knee to its support. The two top corners
    // reach the sloping beam at different distances from the post.
    const knee=[[u-side*.006,1.07],[v+side*.006,1.07],[v+side*.006,1.205],[u-side*.006,1.205]];
    if(d===side) knee.reverse();
    const pitch=.84;
    frameTimber(face,oak,knee.map(([y,h])=>[a+d*front,y,floor+h]),
      knee.map(([y,h])=>beam((head-depth-floor-h+pitch*front)/(slope+pitch),y)));
    const [x,h]=lowerSign;
    const crossbar=y=>[[x-.015,y,h-.08],[x+.015,y,h-.08],[x+.015,y,h+.08],[x-.015,y,h+.08]];
    const end=centre+side*.23;
    frameTimber(face,oak,crossbar(Math.max(v,end)),crossbar(Math.min(v,end)));
  }
}

function stairs(kit) {
  const {use,box,face}=kit;
  const board=.075, inset=.018;
  for(const f of FLIGHTS) {
    const {s0:a,s1:b,p0:p,p1:q,cutEnd}=f,d=Math.sign(b-a),r=GUARD/2;
    const top=deckHeight(f.top,a), bottom=deckHeight(f.bottom,b),colour=f.id.startsWith('A')?blue:sail;
    // Risers meet the underside of the previous board. Start at the
    // underside of the deck cap, and leave the tread edges exposed.
    let last=top-.1;
    for (const t of f.treads) {
      use('shell','boards',f.id);
      const x=t.s0,y=t.s1,riser=d>0?x:y,nose=d>0?y:x;
      box(honey,x,y,p,q,t.h-board,t.h);
      box(brass,nose-.014,nose+.014,p-.003,q+.003,t.h-.012,t.h+.002);
      use('shell','boards');
      face(walnut,[riser,p+inset,t.h],[riser,p+inset,last],[riser,q-inset,last],[riser,q-inset,t.h]);
      last=t.h-board;
    }
    face(walnut,[b,p+inset,last],[b,p+inset,bottom],[b,q-inset,bottom],[b,q-inset,last]);
    const lowerSign=[a+d*.065,bottom+1.59];
    stairFrame(kit,f,board,inset,lowerSign);
    use('shell');
    companionwayRails(kit,f,colour);
    // Repeat the two companionway emblems on both approaches. The eight
    // points pick out A, a forked swallow tail marks the pale rope of B.
    for(const [x,z] of [[cutEnd+d*r,top+.54],lowerSign]) {
      const y=midpoint(p,q);
      box(blue,x-.018,x+.018,y-.23,y+.23,z-.208,z+.208);
      for(const side of [-1,1]) {
        const mark=(u,v)=>[x+side*.021,y+u,z+v];
        if(f.id.startsWith('A')) {
          const ray=i=>{
            const r=i%2?.048:i%4?.12:.179;
            return mark(r*Math.cos(tau*i/16),r*Math.sin(tau*i/16));
          };
          for(let i=0;i<16;i++) face(i%2?brass:sail,mark(0,0),ray(i),ray(i+1));
        } else {
          for(const sign of [-1,1]) {
            face(sail,mark(0,0),mark(sign*.19,.13),mark(sign*.08,-.024),mark(0,-.06));
            face(brass,mark(0,-.06),mark(sign*.08,-.024),mark(sign*.09,-.15));
          }
        }
      }
    }
  }
}

function hull({use,face,box,rod}) {
  const windows=OPENINGS.filter(o=>o.kind==='window');
  const stations=ordered([0,2,33.5,36.6,38.5,...STEPS.map(o=>o.s),
    ...windows.flatMap(o=>[o.s0,o.s1]),...Object.values(DECKS).flatMap(d=>d.polygon.map(p=>p[0])),
    ...Array.from({length:38},(_,i)=>i+1)].filter(s=>s>=0&&s<=38.5));
  use('shell','boards');
  for(let i=1;i<stations.length;i++) {
    const a=stations[i-1], b=stations[i], s=midpoint(a,b), h=deckH(s);
    for(const sign of [-1,1]) {
      const point=(x,z)=>[x,sign*hullHalfWidth(x,z),z];
      // The topsides and copper belt stop at the lower edge of the row
      // of ports. Keep real cutouts through every exterior finish.
      const band=(z,t,c)=> {
        const outside=(x,k)=>[x,sign*(hullHalfWidth(x,k)+.031),k];
        face(c,outside(a,z),outside(b,z),outside(b,t),outside(a,t));
      };
      band(-4.193,-3.76,copper);
      band(-3.76,-3.64,brass);
      band(-3.64,-2.1,blue);
      band(-2.1,-1.89,honey);
      band(-1.89,-1.81,blue);
      const strip=(z,t,c)=>face(c,point(a,z),point(b,z),point(b,t),point(a,t));
      const w=windows.find(o=>o.s0<s && o.s1>s && sign*(o.p0+o.p1)>0);
      strip(-5.15,-4.9,copper);
      strip(-4.9,-2.45,oak);
      // Keep the full cylinder outside even at the steep bow taper.
      const gradient=(hullHalfWidth(b,-4.14)-hullHalfWidth(a,-4.14))/(b-a);
      const offset=.092*Math.hypot(1,gradient)+.002;
      const copperLine=x=>[x,sign*(hullHalfWidth(x,-4.14)+offset),-4.14];
      rod(copper,copperLine(a),copperLine(b),.092,6);
      strip(-2.45,-2.30,walnut);
      strip(-2.30,-1.81,oak);
      if (w) {
        strip(-1.81,w.h,honey);
        strip(w.h+w.height,h,oak);
        for (const z of [w.h,w.h+w.height]) rod(brass,point(a,z),point(b,z),.045);
        if(a===w.s0) rod(brass,point(a,w.h),point(a,w.h+w.height),.045);
        if(b===w.s1) rod(brass,point(b,w.h),point(b,w.h+w.height),.045);
      } else {
        strip(-1.81,-.34,s<6?blue:teal);
        strip(-.34,h,oak);
      }
      for (const z of [-4.73,-3.32,-1.87,-.28]) rod(z===-1.87?brass:walnut,point(a,z),point(b,z),.025,5);
    }
    // The hold ceiling extends past the forward partition of the living deck.
    if(s>33.5) {
      const p=hullHalfWidth(a,-2.55),q=hullHalfWidth(b,-2.55);
      face(oak,[a,-p,-2.55],[a,p,-2.55],[b,q,-2.55],[b,-q,-2.55]);
    }
  }

  // Five stern lights open directly onto the mapped room. Close off only the
  // inaccessible forepeak, lazarette and the unwalkable volume below the keel.
  const stern=windows.find(o=>o.id==='stern');
  function end(s,h,k,c) {
    const a=hullHalfWidth(s,h),b=hullHalfWidth(s,k);
    face(c,[s,-a,h],[s,a,h],[s,b,k],[s,-b,k]);
  }
  for(const x of [0,38.5]) {
    const front=x===0?-.092:x+.092,w=hullHalfWidth(x,-4.14);
    rod(copper,[front,-w,-4.14],[front,w,-4.14],.092,6);
  }
  end(0,-5.15,-2.45,walnut); end(2,-4.9,-2.45,blue);
  end(33.5,-2.45,deckH(33.5),blue); end(36.6,-4.9,-2.45,teal);
  end(38.5,-5.15,deckH(38.5),walnut);
  end(0,-2.45,stern.h,walnut); end(0,stern.h+stern.height,deckH(0),walnut);
  const y=stern.p0, z=stern.p1, sill=stern.h, head=sill+stern.height;
  for (const sign of [-1,1]){
    const p=sign===1?z:y;
    face(blue,[0,p,sill],[0,sign*hullHalfWidth(0,sill),sill],[0,sign*hullHalfWidth(0,head),head],[0,p,head]);
  }
  use('shell');
  for(let i=0;i<=5;i++){
    const p=mix(y,z,i/5);
    box(walnut,-.01,.095,p-.062,p+.062,sill,head);
    box(brass,.095,.11,p-.026,p+.026,sill,head);
  }
  for(const h of [sill,head]) box(brass,-.02,.12,y-.08,z+.08,h-.04,h+.04);
  for(const s of [2,33.5,36.6]){
    const h=s===33.5?-2.45:-4.9, u=s===2?.02:-.02;
    box(walnut,s+u-.012,s+u+.012,-.72,.72,h,h+2.19);
    for (let i=0;i<8;i++){
      const p=-.68+i*.17;
      box(oak,s+2*u-.008,s+2*u+.008,p,p+.162,h+.08,h+2.08);
    }
    for (const z of [.31,1.73]) box(iron,s+3*u-.01,s+3*u+.01,-.7,.7,h+z,h+z+.085);
    rod(brass,[s+4*u,-.35,h+1.06],[s+6*u,-.35,h+1.06],.074);
  }

  // Repeated frames stop short of the deck cuts. Leave 2.20 m clear below
  // floor beams, even where the deck overhead steps up towards bow or stern.
  for (const level of ['living','hold']) {
    const h=DECKS[level].h;
    for(let s=level==='living'?1:3;s<(level==='living'?33.5:36.6);s+=1.5){
      const top=level==='living'?deckH(s):DECKS.living.h;
      const w=hullHalfWidth(s,top-.13);
      const cut=OPENINGS.some(o=>(o.kind==='grating'||o.kind==='stair') && s>=o.s0-.35 && s<=o.s1+.35);
      // The lintels run just below the ceiling beams at crossings.
      if(!cut) box(walnut,s-.065,s+.065,-w,w,h+HEADROOM+.01,top-.095);
      for (const side of [-1,1]) {
        if (level==='living' && windows.some(o=>side*(o.p1+o.p0)>0 && s>=o.s0-.11 && s<=o.s1+.11)) continue;
        rod(walnut,[s,side*hullHalfWidth(s,h),h],[s,side*w,top-.1],.064,6);
      }
    }
  }
}

function guards(kit) {
  const {use,rod}=kit;
  const height=DECKS.lookout.h;
  mainTop(kit);
  use('shell');
  netWalk(kit,netStart,weatherWidth(38.5),deckH(40));
  const rung=(z,p)=>[mix(17.82,17.05,z/height),p,z];
  for (const p of [-.32,.32]) rod(walnut,rung(0,p),rung(height,p),.036);
  for (let z=.22;z<height;z+=.32) rod(honey,rung(z,-.34),rung(z,.34),.027);
}

// The circle is a real opening cut into the planking. Four square-to-circle
// fans leave a wide, dry path around the flush sealed lens.
function sounding({use,face,rod}) {
  const h=DECKS.hold.h;
  const at=(i,r,z=h)=>[35+r*Math.cos(tau*i/48),r*Math.sin(tau*i/48),z];
  const outer=i=>at(i,.68/Math.max(Math.abs(Math.sin(tau*i/48)),Math.abs(Math.cos(tau*i/48))));
  use('shell','boards','hold');
  for(let i=0;i<48;i++) face(honey,at(i,.67),outer(i),outer(i+1),at(i+1,.67));
  use('shell');
  for(let i=0;i<48;i++){
    face(brass,at(i,.57),at(i,.67),at(i+1,.67),at(i+1,.57));
    face(iron,at(i,.57),at(i+1,.57),at(i+1,.52,h-.21),at(i,.52,h-.21));
    face(i%3===0?tint(glass,.86):glass,[35,0,h-.22],at(i,.52,h-.21),at(i+1,.52,h-.21));
    if(i%3===0) rod(iron,at(i,.62),at(i,.62,h+.012),.018,5);
  }
}

// Project the outer corners of each aperture. Keep the whole screen when
// straddling the eye plane: a false positive costs a batch, a false negative
// would make the next room disappear at the moment the visitor enters it.
const full=[-1,-1,1,1];
function aperture(o,m) {
  if(o.kind==='passage') return full;
  const pad=o.kind==='window'?.35:.1;
  let l=Infinity,b=l,r=-l,t=r,behind=0;
  for(const s of [o.s0-pad,o.s1+pad]) for(const p of [o.p0-pad,o.p1+pad]) for(const h of [o.h-pad,o.h+o.height+pad]){
    const w=m[3]*s+m[7]*h-m[11]*p+m[15];
    if(w<=0){ behind++; continue; }
    const x=(m[0]*s+m[4]*h-m[8]*p+m[12])/w, y=(m[1]*s+m[5]*h-m[9]*p+m[13])/w;
    l=Math.min(l,x); r=Math.max(r,x); b=Math.min(b,y); t=Math.max(t,y);
  }
  return behind===8?null:behind?full:[l,b,r,t];
}

const edges=new Map();
// A sealed lens cannot expose another compartment.
for(const o of OPENINGS.filter(o=>o.kind!=='well')) for (const [from,to] of [[o.from,o.to],[o.to,o.from]]) {
  if(!edges.has(from)) edges.set(from,[]);
  edges.get(from).push({to,o});
}
// The open weather deck has an unobstructed view of the outside.
edges.get('02').push({to:'sky'});
edges.get('sky').push({to:'02'});

function visibleCells(pose,matrix) {
  const spans=new Map(), pending=[];
  function add(id,rect) {
    const old=spans.get(id);
    if(old) {
      const union=[Math.min(old[0],rect[0]),Math.min(old[1],rect[1]),Math.max(old[2],rect[2]),Math.max(old[3],rect[3])];
      if(union.every((x,i)=>x===old[i])) return;
      rect=union;
    }
    spans.set(id,rect);
    pending.push(id);
  }
  const flight=OPENINGS.find(o=>o.kind==='stair' && o.id===pose.surface);
  if(flight) {add(flight.from,full);add(flight.to,full);}
  else add(roomAt(pose.surface,pose.position),full);
  while(pending.length){
    const id=pending.pop(), [l,b,r,t]=spans.get(id);
    for(const {to,o} of edges.get(id)??[]) {
      const box=o?aperture(o,matrix):full;
      if(!box) continue;
      const rect=[Math.max(l,box[0]),Math.max(b,box[1]),Math.min(r,box[2]),Math.min(t,box[3])];
      if(rect[0]<rect[2] && rect[1]<rect[3]) add(to,rect);
    }
  }
  return [...spans.keys()];
}

export function createDecks(THREE,{art,buffers}={}) {
  const scene=new THREE.Group(), light=createInteriorLight(THREE,{rooms:1}), map=art?.surfaces??boards(THREE);
  const materials={paint:light.material({side:THREE.DoubleSide,sheen:.12,gloss:45}),
    boards:light.material({map,side:THREE.DoubleSide}),
    fittings:light.material({map:art?.fittings??null,side:THREE.DoubleSide,sheen:.09}),
    papers:light.material({map:art?.papers??null,side:THREE.DoubleSide}),
    metal:light.material({side:THREE.DoubleSide,sheen:.68,gloss:35,metallic:.72})};
  const receivers=shipLighting();
  for(const m of Object.values(materials)) receivers.shade(m);
  for(const b of buffers??deckBuffers()) {
    const g=new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(b.index,1));
    for(const [name,n] of [['position',3],['normal',3],['color',3],['uv',2],['light',4]])
      g.setAttribute(name,new THREE.BufferAttribute(b[name],n));
    g.setAttribute('spill',new THREE.BufferAttribute(new Float32Array(b.position.length/3*2),2));
    const m=new THREE.Mesh(g,materials[b.finish]);
    m.name='ship/'+b.key;
    m.userData.shipRoom=b.room;
    m.userData.shipPart=b.part;
    if(b.surface) m.userData.shipSurface=b.surface;
    scene.add(m);
  }
  const moving=scene.children.filter(m=>m.userData.shipPart && m.userData.shipPart!=='detail');
  setHardware(moving,{});
  setBowHardware(moving);
  const vp=new THREE.Matrix4();
  let flat=false,visible=[...edges.keys()];
  return {
    scene,get visible(){return visible;},get lit(){return !flat;},
    update(frame) {
      const {pose,camera,calendar,weather,allVisible=false,actions={},variant='final'}=frame;
      const day=(calendar?.light??1)*(1-.35*(weather?.cloud??0));
      receivers.set(day,frame);
      setHardware(moving,actions);
      setBowHardware(moving,frame);
      light.set({day:[day,day*.94,day*.86],fill:[.075+.088*day,.092+.11*day,.19+.14*day],lamps:[1-.55*day],fire:1});
      visible=allVisible||!pose||!camera?[...edges.keys()]:
        visibleCells(pose,vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).elements);
      for(const mesh of scene.children) {
        const {shipRoom,shipPart}=mesh.userData;
        mesh.visible=(shipRoom==='shell'||visible.includes(shipRoom)) &&
          (!(variant==='bare'||variant==='lit')||!shipPart);
      }
    },
    fallBack(){
      if(flat) return;
      flat=true;
      const flats=new Map();
      for(const mesh of scene.children) {
        const texture=mesh.material.map;
        if(!flats.has(texture)) flats.set(texture,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,map:texture}));
        mesh.material=flats.get(texture);
      }
      light.dispose();
    },
    dispose(){
      if(flat) for(const material of new Set(scene.children.map(m=>m.material))) material.dispose();
      for(const mesh of scene.children) mesh.geometry.dispose();
      scene.clear(); light.dispose(); if(!art?.surfaces) map.dispose();
    }
  };
}

const framed = OPENINGS.filter(o=>o.kind==='door' || o.kind==='serving');
const jambWidth = .078, sillDepth = .05;

// The walk plan measures the finished opening. Stop the boards inside the
// jamb so the end grain never shares the exposed plane of the lining.
function partition(box,wall) {
  let {s0:a,s1:b,p0:p,p1:q,h,height}=wall;
  for(const o of framed) {
    if(o.surface!==wall.surface) continue;
    if(wall.s0===o.s0 && wall.s1===o.s1) {
      if(p===o.p1) p+=jambWidth/2;
      if(q===o.p0) q-=jambWidth/2;
    } else if(wall.p0===o.p0 && wall.p1===o.p1) {
      if(a===o.s1) a+=jambWidth/2;
      if(b===o.s0) b-=jambWidth/2;
    }
  }
  // At a T joint the corridor runs along the very edge of the cross
  // passage. Recess its planking behind the edge of the door casing.
  if(wall.s1-wall.s0>wall.p1-wall.p0) {
    if(p>0) p+=.006;
    else q-=.006;
  }
  box(walnut,a,b,p,q,h,h+.15);
  box(oak,a,b,p,q,h+.15,h+.78);
  box(honey,a,b,p,q,h+.78,wall.kind==='sill'?h+height-sillDepth:h+.83);
  if(wall.kind!=='sill') box(wall.surface==='hold'?blue:teal,a,b,p,q,h+.83,h+height-.099);
}

function frameOpening({use,box},o) {
  const {s0:a,s1:b,p0:p,p1:q,h,height}=o, head=h+height;
  const cross=b-a<q-p;
  const [lo,hi]=cross?[p,q]:[a,b];
  function trim(colour,u,v,z,k,depth) {
    if(cross) box(colour,a-depth,b+depth,u,v,z,k);
    else box(colour,u,v,p-depth,q+depth,z,k);
  }
  use('shell','boards');
  trim(walnut,lo-jambWidth/2,hi+jambWidth/2,head+.03,DECKS[o.surface].h+2.35,0);
  use('shell');
  if(o.kind==='serving') trim(honey,lo,hi,h-sillDepth,h,.09);
  for(const [u,v] of [[lo-jambWidth,lo],[hi,hi+jambWidth]]) {
    // Inlay the two brass bands between lengths of wood. Overlaying a
    // second box here would leave two faces on the inside of each jamb.
    let base=h;
    if(cross) for(const z of [h+.105,head-.16]) {
      trim(honey,u,v,base,z,.034);
      trim(brass,u,v,z,z+.043,.036);
      base=z+.043;
    }
    trim(honey,u,v,base,head,.034);
  }
  trim(honey,lo-jambWidth-.001,hi+jambWidth+.001,head,head+.061,.035);
}

function fittings({use,box,rod,face}) {
  for (const o of OBSTACLES) {
    const {kind,h,height}=o,k=h+height;
    if(kind==='mast') {
      if(o.surface==='weather') continue;
      use('shell');
      const s=o.centerS;
      rod(oak,[s,0,h],[s,0,k-.09],o.radius,18);
      if (o.id.endsWith('main')) {
        const scar=(v,z)=>[s-o.radius-.014,v,h+z];
        rod(walnut,scar(0,.44),scar(-.16,1.28),.02);
        rod(walnut,scar(-.16,1.28),scar(.03,1.96),.02);
      }
      for (const z of [h,h+.24,k-.37]) {
        rod(iron,[s,0,z],[s,0,z+.11],o.radius+.062,18);
        rod(brass,[s,0,z+.11],[s,0,z+.135],o.radius+.065,18);
      }
      continue;
    }
    if(kind==='wall' || kind==='sill'){
      use('shell','boards');
      partition(box,o);
      continue;
    }
    if(['windlass','anchor','wheel','steering','writing-desk','window-seat','bunk'].includes(o.id)) continue;
    use(o.room);
    furniture({box,rod,face},o);
  }
  for(const o of framed) frameOpening({use,box},o);
}

// First pass at the silhouettes inside the conservative movement envelopes.
// All joinery and props of a cell share a single draw and the same lifetime.
function furniture({box,face,rod},o) {
  const {kind,s0:a,s1:b,p0:p,p1:q,h,height}=o,k=h+height,x=midpoint(a,b),y=midpoint(p,q);
  function lamp(s,v,z) {
    rod(iron,[s,v,z],[s,v,z+.03],.118);
    rod(glow,[s,v,z+.03],[s,v,z+.21],.082,8,.098);
    rod(brass,[s,v,z+.21],[s,v,z+.29],.118,8,.039);
  }
  if (kind==='boat') {
    // The boat sits in two chocks. Planking bands share edges, including
    // the pale boot stripe just below the rubbing strake.
    for(const s of [a+.86,b-.86]) {
      box(walnut,s-.105,s+.105,p+.24,q-.24,h,h+.28);
      for(const side of [-1,1]) rod(brass,[s,y+side*.42,h+.24],[s,y+side*.54,h+.48],.028);
    }
    const rim=(i,v)=>{
      const t=tau*i/32,r=.71+.29*v;
      return [x+(b-x-.04)*Math.cos(t)*r,y+(q-y-.04)*Math.sin(t)*r,
        mix(h+.23,k-.13,v)+.079*Math.cos(2*t)];
    };
    for(let i=0;i<32;i++) {
      face(walnut,[x,y,h+.23],rim(i,0),rim(i+1,0));
      for(const [lo,hi,c] of [[0,.32,teal],[.32,.61,blue],[.61,.69,sail],[.69,1,blue]])
        face(c,rim(i,lo),rim(i+1,lo),rim(i+1,hi),rim(i,hi));
      rod(honey,rim(i,1),rim(i+1,1),.042,8,.042,false);
      if(i%2===0) rod(oak,rim(i,.03),rim(i,.99),.024,6);
    }
    const seat=k-.22;
    for(const s of [x-1,x,x+1]) {
      const half=s===x?.732:.554;
      box(honey,s-.13,s+.13,y-half,y+half,seat-.07,seat);
      for(const side of [-1,1]) rod(brass,[s,y+side*(half-.095),seat],[s,y+side*(half-.095),seat+.006],.014);
    }
    // A folded white triangle drapes over the thwart. Nearby, a stitched
    // leather palm with a brass thimble and a spool of waxed thread.
    const canvas=[1.37,1.27,1.05], leather=[.31,.092,.024];
    const fold=[x+.13,y-.43,seat+.011],end=[x+.13,y-.11,seat+.019];
    face(canvas,[x-.121,y-.48,seat+.005],fold,end,[x-.12,y-.18,seat+.006]);
    face(paper,fold,[x+.19,y-.18,seat-.205],end);
    const loop=i=>[x+.071*Math.cos(tau*i/16),y+.203+.124*Math.sin(tau*i/16),seat+.017];
    for(let i=0;i<16;i++) rod(leather,loop(i),loop(i+1),.018,7,.018,false);
    box(leather,x-.065,x+.067,y+.111,y+.213,seat+.012,seat+.042);
    rod(brass,[x,y+.16,seat+.042],[x,y+.16,seat+.059],.037,12,.031);
    const spool=z=>[x+.026,y+.421,seat+z];
    rod(oak,spool(0),spool(.014),.056,10);
    rod(sail,spool(.014),spool(.121),.041,10);
    rod(oak,spool(.121),spool(.138),.056,10);
    rod(sail,spool(.044),loop(4),.005);
  } else if(kind==='reel') {
    const z=k-.33;
    for(const v of [p+.069,q-.069]) {
      box(blue,a+.076,b-.076,v-.06,v+.06,h,z);
      rod(brass,[x,v-.068,z],[x,v+.068,z],.31,12);
    }
    rod(walnut,[x,p+.1,z],[x,q-.1,z],.196,12);
    for(let v=p+.19;v<q-.14;v+=.08) rod(sail,[x,v-.034,z],[x,v+.034,z],.207,12);
  } else if(kind==='desk' || kind==='table') {
    for(const s of [a+.09,b-.09]) for(const v of [p+.09,q-.09])
      rod(walnut,[s,v,h],[s,v,k-.11],.052,7,.083);
    box(oak,a,b,p,q,k-.17,k-.07);
    box(honey,a+.009,b-.009,p+.009,q-.009,k-.07,k);
    if(o.id==='mess-table') {
      for(const s of [x-.68,x,x+.68]) for(const v of [y-.22,y+.22]){
        rod(paper,[s,v,k],[s,v,k+.048],.101,12,.152);
        rod(blue,[s+.21,v,k],[s+.21,v,k+.127],.06);
      }
    } else if (o.id==='workbench') {
      for(let i=0;i<8;i++) rod(ebony,[a+.14+i*.21,q-.122,k],[a+.14+i*.21,q-.122,k+.005],.019);
      rod(iron,[a+.32,y,k+.042],[x,y+.28,k+.042],.041);
      lamp(b-.2,p+.22,k);
    } else {
      box(paper,a+.22,b-.24,p+.18,q-.21,k,k+.014);
      for(let i=0;i<11;i++){
        const v=p+.215+i*(q-p-.43)/11;
        box(iron,a+.28,b-.39,v,v+.005,k+.014,k+.015);
      }
      rod(o.id==='chart-table'?brass:glass,[x,y,k+.014],[x,y,k+.093],.105,8,.068);
      lamp(b-.16,q-.16,k);
    }
  } else if(kind==='bench' || kind==='berth') {
    const berth=kind==='berth';
    box(walnut,a+.04,b-.04,p+.04,q-.04,h,berth?h+.34:k-.16);
    const layers=o.id==='hammock'?[h+.5,k]:[k];
    for(const z of layers){
      box(honey,a,b,p,q,z-.21,z-.14);
      if(berth) {
        const points=[a+.08,a+.36,b-.36,b-.08];
        for(const s of points) box(brass,s-.012,s+.012,q,q+.008,z-.21,z-.14);
        box(blue,a+.47,b-.18,q+.003,q+.011,z-.174,z-.157);
      }
      box(berth?sail:blue,a+.02,b-.02,p+.02,q-.02,z-.14,z);
      if(berth) {
        box(paper,a+.11,a+.5,p+.04,q-.04,z,z+.09);
        box(teal,x,b-.05,p+.01,q-.01,z,z+.032);
        for(let i=0;i<3;i++)box(sail,x+.06+i*.05,x+.079+i*.05,p+.01,q-.01,z+.032,z+.034);
      } else for(let v=p+.16;v<q-.05;v+=.21)rod(brass,[a+.12,v,z],[a+.12,v,z+.008],.014);
    }
    if(berth) for(const s of [a+.06,b-.06]) for(const v of [p+.06,q-.06])
      rod(walnut,[s,v,h],[s,v,k+.11],.05);
  } else if(kind==='stove'){
    box(iron,a,b,p,q,h,k-.27);
    box(ebony,b,b+.002,p+.1,q-.1,h+.18,h+.63);
    for(let v=p+.18;v<q-.13;v+=.097) box(glow,b+.002,b+.005,v,v+.022,h+.29,h+.47);
    rod(copper,[x,y,k-.27],[x,y,k-.03],.232,14,.185);
    rod(brass,[x,y,k-.03],[x,y,k],.193,14,.125);
    rod(iron,[a+.111,q-.113,k-.27],[a+.111,q-.113,h+2.35],.108,10);
  } else if(kind==='cask'){
    for(const s of [a+.627,b-.627]){
      rod(oak,[s,y,h],[s,y,h+.58],.47,14,.578);
      rod(oak,[s,y,h+.58],[s,y,k],.578,14,.47);
      for(const z of [h+.15,k-.17]) rod(iron,[s,y,z],[s,y,z+.071],.524,14);
      rod(iron,[s,y,h+.55],[s,y,h+.63],.583,14);
    }
  } else if(kind==='drawers'){
    box(teal,a,b,p,q-.35,h,k);
    for(let i=0;i<5;i++){
      const v=i===3?q:q-.335,w=h+.04+i*.212;
      box(oak,a+.04,b-.04,q-.36,v,w,w+.19);
      for(const s of [a+.27,b-.27]) rod(brass,[s,v,w+.094],[s,v+.027,w+.094],.035);
    }
    rod(brass,[x,y-.25,k],[x,y-.25,k+.18],.159,12,.03);
    rod(glass,[x,y-.25,k+.18],[x,y-.25,k+.21],.17,12);
  } else {
    box(oak,a,b,p,q,h,k);
    for(const s of [a+.14,b-.14]) box(iron,s-.032,s+.032,p-.01,q+.01,h,k+.015);
    for(const v of [p+.077,q-.077]) box(walnut,a-.012,b+.012,v-.05,v+.05,h,k+.019);
    if(kind==='crate') {
      for (let i=0;i<6;i++){
        const v=mix(a+.2,b-.2,i/6),w=mix(a+.2,b-.2,(i+1)/6);
        box(i%2?walnut:oak,v,w-.008,p-.021,p,h+.1,k-.1);
      }
      for (const z of [h+.084,k-.084]) box(honey,a,b,p-.06,p,z-.08,z+.08);
      for (const s of [a+.088,b-.088]) box(honey,s-.088,s+.088,p-.061,p,h+.16,k-.16);
      rod(honey,[a+.153,p-.066,h+.16],[b-.153,p-.066,k-.16],.074,4);
      box(iron,x-.087,x+.087,p-.125,p-.018,k-.27,k+.03);
      rod(brass,[x,p-.145,k-.19],[x,p-.123,k-.19],.042);
      lamp(x,y,k+.01);
    }
  }
}
