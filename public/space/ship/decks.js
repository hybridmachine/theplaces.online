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
import {watchFittings,updateWatchFittings} from './watch-fittings.js';
import {workshopRoom,updateWorkshop} from './workshop.js';
import {cargoRoom,updateCargo,cargoMasks} from './cargo.js';
import {soundingRoom,updateSounding} from './sounding.js';
import {chartRoom,updateChart} from './chart.js';
import {messRoom,updateMess} from './mess.js';
import {galleyRoom,updateGalley} from './galley.js';
import {berthRoom,updateBerths} from './berths.js';
import {specimenRoom,updateSpecimens} from './specimens.js';

const tau = 2*Math.PI;
const oak=[.39,.16,.058], honey=[.59,.31,.118], walnut=[.145,.048,.023];
const brass=[.91,.49,.093], copper=[.63,.184,.045], blue=[.018,.066,.133], teal=[.034,.185,.19];
const iron=[.075,.093,.098], sail=[.84,.69,.45], paper=[.9,.8,.56];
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
  const movable=/^(shade|wick|weight|shutter|wheel|rope|pointer|tiller|bow|chart-|specimen-|mess-|galley|berth-|workshop-|cargo-|sounding-|watch-)/;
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
      batch.light.push(day*shade*join,lantern*shade*join,0,0);
      batch.position.push(s,h,-q);
      batch.normal.push(n[0],n[2],-n[1]);
      if(uv) batch.uv.push(...uv[batch.uv.length/2-first]);
      else batch.uv.push((wall && x>y?q:s)/4.8,(wall?h:q)/1.5);
      const rgb=Array.isArray(c[0])?c[batch.color.length/3-first]:c;
      batch.color.push(...(metal && z>.8?tint(rgb,1.2):rgb));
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
  // One ring per bend. Separate straight rods leave overlapping facets
  // on the inside of a curve, especially on handles and fine brass work.
  function curve(c,r,n,point,sides=5) {
    const path=Array.from({length:n+1},(_,i)=>point(i/n));
    const loop=V.len(V.sub(path[n],path[0]))<1e-7;
    let first,previous,u;
    for(let i=0;i<=n;i++) {
      const a=path[i-1]??(loop?path[n-1]:path[0]), b=path[i+1]??(loop?path[1]:path[n]);
      const tangent=V.norm(V.sub(b,a));
      // Carry the cross-section along the tangent as in geometry.tube.
      const carried=u && V.add(u,tangent,-V.dot(tangent,u));
      u=carried && V.len(carried)>1e-6 ? V.norm(carried) : basis(tangent)[0];
      const v=V.cross(tangent,u);
      const ring=i===n && loop ? first : Array.from({length:sides},(_,j)=>{
        const t=tau*j/sides;
        return V.add(V.add(path[i],u,r*Math.cos(t)),v,r*Math.sin(t));
      });
      if(!i) first=ring;
      else for(let j=0;j<sides;j++) {
        const k=(j+1)%sides;
        face(c,previous[j],previous[k],ring[k],ring[j]);
      }
      previous=ring;
    }
  }
  return {use,face,panel,box,rod,curve,sets};
}

// No renderer, image or DOM dependencies. Identical worker and synchronous
// paths produce transferable, tightly packed buffers in a stable draw order.
function finish(steps) {
  for(;;) {
    const step=steps.next();
    if(step.done) return step.value;
  }
}

export function deckBuffers() {
  return finish(buildBuffers());
}

// On browsers without a module worker or a usable cache, pause between
// recipes and while packing the larger rooms.
function* buildBuffers() {
  const kit=batches();
  for(const level of Object.keys(DECKS)) {
    floorAndCeiling(kit,level);
    yield;
  }
  for(const build of [hull,stairs,guards,fittings,portPins,fitOut,forecastle,chartRoom,
    specimenRoom,messRoom,galleyRoom,berthRoom,watchFittings,workshopRoom,cargoRoom,soundingRoom]) {
    build(kit);
    yield;
  }
  const result=[];
  for(const b of kit.sets.values()) {
    if(!b.index.length) continue;
    const Index=b.position.length/3>=65536?Uint32Array:Uint16Array;
    b.index=new Index(b.index);
    for(const name of ['position','normal','color','uv','light']) b[name]=new Float32Array(b[name]);
    result.push(b);
    if(result.length%8===0) yield;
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

// Project the outer corners of each aperture. Keep the whole screen when
// straddling the eye plane: a false positive costs a batch, a false negative
// would make the next room disappear at the moment the visitor enters it.
const full=[-1,-1,1,1];
function aperture(o,m) {
  if(o.kind==='passage') return full;
  const pad=o.kind==='window'?.35:.1;
  let l=Infinity,b=l,r=-l,t=r,behind=0,outside=15;
  for(const s of [o.s0-pad,o.s1+pad]) for(const p of [o.p0-pad,o.p1+pad]) for(const h of [o.h-pad,o.h+o.height+pad]){
    const w=m[3]*s+m[7]*h-m[11]*p+m[15];
    const x=m[0]*s+m[4]*h-m[8]*p+m[12], y=m[1]*s+m[5]*h-m[9]*p+m[13];
    // Even when a doorway straddles the eye it can lie wholly outside
    // one side plane. Test in clip space before dividing by w.
    outside&=(x < -w ? 1:0)|(x > w ? 2:0)|(y < -w ? 4:0)|(y > w ? 8:0);
    if(w<=0){ behind++; continue; }
    l=Math.min(l,x/w); r=Math.max(r,x/w); b=Math.min(b,y/w); t=Math.max(t,y/w);
  }
  return outside || behind===8?null:behind?full:[l,b,r,t];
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

function visibleCells(pose,matrix,eye) {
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
      // A straight ray cannot enter an aperture from the same side it
      // started on. Leave a margin for recessed glass and deck thickness.
      if(o?.kind==='window' && id==='sky') {
        if(o.id==='stern' ? eye.x>.35 : (-eye.z-o.p0)*Math.sign(o.p0)<-.35) continue;
      }
      if((o?.kind==='stair'||o?.kind==='grating') &&
         (id===o.from ? eye.y<o.h-.2 : eye.y>o.h+.2)) continue;
      const box=o?aperture(o,matrix):full;
      if(!box) continue;
      const rect=[Math.max(l,box[0]),Math.max(b,box[1]),Math.min(r,box[2]),Math.min(t,box[3])];
      if(rect[0]<rect[2] && rect[1]<rect[3]) add(to,rect);
    }
  }
  return spans;
}

// Test the fitted object's bounds against the projected opening as well
// as the camera. A handle beyond the jamb may be inside the full frustum.
function throughOpening(mesh,span,vp,clip) {
  if(!span) return false;
  const [l,b,r,t]=span;
  mesh.updateMatrix();
  const m=clip.multiplyMatrices(vp,mesh.matrix).elements;
  if(!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  const {min,max}=mesh.geometry.boundingBox;
  let outside=15;
  for(let i=0;i<8;i++) {
    const x=i&1?min.x:max.x,y=i&2?min.y:max.y,z=i&4?min.z:max.z;
    const w=m[3]*x+m[7]*y+m[11]*z+m[15];
    const u=m[0]*x+m[4]*y+m[8]*z+m[12],v=m[1]*x+m[5]*y+m[9]*z+m[13];
    outside&=(u<l*w?1:0)|(u>r*w?2:0)|(v<b*w?4:0)|(v>t*w?8:0);
    if(!outside) return true;
  }
  return false;
}

export function createDecks(THREE,options) {
  return finish(buildDecks(THREE,options));
}

export function* buildDecks(THREE,{art,buffers}={}) {
  const batches=buffers??(yield* buildBuffers());
  const scene=new THREE.Group(), light=createInteriorLight(THREE,{rooms:1}), map=art?.surfaces??boards(THREE);
  const masks=cargoMasks(THREE,batches.find(b=>b.mask)?.mask);
  function dispose() {
    for(const mesh of scene.children) mesh.geometry.dispose();
    scene.clear(); light.dispose(); masks.dispose(); if(!art?.surfaces) map.dispose();
  }
  let decks;
  try {
    yield;
    decks=yield* installDecks(THREE,{scene,light,map,masks,art,batches,reuse:!!buffers,dispose});
    return decks;
  } finally {
    if(!decks) dispose();
  }
}

function* installDecks(THREE,{scene,light,map,masks,art,batches,reuse,dispose}) {
  const materials={stencil:light.material({map:masks,side:THREE.DoubleSide}),
    bottle:light.material({side:THREE.FrontSide,transparent:true,opacity:.16,depthWrite:false,sheen:.78,gloss:72,fresnelAlpha:.56}),
    paint:light.material({side:THREE.DoubleSide,sheen:.12,gloss:45}),
    boards:light.material({map,side:THREE.DoubleSide}),
    fittings:light.material({map:art?.fittings??null,side:THREE.DoubleSide,sheen:.09}),
    papers:light.material({map:art?.papers??null,side:THREE.DoubleSide}),
    metal:light.material({side:THREE.DoubleSide,sheen:.68,gloss:35,metallic:.72})};
  const receivers=shipLighting();
  for(const m of Object.values(materials)) receivers.shade(m);
  for(const b of batches) {
    // Treat the worker's template as immutable. Only moving hardware
    // changes vertex attributes. Draw ranges own their working indices.
    const moving=b.part && b.part!=='detail';
    const g=new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(b.index,1));
    for(const [name,n] of [['position',3],['normal',3],['color',3],['uv',2],['light',4]])
      g.setAttribute(name,new THREE.BufferAttribute(moving && reuse?b[name].slice():b[name],n));
    g.setAttribute('spill',new THREE.BufferAttribute(new Float32Array(b.position.length/3*2),2));
    if(b.bounds && !moving) {
      const min=new THREE.Vector3().fromArray(b.bounds),max=new THREE.Vector3().fromArray(b.bounds,3);
      g.boundingBox=new THREE.Box3(min,max);
      g.boundingSphere=new THREE.Sphere(g.boundingBox.getCenter(new THREE.Vector3()),b.bounds[6]);
    }
    const m=new THREE.Mesh(g,materials[b.finish]);
    m.name='ship/'+b.key;
    m.userData.shipRoom=b.room;
    m.userData.shipPart=b.part;
    if(b.part==='watch-dust') m.userData.shipIgnore=true;
    if(b.surface) m.userData.shipSurface=b.surface;
    scene.add(m);
    if(scene.children.length%32===0) yield;
  }
  const moving=scene.children.filter(m=>m.userData.shipPart && m.userData.shipPart!=='detail');
  setHardware(moving,{});
  setBowHardware(moving);
  // Bind each mechanism to its own moving parts once during assembly.
  const stations=[['chart-',updateChart],['specimen-',updateSpecimens],['mess-',updateMess],
    ['galley',updateGalley],['berth-',updateBerths],['workshop-',updateWorkshop],
    ['cargo-',updateCargo],['sounding-',updateSounding],['watch-',updateWatchFittings]].map(([prefix,update])=>{
    const parts=moving.filter(m=>m.userData.shipPart.startsWith(prefix));
    update(parts,{});
    return frame=>update(parts,frame);
  });
  for(const m of moving) if(m.userData.hidden) m.visible=false;
  const vp=new THREE.Matrix4(),clip=new THREE.Matrix4();
  let flat=false,visible=[...edges.keys()];
  return {
    scene,get visible(){return visible;},get lit(){return !flat;},
    update(frame) {
      const {pose,camera,calendar,weather,allVisible=false,actions={},variant='final'}=frame;
      const day=(calendar?.light??1)*(1-.35*(weather?.cloud??0));
      receivers.set(day,frame);
      setHardware(moving,actions);
      setBowHardware(moving,frame);
      for(const update of stations) update(frame);
      light.set({day:[day,day*.94,day*.86],fill:[.075+.088*day,.092+.11*day,.19+.14*day],lamps:[1-.55*day],fire:1});
      const spans=allVisible||!pose||!camera?null:
        visibleCells(pose,vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).elements,camera.position);
      visible=[...(spans??edges).keys()];
      for(const mesh of scene.children) {
        const {shipRoom,shipPart}=mesh.userData;
        // One tray straddles the serving hatch. A view through either
        // doorway must keep both the tray and its contents in the scene.
        const sharedTray=(shipPart==='galleyTray'||shipPart==='galleyTea'||shipPart==='watch-tray') && visible.includes('08');
        // Lifted shutters project beyond the stern. The view down from
        // the quarterdeck reaches their outer faces without entering 05.
        const outside=shipPart.startsWith('shutter') && spans && throughOpening(mesh,spans.get('sky'),vp,clip);
        mesh.visible=!mesh.userData.hidden && (sharedTray||outside||shipRoom==='shell'||!spans||
          throughOpening(mesh,spans.get(shipRoom),vp,clip)) &&
          (!(variant==='bare'||variant==='lit')||!shipPart);
      }
    },
    fallBack(){
      if(flat) return;
      flat=true;
      const flats=new Map();
      for(const mesh of scene.children) {
        if(mesh.material===materials.bottle) {
          if(!flats.has(materials.bottle)) flats.set(materials.bottle,new THREE.MeshBasicMaterial({
            vertexColors:true,transparent:true,opacity:.16,depthWrite:false}));
          mesh.material=flats.get(materials.bottle);
          continue;
        }
        const texture=mesh.material.map;
        if(!flats.has(texture)) flats.set(texture,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,map:texture}));
        mesh.material=flats.get(texture);
      }
      light.dispose();
    },
    dispose(){
      if(flat) for(const material of new Set(scene.children.map(m=>m.material))) material.dispose();
      dispose();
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

// Spare running rigging under the port shrouds. The rack follows the
// straight section of cap between stations 9 and 14.4. Hang the hanks
// in the recess inboard of the cap, outside the visitor's walking edge.
function portPins({use,rod,curve}) {
  use('02');
  const at=(s,p,h)=>[s,halfWidth('weather',s)+p,h];
  rod(walnut,at(12.1,.21,1.2),at(14.39,.21,1.2),.075,8);
  for(const s of [12.15,13.47,14.34]) {
    rod(blue,at(s,.13,1),at(s,.21,1.2),.048,8);
    rod(brass,at(s,.13,1.04),at(s,.16,1.09),.065,8);
  }
  for(let i=0;i<6;i++) {
    const x=12.25+.4*i;
    const pin=z=>at(x,.21,z);
    rod(oak,pin(1.091),pin(1.364),.031,8,.042);
    rod(brass,pin(1.364),pin(1.394),.054,8);
    rod(honey,pin(1.394),pin(1.472),.057,8,.071);
    rod(oak,pin(1.472),pin(1.509),.071,8,.033);
    if(i%2) continue;
    // Bleached outer turns over darker hemp. Ease the loops around
    // the neck below the head, then let their lower bights spread.
    const dye=i===2?blue:walnut;
    for(let j=0;j<3;j++) {
      const hemp=[[.66,.32,.094],[1.12,.77,.43],[.89,.54,.232]][j];
      const r=.06+.041*j, bottom=.61-.036*i-.044*j;
      const loop=[[0,.21+r,1.34],[.71*r,.21+.71*r,1.34],[r,.21,1.34],
        [r,.086,1.324],[r,.045,1.28],[r,.03,1.20],[r,.024,.98],
        [r+.012,.041,.85],[r+.022,.065,bottom+.19],[r+.021,.055,bottom+.11],
        [.87*(r+.02),.043,bottom+.045],[.51*(r+.02),.033,bottom+.012],[0,.027,bottom]];
      curve(hemp,.019,24,t=>{
        const [dx,p,h]=loop[Math.round(24*Math.min(t,1-t))];
        const lean=Math.max(0,1.11-h)*.027*(i-2);
        return at(x+lean+(t<.5?dx:-dx),p,h);
      });
    }
    // Two turns of tarred twine keep each bundle together over the cap.
    curve(dye,.009,28,t=>at(x+.163*Math.cos(2*tau*t),.03+.021*Math.sin(2*tau*t),1.16+.042*t),4);
  }
}

function fittings({use,box,rod,face,curve}) {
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
    if(['windlass','anchor','wheel','steering','writing-desk','window-seat','bunk','chart-table',
      'field-case','mess-table','mess-seat','stove','hammock','reel','workbench','sea-chest'].includes(o.id) || kind==='cask') continue;
    use(o.room);
    furniture({box,rod,face,curve},o);
  }
  for(const o of framed) frameOpening({use,box},o);
}

// First pass at the silhouettes inside the conservative movement envelopes.
// All joinery and props of a cell share a single draw and the same lifetime.
function furniture({box,face,rod,curve},o) {
  const {kind,s0:a,s1:b,p0:p,p1:q,h,height}=o,k=h+height,x=midpoint(a,b),y=midpoint(p,q);
  if (kind==='boat') {
    // The boat sits in two chocks. Planking bands share edges, including
    // the pale boot stripe just below the rubbing strake.
    const rim=(i,v)=>{
      const t=tau*i/32,r=.71+.29*v;
      return [x+(b-x-.045)*Math.cos(t)*r,y+(q-y-.045)*Math.sin(t)*r,
        mix(h+.23,k-.13+.079*Math.cos(2*t),v)];
    };
    for(let i=0;i<32;i++) {
      face(walnut,[x,y,h+.23],rim(i,0),rim(i+1,0));
      for(const [lo,hi,c] of [[0,.32,teal],[.32,.61,blue],[.61,.69,sail],[.69,1,blue]])
        face(c,rim(i,lo),rim(i+1,lo),rim(i+1,hi),rim(i,hi));
      if(i%2===0) rod(oak,rim(i,.03),rim(i,.99),.024,6);
    }
    curve(honey,.042,32,t=>rim(t*32,1),8);
    for(const s of [a+.86,b-.86]) {
      // The round bolster meets the flat keel along a line. A flat
      // beam against the keel leaves two faces on the boat floor.
      box(walnut,s-.105,s+.105,p+.14,q-.14,h,h+.17);
      rod(oak,[s,y-.35,h+.20],[s,y+.35,h+.20],.03,8);
      for(const side of [-1,1]) {
        const [u,v,z]=rim((s>x?4:12)*side,.34);
        rod(oak,[s,y+side*.581,h+.146],[u,v+side*.061,z],.048,8);
        rod(brass,[s-.115,y+side*.56,h+.11],[s+.115,y+side*.56,h+.11],.043,8);
      }
    }
    const seat=k-.22;
    for(const s of [x-1,x,x+1]) {
      const half=s===x?.697:.494;
      box(honey,s-.13,s+.13,y-half,y+half,seat-.07,seat);
      for(const side of [-1,1]) {
        const bolt=y+side*(half-.095);
        const [u,v,z]=rim((s===x?8:s>x?4:12)*side,.67);
        rod(oak,[u,v-side*.035,z],[s,bolt,seat-.046],.036,8);
        rod(brass,[s,bolt,seat],[s,bolt,seat+.006],.014);
      }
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
  } else {
    box(oak,a,b,p,q,h,k);
    for(const s of [a+.14,b-.14]) box(iron,s-.032,s+.032,p-.01,q+.01,h,k+.015);
    for(const v of [p+.077,q-.077]) box(walnut,a-.012,b+.012,v-.05,v+.05,h,k+.019);
  }
}
