// A local, depth-tested foreground for the walkable ship. Positions are
// [station, port, height], in metres. The Sky Room is drawn independently.
import {BOTTLE_PROFILE, SHIP_DIMS, SHIP_MASTS, SHIP_RECIPE, SHIP_STATIONS, recipeToShip} from '../../../shared/lakeside-ship.js';
import {shipCell} from '../../../shared/lakeside-ship-art.js';
import {shipRig} from '../../../shared/ship-rig.js';
import {deckHeight} from '../../../shared/ship-plan.js';
import {sheet, tube, mergeGeometries} from '../geometry.js';
import {createInteriorLight} from '../interior/light.js';
import {hash, noise, smoothstep} from '../scene/noise.js';

const TAU = Math.PI * 2;
const {axis, water, cork} = SHIP_DIMS;
const profile = BOTTLE_PROFILE.map(([r,x]) => recipeToShip([x,r,0]).slice(0,2));
const edges = SHIP_STATIONS.map(([x,r]) => recipeToShip([x,r*SHIP_RECIPE.deckFraction,0]).slice(0,2));
const mast = SHIP_MASTS[1];
const [mastFoot,mastRadius] = recipeToShip([mast.x0,mast.r0,mast.z0]);
const navy = [.012,.039,.083], teak = [.32,.125,.036], gold = [.92,.47,.104], rope = [.126,.057,.028];
const path = (n, f) => Array.from({length:n+1}, (_,i) => f(i/n));

// The deck and cap follow the same station table. The stern of the bottle
// doubles back on itself, so only interpolate the ascending profile.
function radius(table,s) {
  for (let i=1;i<table.length;i++) {
    const [x,r]=table[i-1], [u,v]=table[i];
    if (x<=s && s<=u && u>x) return r+(v-r)*(s-x)/(u-x);
  }
  return 0;
}
const edge = s => radius(edges,s);

// A repeating plank study, including pitch seams and staggered butt ends.
// Baked in linear space so no network textures are needed at the pedestal.
export function boards(THREE) {
  const w=512,h=256,data=new Uint8Array(w*h*4);
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const board=y>>5, end=(x+board*197)%w;
    const grain=Math.sin(y*1.36+Math.sin(TAU*x/w)*2+Math.cos(TAU*x/w*4+board));
    const tone=end<2 || y%32===0 ? 56 : 160+48*hash(board,0,11)+18*grain+25*hash(x,y,17);
    data.set([tone,tone,tone,255],4*(y*w+x));
  }
  const map=new THREE.DataTexture(data,w,h);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.magFilter=THREE.LinearFilter; map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true; map.needsUpdate=true;
  return map;
}

function railAndMast(THREE,face,rod) {
  // Eight raised rays and a brass boss on the inside of the blue bulwark.
  function star(s,side) {
    for (let i=0;i<16;i++) {
      const ray=k=>{
        const a=k*TAU/16, r=k%2 ? .042 : k%4 ? .113 : .163;
        const x=s+r*Math.cos(a);
        return [x,side*(edge(x)-.018),.21+r*Math.sin(a)];
      };
      const a=ray(i), b=ray(i+1);
      face((u,v)=>{
        const x=s+v*(a[0]+u*(b[0]-a[0])-s);
        return [x,side*(edge(x)-.018-.044*(1-v)),level(x)+.21+v*(a[2]+u*(b[2]-a[2])-.21)];
      },i%2 ? gold : [.58,.25,.045],'brass',{outward:[0,-side,0]});
    }
  }
  // Insert both ends of each step into the rail profile so its cap
  // follows the walking surface rather than cutting through the deck.
  const stations = [...new Set([0,5.4,5.85,32,32.45,38.5,...edges.map(e=>e[0]).filter(x=>x<38.5)])].sort((a,b)=>a-b);
  const level = s=>deckHeight('weather',s);
  for (const side of [-1,1]) {
    for (let i=1;i<stations.length;i++) {
      const a=stations[i-1], b=stations[i], h=level((a+b)/2);
      face((u,v)=>{const s=a+u*(b-a);return [s,side*edge(s),h-.12+.54*v];},
        navy,'paint',{outward:[0,-side,0]});
    }
    const rim=(z,r,color,finish)=>rod(stations.flatMap(x=>{
      const lo=level(x-.001),hi=level(x+.001);
      const top=t=>[t,side*edge(t),level(t)+z,r];
      return lo!==hi ? [top(x-.16),top(x+.16)] : [top(x)];
    }),color,finish);
    rim(.045,.049,teak);rim(.39,.034,gold,'brass');rim(.98,.093,teak);rim(.9,.026,gold,'brass');
    for (let s=1;s<38.5;s+=2) {
      const p=side*edge(s), h=level(s);
      rod([[s,p,h-.03,.099],[s,p,h+.96,.071],[s,p,h+1.04,.01]],navy,'paint');
      rod([[s,p,h+.81,.093],[s,p,h+.88,.093]],gold,'brass');
      star(s+1,side);
    }
  }
  const stern=edge(0);
  face((u,v)=>[0,stern*(2*u-1),level(0)+.42*v],navy,'paint',{outward:[1,0,0]});
  rod([[0,-stern,level(0)+.98,.093],[0,stern,level(0)+.98,.093]],teak);
  for (const m of SHIP_MASTS) if (m!==mast) {
    const [s,r]=recipeToShip([m.x0,m.r0,m.z0]), [x,q,z]=recipeToShip([m.xTop,m.r1,m.zTop]);
    rod([[s,0,-.06,r],[x,0,z,q]],teak,'wood',18);
    for(const y of [.16,1.52,4,8]) {
      const band=t=>[s+(x-s)*t/z,0,t,r+(q-r)*t/z+.025];
      rod([band(y),band(y+.12)],navy,'paint',18);
      rod([band(y+.12),band(y+.15)],gold,'brass',18);
    }
  }
  const [tip,rt,h]=recipeToShip([mast.xTop,mast.r1,mast.zTop]);
  const trunk=t=>[mastFoot+(tip-mastFoot)*t/h,0,t,mastRadius+(rt-mastRadius)*t/h];
  rod([trunk(-.1),trunk(h),[tip,0,h+.1,.002]],teak,'wood',20);
  for (const z of [0,.23,1.6,3.8,8,12]) {
    const band=t=>{const p=trunk(t);p[3]+=.054;return p;};
    rod([band(z),band(z+.11)],navy,'paint',20);
    rod([band(z+.11),band(z+.135)],gold,'brass',20);
  }
  // The forked scar in the weathered, aft-facing side of the mast.
  const scar=(z,a)=>{
    const [x,,,r]=trunk(z);
    return [x-(r-.006)*Math.cos(a),(r-.006)*Math.sin(a),z,.023];
  };
  rod([scar(.31,.1),scar(.74,.25),scar(.94,.15),scar(1.2,.26),scar(1.48,.12),
    scar(1.78,.08),scar(2,-.11),scar(2.33,-.04),scar(2.85,-.35),scar(3.38,-.49)], [.067,.025,.008],'paint');
  rod([scar(1.2,.26),scar(1.11,.42),scar(.72,.55)], [.067,.025,.008],'paint');
  for (const side of [-1,1]) for (const x of [15,16,21,22]) {
    const p=side*(edge(x)+1);
    // Project the channels beyond the rail. The deadeyes terminate in
    // iron chains fastened to the topsides, clear of the walking radius.
    for(const d of [-.23,.23]) {
      rod([[x+d,side*edge(x+d),.29,.083],[x+d,p,.45,.084]],teak,'wood',6);
      rod([[x+d,p,.45,.027],[x+d,side*edge(x+d),-.59,.027]],navy,'paint',6);
    }
    rod([[x-.29,p,.45,.093],[x+.29,p,.45,.093]],teak,'wood',7);
    for(const d of [-.055,.055]) rod([[x+d,p,.45,.019],[x+d,p,.98,.019]],rope,'paint',5);
    rod([[x,p-side*.077,.682,.123],[x,p+side*.077,.682,.123]],teak,'wood',8);
    const stay=(z,r)=>{
      const u=(z-.98)/(12-.98);
      return [x+(trunk(12)[0]-x)*u,p+(side*.45-p)*u,z,r];
    };
    rod([stay(.98,.037),stay(12,.026)],rope,'paint');
    rod([stay(.98,.091),stay(1.16,.068),stay(1.42,.058),stay(1.48,.033)],navy,'paint');
    for(const z of [1.1,1.18,1.39]) rod([stay(z,.077),stay(z+.03,.077)],gold,'brass');
  }
  // Wrapped collars and fan stays on the fore and mizzen masts.
  for(const m of SHIP_MASTS) {
    const [x,r]=recipeToShip([m.x0,m.r0,m.z0]);
    const [tip,r1,h]=recipeToShip([m.xTop,m.r1,m.zTop]);
    const pos=t=>x+(tip-x)*(t+.06)/(h+.06);
    for(const y of [1.03,2.38]){
      rod(path(28,t=>{
        const a=t*TAU*2.75,k=y+t*.143,R=r+(r1-r)*(k+.06)/(h+.06)+.013;
        return [pos(k)+R*Math.cos(a),R*Math.sin(a),k,.032];
      }),[.46,.28,.125],'paint',5);
    }
    if(m===mast) continue;
    for(const side of [-1,1]) for(const dx of [-1.44,-.47,.47,1.44]){
      const s=x+dx,p=side*(edge(s)+.023);
      const base=level(s)+.95;
      const stay=t=>[s+(pos(10)-s)*t,p+(side*r*.62-p)*t,base+(10-base)*t,.026];
      rod([stay(0),stay(1)],rope,'paint',5);
      rod([[s,p,base-.25,.063],[s,p,base+.138,.059]],teak,'wood',7);
      rod([[s,p,base+.035,.074],[s,p,base+.102,.074]],gold,'brass',6);
    }
  }
  const rig=shipRig();
  for(const {a,b,r,finish} of rig.lines) rod([[...a,r],[...b,r]],finish==='wood'?teak:rope,finish,7);
  for(const [id,sail] of rig.sails.entries()) {
    face(sail,([s,p,h])=>{
      const tint=.90+.09*Math.cos(6.4*p+.6*s)+.035*Math.sin(37*h);
      return [1,.83,.53].map(c=>c*tint);
    },'linen',{ns:24,nt:12,outward:[1,-1,0]});
    for(const u of [0,.25,.5,.75,1])
      rod(path(12,v=>[...sail(u,v),.019]),[.61,.43,.25],'paint',5);
    rod(path(24,u=>[...sail(u,1),.032]),[.45,.28,.14],'paint',5);
    if(id<8) for(let j=1;j<=10;j++) {
      const [s,p,h]=sail(j/11,.891);
      rod([[s,p,h,.013],[s+.047,p-.034,h-.154,.01]],rope,'paint',4);
    }
    if(id===3){
      // A newer patch on the main course. Shift it along the sail normal
      // to keep the fabric and its stitched edge at distinct depths.
      const corner=(u,v)=>{
        const [s,p,h]=sail(.615+.092*u,.23+.32*v);
        return [s-.055,p+.048,h];
      };
      face(corner,[1.44,1.37,1.13],'linen',{ns:6,nt:4,outward:[1,-1,0]});
      for(const u of [0,1]) for(let j=0;j<9;j++)
        rod([[...corner(u,j/9),.013],[...corner(u,(j+.53)/9),.013]],rope,'paint',4);
    }
  }
  // One continuous red line with a double turn, crossing tails and a brass
  // pull. Wind the strands around a carried frame at a constant pitch.
  const knot=17.8, rail=-edge(knot);
  const turns=path(32,t=>[-.21+.42*t,.147*Math.cos(2*TAU*t),.147*Math.sin(2*TAU*t)]);
  const curve=new THREE.CatmullRomCurve3([
    [-.29,.24,-.42],[-.19,.26,-.31],[.04,.28,-.21],[-.13,.19,-.14], ...turns,
    [.17,.185,.127],[.025,.224,.037],[.006,.18,-.18],[.042,.25,-.36],[.056,.28,-.61]
  ].map(([x,p,z])=>new THREE.Vector3(knot+x,rail+p,.98+z)));
  const n=170, length=curve.getLength(), frame=curve.computeFrenetFrames(n);
  for (let i=0;i<3;i++) {
    const strand=[];
    for (let j=0;j<=n;j++) {
      const t=j/n, a=TAU*(4.3*length*t+i/3);
      const v=curve.getPointAt(t).addScaledVector(frame.normals[j],.026*Math.sin(a))
        .addScaledVector(frame.binormals[j],.026*Math.cos(a));
      strand.push([v.x,v.y,v.z,.035]);
    }
    rod(strand,[.47+i*.074,.01+i*.007,.009],'paint',7);
  }
  const [x,p,z]=curve.getPointAt(1).toArray();
  rod([[x,p,z+.05,.058],[x,p,z,.078],[x,p,z-.06,.078],[x,p,z-.095,.017]],gold,'brass',16);
  rod(path(24,t=>[x+.105*Math.cos(t*TAU),p,z-.165+.105*Math.sin(t*TAU),.027]),gold,'brass');
}

function bottle(THREE,put,face,rod) {
  // Join each pair of profile rings individually so the inward normals
  // follow the returning punt. Keep the rolled lip behind the cork.
  for(let i=1;i<profile.length;i++) {
    const [x,r]=profile[i-1], [y,q]=profile[i];
    const pane=sheet(THREE,(u,v)=>{
      const a=u*TAU,d=r+(q-r)*v;
      return [x+(y-x)*v,d*Math.cos(a),axis+d*Math.sin(a)];
    },{ns:96,nt:Math.max(2,Math.ceil(Math.abs(y-x)/2)),
      outward:([,p,z])=>[q-r,-p*(y-x),-(z-axis)*(y-x)]});
    // Vertex alpha deepens at either end, with a band of light caught
    // through the thicker glass. A single layer avoids a seam in the room.
    const pos=pane.attributes.position;
    const rgba=new THREE.BufferAttribute(new Float32Array(pos.count*4),4);
    for(let k=0;k<pos.count;k++) {
      const s=pos.getX(k), far=Math.min(s-profile[4][0],profile[6][0]-s);
      const thickness=1-smoothstep(-2,6,far);
      const shine=.55+.45*Math.sin(.85*s-.06*pos.getZ(k)+.04*pos.getY(k));
      rgba.setXYZW(k,.02+.28*shine,.19+.62*shine,.23+.64*shine,.16+.82*thickness);
    }
    pane.setAttribute('color',rgba);
    put(pane,null,'glass');
  }
  // A few thin interrupted streaks describe the curve of the glass even at
  // the lowest tier. Keep the middle transparent for the real room.
  for(const [x,start,end] of [[-8,.3,2.7],[1,.06,1.36],[34,1.8,3.5],[45,-.45,2.75],[51,1.6,3.6],[57,.3,3],[63,1,3.9],[67,-2.7,.45]]) {
    for(const offset of [0,.35]) rod(path(42,t=>{
      const a=start+(end-start)*(t+offset*.58),s=x+offset+.38*Math.sin(3*a);
      const d=radius(profile,s)-.12;
      return [s,d*Math.cos(a),axis+d*Math.sin(a),.003+(offset ? .025 : .087)*Math.sin(t*Math.PI)];
    }),[1.25,1.43,1.5],'glint',5);
  }
  // Crescent bubble over the mast, plus smaller inclusions around the shoulder.
  for(const [x,a,size] of [[19,1.92,.72],[20,1.91,.12],[10,2.95,.22],[10.54,2.927,.075],[32,3,.18],[33,3.02,.086],[43,.45,.17],[46,2.77,.23]]) {
    rod(path(32,t=>{
      const u=x+size*Math.cos(t*TAU),d=radius(profile,u)-.07;
      const theta=a+size*Math.sin(t*TAU)/d;
      return [u,d*Math.cos(theta),axis+d*Math.sin(theta),size*(.04+.09*Math.sin(t*Math.PI)**4)];
    }),[.88,1,1],'glint',6);
  }
  const ring=(r,thick,x,color)=>rod(path(72,t=>[x,r*Math.cos(TAU*t),axis+r*Math.sin(TAU*t),thick]),color,'paint');
  const r=recipeToShip([0,SHIP_RECIPE.corkRadius,0])[1];
  ring(r+.48,.64,cork+.23,[.39,.014,.012]);
  face((u,v)=>[cork,r*v*Math.cos(u*TAU),axis+r*v*Math.sin(u*TAU)],([,p,z])=>{
    const tint=(.57+.48*noise(p*3,z*3,52)-.48*(noise(p*9,z*13,4)>.78))*
      (1-.52*smoothstep(.66,1,Math.hypot(p,z-axis)/r));
    return [.74*tint,.42*tint,.2*tint];
  },'paint',{ns:120,nt:39,outward:[-1,0,0]});
}

// Fade the wave displacement to zero where the still water meets the
// piecewise profile. Find the contact stations on the two sloping ends.
function sea(THREE,hullHalfWidth) {
  const depth=axis-water;
  const atDepth=i=>{
    const [x,r]=profile[i-1], [y,q]=profile[i];
    return x+(y-x)*(depth-r)/(q-r);
  };
  const left=atDepth(profile.findIndex(([,r])=>r>=depth));
  const right=atDepth(profile.findIndex(([,r],i)=>i>1 && r<depth));
  const width=s=>Math.sqrt(Math.max(0,radius(profile,s)**2-depth**2));
  // Four patches keep the sea out of the hold. Finish the inner
  // edge at the copper bead and still the waves against the planking.
  const patch=(a,b,n,side)=>sheet(THREE,(u,v)=>{
    const x=a+(b-a)*u, out=width(x), inner=side ? hullHalfWidth(x,water)+.055 : 0;
    return [x,side ? side*(inner+v*(out-inner)) : (2*v-1)*out,water];
  },{ns:n,nt:side?36:72});
  const pieces=[patch(left,0,24,0),patch(0,38.5,82,1),patch(0,38.5,82,-1),patch(38.5,right,54,0)];
  const g=mergeGeometries(THREE,pieces);
  for(const part of pieces) part.dispose();
  const {position,color,normal}=g.attributes;
  for(const a of [position,color,normal]) a.setUsage(THREE.DynamicDrawUsage);
  const fade=new Float32Array(position.count), lip=new Float32Array(position.count);
  for(let i=0;i<position.count;i++) {
    const x=position.getX(i),p=position.getZ(i);
    const outer=smoothstep(0,1.4,width(x)-Math.abs(p));
    const hull=Math.max(-x,x-38.5,Math.abs(p)-hullHalfWidth(Math.max(0,Math.min(38.5,x)),water));
    fade[i]=outer*smoothstep(.08,.88,hull);
    lip[i]=(1-outer)**4;
  }
  let last;
  return {geometry:g,update(t) {
    if(t===last) return;
    last=t;
    for(let i=0;i<position.count;i++) {
      const x=position.getX(i),p=position.getZ(i);
      const a=x*1.19+p*.57-t*1.45, b=p*1.8-x*.62-t*1.74, c=x*3.1+p*2.7+t*2;
      const swell=Math.sin(a)+.68*Math.sin(b)+.28*Math.cos(c);
      const amplitude=.19*fade[i];
      position.setY(i,water+amplitude*swell+.16*lip[i]);
      // The analytic slopes are cheaper than rebuilding all triangle
      // normals. The sheen shader normalizes them in the fragment.
      const da=Math.cos(a),db=.68*Math.cos(b),dc=-.28*Math.sin(c);
      normal.setXYZ(i,-amplitude*(1.19*da-.62*db+3.1*dc),1,-amplitude*(.57*da+1.8*db+2.7*dc));
      const foam=smoothstep(1.38,1.83,swell)+.93*lip[i]*(1-fade[i]);
      color.setXYZ(i,.009+.72*foam,.217+.099*swell+.64*foam,.267+.077*swell+.58*foam);
    }
    position.needsUpdate=color.needsUpdate=normal.needsUpdate=true;
  }};
}

export function createShipStudy(THREE,hullHalfWidth,{art}={}) {
  const scene=new THREE.Scene(), light=createInteriorLight(THREE,{rooms:1}), map=art?.surfaces??boards(THREE);
  const finishes={
    linen:{side:THREE.DoubleSide,map:art?.fittings??null}, wood:{map,sheen:.13}, paint:{sheen:.11},
    brass:{sheen:.8,gloss:44,metallic:.68},
    glass:{sheen:.65,gloss:94,fresnelAlpha:.52,transparent:true,depthWrite:false,opacity:.36},
    glint:{transparent:true,depthWrite:false,opacity:.61},
    water:{sheen:.73,gloss:38}
  };
  const parts=new Map();
  function put(g,tint,finish='wood') {
    if(!parts.has(finish)) parts.set(finish,[]);
    if(Array.isArray(tint)) {
      const {color}=g.attributes;
      for(let i=0;i<color.count;i++) color.setXYZ(i,...tint);
    }
    parts.get(finish).push(g);
  }
  const face=(f,tint,finish,opt)=>{
    const g=sheet(THREE,f,{...opt,colour:typeof tint==='function' ? tint : undefined});
    if(finish==='linen'){
      const {ns,nt}=opt;
      for(let j=0;j<=nt;j++) for(let i=0;i<=ns;i++)
        g.attributes.uv.setXY(j*(ns+1)+i,...shipCell('sail',i/ns,1-j/nt));
    }
    put(g,tint,finish);
  };
  const rod=(pts,tint,finish='wood',sides=10)=>{
    const g=tube(THREE,pts,{sides,tile:3});
    // Align the grain with each timber and crop out the deck's pitch seams.
    if(finish==='wood') {
      const uv=g.attributes.uv;
      for(let i=0;i<uv.count;i++) uv.setXY(i,.03+uv.getY(i)*.061,.008+uv.getX(i)*.064);
    }
    put(g,tint,finish);
  };
  railAndMast(THREE,face,rod);
  bottle(THREE,put,face,rod);
  const waves=sea(THREE,hullHalfWidth);
  put(waves.geometry,null,'water');

  function lit(g) {
    const {position,normal}=g.attributes;
    const weights=new Float32Array(4*position.count);
    for(let i=0;i<position.count;i++) {
      const facing=.3*normal.getX(i)+.78*normal.getY(i)+.55*normal.getZ(i);
      weights[4*i]=.32+.72*Math.max(0,facing);
      weights[4*i+1]=.14+.22*Math.max(0,normal.getY(i));
    }
    g.setAttribute('light',new THREE.BufferAttribute(weights,4));
    g.setAttribute('spill',new THREE.BufferAttribute(new Float32Array(2*position.count),2));
    return g;
  }
  for(const [finish,list] of parts) {
    const geometry=list.length===1 ? list[0] : mergeGeometries(THREE,list);
    if(list.length>1) for(const part of list) part.dispose();
    const mesh=new THREE.Mesh(lit(geometry),light.material(finishes[finish]));
    mesh.name='ship-'+finish;
    scene.add(mesh);
  }
  let flat=false;
  return {scene,get lit(){return !flat;},
    update({motionSeconds=0,calendar={},weather={},variant='final'}={}) {
      for(const m of scene.children) if(m.name==='ship-glint'||m.name==='ship-glass') m.visible=variant==='final';
      const day=variant==='bare'?.48:(calendar.light??1)*(1-.35*(weather.cloud??0));
      light.set({day:[day,day*.94,day*.86],fill:[.08+.14*day,.12+.15*day,.22+.12*day],lamps:[1-day],fire:0});
      waves.update(motionSeconds);
    },
    fallBack() {
      if(flat) return;
      flat=true;
      for(const mesh of scene.children) {
        const {transparent,opacity,depthWrite,map,side}=mesh.material;
        mesh.material=new THREE.MeshBasicMaterial({vertexColors:true,transparent,opacity,depthWrite,map,side});
      }
      light.dispose();
    },
    dispose() {
      for(const mesh of scene.children) {
        mesh.geometry.dispose();
        if(flat) mesh.material.dispose();
      }
      scene.clear();
      light.dispose();
      if(!art?.surfaces) map.dispose();
    }
  };
}
