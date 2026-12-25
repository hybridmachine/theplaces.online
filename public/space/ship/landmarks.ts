import {required} from '../../../shared/guards.ts';
import type {MeshRange, PolygonTools} from '../interior/model.ts';
import type * as THREE from 'three';
import type {ShipControls} from '../../../shared/ship-actions.ts';
import type {ShipPoint} from '../../../shared/ship-walk.ts';
// Sky Room details belong to the mapped camera only. The angles below are
// derived from the *cropped* artwork, not from the centre of its frame.
import {cabinEyeToShip} from '../../../shared/lakeside-ship.ts';
import {LAKESIDE_INTERIOR as I, TELESCOPE} from '../../../shared/lakeside-interior.ts';
import {KINDS} from '../../../shared/furniture.ts';
import {shipEye} from '../../../shared/ship-walk.ts';
import {EXPLORER_UV} from '../interior/furniture.ts';
import {createKit} from '../interior/furniture-kit.ts';
import {mergeGeometries} from '../geometry.ts';

const piece=(id: string)=>required(I.furniture.find(e=>e.id===id),id);
function mounted(id: string) {
  const e=piece(id);
  if(!e.wall || !e.along || e.z==null || e.line==null) throw new Error('Missing wall placement for '+id);
  return {...e,along:e.along,z:e.z,line:e.line};
}
const equator=required(KINDS['floor-globe'].equator, 'globe equator');
const storm=mounted('sky-storm-painting');
const [u0,v0,u1,v1]=EXPLORER_UV.storm;
// The two bright panes on the painted quarterdeck are centred on pixel
// (754,443), measured from the top left of the 2048² source before flipY.
const wick=[754/2048,1-443/2048], [lo,hi]=storm.along;
const target=[storm.line+I.wall/2+.018,
  lo+.056+(hi-lo-.112)*(wick[0]-u0)/(u1-u0),
  I.floorRise+storm.z+(KINDS[storm.kind].height-.112)*((wick[1]-v0)/(v1-v0)-.5)];
export const STORM_REPLY=Object.freeze(cabinEyeToShip(target));
// Fixed sights use the actual room pieces in ship coordinates. Panning
// and zoom are applied identically to the foreground and mapped eyes.
export const SIGHTS: Record<string,readonly number[]>={
  globe:cabinEyeToShip([...required(piece('sky-floor-globe').at, 'sky-floor-globe'),I.floorRise+equator]),
  eye:cabinEyeToShip([...required(piece('telescope').at, 'telescope'),I.floorRise+TELESCOPE.pivot]),
  wave:STORM_REPLY
};
export function sightAngle(eye: readonly number[],sight: string) {
  const [s,p,h]=SIGHTS[sight].map((v,i)=>v-eye[i]);
  return {yaw:Math.atan2(s,p),pitch:Math.atan2(h,Math.hypot(s,p))};
}
export const stormAimEye=(eye: readonly number[])=>sightAngle(eye,'wave');
export const stormAim=(pose: ShipPoint)=>stormAimEye(shipEye(pose));

// Reuse the real canvas triangles, lighting and texture. Only a small island
// inside the storm crop lifts through the lens. Move the lamp with that swell.
// The lit cabin draws its atlas with a basic material. A cabin whose
// lighting fell back uses Lambert. The shader includes below suit both.
type AtlasMaterial = THREE.MeshBasicMaterial | THREE.MeshLambertMaterial;
function answeringAtlas(source: AtlasMaterial,uniform: {value: THREE.Vector2}) {
  const material=source.clone();
  material.name='CelestialStorm';
  material.customProgramCacheKey=()=>source.customProgramCacheKey()+'-storm';
  material.onBeforeCompile=(shader,renderer)=>{
    source.onBeforeCompile(shader,renderer);
    shader.uniforms.celestialSignal=uniform;
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec2 celestialSignal;')
      .replace('#include <map_fragment>',`
        vec2 stormUV=vMapUv;
        vec2 chart=(stormUV-vec2(${u0},${v0}))/vec2(${u1-u0},${v1-v0});
        vec2 rim=smoothstep(vec2(.015),vec2(.20),min(chart,1.0-chart));
        stormUV.y-=rim.x*rim.y*celestialSignal.y;
        vec4 sampledDiffuseColor=texture2D(map,stormUV);
        diffuseColor*=sampledDiffuseColor;`)
      .replace('#include <opaque_fragment>',`
        vec2 delta=(stormUV-vec2(${wick[0]},${wick[1]}))*2048.0;
        float r=length(delta);
        float glow=exp(-r*.13)+.5*exp(-abs(delta.x)*.035-abs(delta.y)*.65);
        outgoingLight+=celestialSignal.x*(vec3(1.0,.42,.09)*glow+
          vec3(3.5,2.2,.73)*(1.0-smoothstep(1.0,6.5,r)));
        #include <opaque_fragment>`);
  };
  return material;
}

// The upper face is the first sheet of the daybed (no bottom) and the
// second of each tilted cushion. Follow the actual triangles, including
// every dent and the seeded turn. Do not approximate the top with a plane.
function stitch({tube}: PolygonTools,base: THREE.BufferGeometry,range: MeshRange,id: string) {
  const {position:p,uv}=base.attributes;
  const bed=id==='daybed', throwEdge=id==='throw-daybed';
  const start=range.first+(bed || throwEdge ? 0 : 16);
  let width=1;
  while(start+width<range.first+range.count && uv.getX(start+width)>0) width++;
  const height=throwEdge ? range.count/(2*width) : 4;
  if(!Number.isInteger(height) || (throwEdge ? width<2 : width!==4)) return;
  const point=(x: number,y: number)=>{
    const i=Math.min(Math.floor(x),width-2), j=Math.min(Math.floor(y),height-2);
    const u=x-i,v=y-j, a=start+j*width+i;
    const axis=(get: (i: number) => number)=>get(a)*(1-Math.max(u,v))+get(a+1)*Math.max(0,u-v)+
      get(a+width)*Math.max(0,v-u)+get(a+width+1)*Math.min(u,v);
    return [axis(i=>p.getX(i)),axis(i=>-p.getZ(i)),axis(i=>p.getY(i))];
  };
  const indigo=[.075,.135,.22], flax=[.81,.65,.42];
  const warp=bed ? indigo : flax, W=width-1,H=height-1;
  const line=(a: number,b: number,c: number,d: number,r: number,col: number[])=>{
    // A bias seam crosses a triangle halfway between two grid edges.
    const steps=((c-a)*(d-b)<0 ? 4 : 2)*Math.max(Math.abs(c-a),Math.abs(d-b));
    tube(Array.from({length:steps+1},(_,i)=>point(a+(c-a)*i/steps,b+(d-b)*i/steps)),r,col,{sides:4});
  };
  for(const x of [0,W]) line(x,0,x,H,.004,warp);
  for(const y of [0,H]) line(0,y,W,y,.004,warp);
  if(bed) {
    for(let i=1;i<12;i++) {
      const a=Math.max(0,i/2-3),b=Math.min(3,i/2);
      line(a,b,b,a,.0032,indigo);
      line(3-a,b,3-b,a,.0032,indigo);
    }
  } else if(throwEdge) {
    for(let k=0;k<=W*4;k++) {
      const [x,y,z]=point(k/4,H);
      tube([[x,y,z],[x+.003*Math.sin(k*4),y-.004,z-.038+.006*Math.cos(k)]],.003,k%2?flax:indigo,{sides:4});
    }
  }
}

// Merge extra turnings, horizon marks and stitched hems into the masked
// batches. Each source mesh remains unchanged and supplies local light.
interface Detail {mesh: THREE.Mesh; base?: THREE.BufferGeometry; detail?: THREE.BufferGeometry | null}

function* enrich(THREE: typeof import('three'),group: THREE.Object3D,mesh: THREE.Mesh) {
  const base=mesh.geometry;
  const additions: THREE.BufferGeometry[]=[];
  const kit=createKit(THREE,{lit:g=>g});
  function decorate(id: string,build?: (tools: PolygonTools) => void) {
    const range=group.userData.pieces.get(id)?.find((r: MeshRange)=>r.mesh===mesh.name);
    if(!range) return;
    const e=piece(id);
    let at=(x: number,y: number,z: number)=>[x,y,z];
    if(build && e.at) at=kit.placed({...e,at:e.at,lift:I.floorRise});
    if(e.wall && e.along && e.line!=null && e.z!=null) {
      const mid=(e.along[0]+e.along[1])/2, west=e.wall==='a';
      at=kit.placed({at:west?[e.line+I.wall/2,mid]:[mid,e.line-I.wall/2],turn:west?Math.PI/2:0,lift:I.floorRise+e.z});
    }
    const [g]=kit.soup(at,build ?? (tools=>stitch(tools,base,range,id)));
    if(!g) return;
    const count=g.attributes.position.count;
    for(const key of ['light','spill']) {
      const attr=base.attributes[key];
      if(!attr) continue;
      const n=attr.itemSize, data=new Float32Array(count*n);
      const sample=attr.array.subarray(range.first*n,(range.first+1)*n);
      for(let i=0;i<count;i++) data.set(sample,i*n);
      g.setAttribute(key,new THREE.BufferAttribute(data,n));
    }
    additions.push(g);
  }
  const gilt=[1,.68,.24], bronze=[.32,.15,.053], dark=[.047,.055,.069];
  const ring=(n: number,fn: (t: number) => number[])=>Array.from({length:n+1},(_,i)=>fn(i*2*Math.PI/n));
  if(mesh.name==='furniture-cloth')
    for(const id of ['daybed','throw-daybed','cushion-daybed-1','cushion-daybed-2']) { decorate(id); yield; }
  decorate('telescope',({tube})=>{
    const q=kit.moved((x,y,z)=>[x,y,z],[0,0,TELESCOPE.pivot],{tilt:TELESCOPE.tilt});
    for(const [z,r] of [[-.151,.032],[-.128,.033],[-.035,.035],[.035,.037],[.183,.04],[.208,.046],[.32,.045],[.352,.045]]) {
      tube(ring(20,t=>q(r*Math.cos(t),r*Math.sin(t),z)),.0038,gilt,{sides:5,capEnd:false});
    }
    for(const sign of [-1,1]) {
      const hinge=[sign*.057,0,TELESCOPE.pivot];
      const cap=[sign*.07,0,TELESCOPE.pivot];
      tube([[sign*.032,0,TELESCOPE.pivot],hinge,cap],[.014,.027,.022],gilt,{sides:12});
      tube([cap,[sign*.074,0,TELESCOPE.pivot]],.01,dark,{sides:8});
    }
    // Rack, pinion and focus wheel sit just below the drawtube.
    tube([q(-.051,.03,-.126),q(.051,.03,-.126)],.006,bronze,{sides:6});
    for(const sign of [-1,1]) tube([q(sign*.04,.03,-.126),q(sign*.053,.03,-.126)],.02,gilt,{sides:12});
    for(let i=0;i<3;i++) {
      const a=Math.PI/2+i*2*Math.PI/3;
      const point=(r: number)=>[r*Math.cos(a),r*Math.sin(a),(.27-r)/.245*(TELESCOPE.pivot-.13)];
      tube([point(.033),point(.042)],[.022,.019],gilt,{sides:8});
    }
  });
  yield;
  decorate('sky-west-instruments',({tube})=>{
    for(const [x,r] of [[-.14,.155],[.19,.118]]) {
      const rim=(u: number,a: number,d: number)=>[x+u*Math.cos(a),d,u*Math.sin(a)];
      tube(ring(48,a=>rim(r*.89,a,-.061)),.0028,bronze,{sides:4});
      tube(ring(48,a=>rim(r*.95,a,-.062)),.0036,gilt,{sides:5});
      for(let i=0;i<4;i++){
        const a=Math.PI*(i+.5)/2;
        tube([rim(r*.95,a,-.062),rim(r*.95,a,-.067)],.004,dark,{sides:6});
      }
    }
  });
  yield;
  for(const id of ['sky-chart-south-1','sky-chart-south-2','sky-chart-south-3',storm.id]) {
    const e=mounted(id), depth=id===storm.id ? -.045 : -.031;
    const w=(e.along[1]-e.along[0])/2-.012,h=KINDS[e.kind].height/2-.012;
    decorate(id,({tube})=>{
      for(const side of [-1,1]) {
        tube([[-w,depth,side*h],[w,depth,side*h]],.0028,gilt,{sides:4});
        tube([[side*w,depth,-h],[side*w,depth,h]],.0028,gilt,{sides:4});
      }
    });
  }
  yield;
  decorate('sky-floor-globe',({tube})=>{
    for(let i=0;i<72;i++) {
      const a=i*Math.PI/36, point=(r: number)=>[r*Math.cos(a),r*Math.sin(a),equator+.02];
      tube([point(i%6 ? .246 : .232),point(.256)],i%6 ? .0012 : .0019,gilt,{sides:4});
    }
    for(const tilt of [-.41,0,.41]) {
      const ct=Math.cos(.41),st=Math.sin(.41),z=.206*Math.sin(tilt);
      tube(ring(48,a=>{
        const x=.206*Math.cos(tilt)*Math.cos(a);
        return [x*ct+z*st,.206*Math.cos(tilt)*Math.sin(a),equator-x*st+z*ct];
      }),.0012,bronze,{sides:4,capEnd:false});
    }
  });
  yield;
  if(!additions.length) return null;
  const detailed=mergeGeometries(THREE,[base,...additions]);
  for(const g of additions) g.dispose();
  return detailed;
}

export function createLandmarks(THREE: typeof import('three'),group: THREE.Object3D) {
  const object=group.getObjectByName('furniture-atlas');
  const atlas=object instanceof THREE.Mesh && (object.material instanceof THREE.MeshBasicMaterial ||
    object.material instanceof THREE.MeshLambertMaterial) ? object : undefined;
  const batches: Detail[]=['furniture-metal','furniture-cloth'].map(name=>group.getObjectByName(name))
    .filter((mesh): mesh is THREE.Mesh=>mesh instanceof THREE.Mesh).map(mesh=>({mesh}));
  const miniature=group.userData.celestial;
  const uniform={value:new THREE.Vector2()};
  let art: AtlasMaterial | undefined,source: AtlasMaterial | undefined;
  function* detail(b: Detail) {
    b.detail?.dispose();
    b.detail=yield* enrich(THREE,group,b.mesh);
    b.base=b.mesh.geometry;
  }
  return {
    get storm(){return !!(group.userData.pieces.has(storm.id)&&atlas?.material.map);},
    update(actions: ShipControls,seconds=0,motion=true) {
      miniature?.setLamp(actions?.lamp??0);
      const swell=motion && actions?.mode==='aiming' && (actions.zoom??1)>1;
      uniform.value.set(this.storm ? actions?.reply??0 : 0,swell ? .002*Math.sin(seconds*1.4) : 0);
    },
    // Advance one decoration per step inside the bottle mask. No replacement
    // is left on a live piece while the loading task yields to the cabin.
    *prepare() {
      for(const b of batches) {
        if(b.base!==b.mesh.geometry) yield* detail(b);
        yield;
      }
    },
    draw<T>(render: () => T) {
      const canvas=atlas?.material;
      if(canvas && this.storm && source!==canvas) {
        art?.dispose();
        art=answeringAtlas(canvas,uniform);
        source=canvas;
      }
      for(const b of batches) if(b.base!==b.mesh.geometry) {
        // Direct draws outside boarding must also work, including after a
        // fallback replaced a source geometry.
        const steps=detail(b);
        while(!steps.next().done) { /* finish synchronously */ }
      }
      try {
        if(atlas && this.storm && art) atlas.material=art;
        for(const b of batches) if(b.detail) b.mesh.geometry=b.detail;
        return render();
      } finally {
        // A lighting failure can replace every cabin material mid-pass.
        // Keep that replacement and rebind its atlas on the next draw.
        if(atlas && atlas.material===art) atlas.material=canvas;
        for(const b of batches) if(b.base) b.mesh.geometry=b.base;
      }
    },
    dispose(){art?.dispose();for(const b of batches) b.detail?.dispose();}
  };
}


/** The cloned cabin atlas has a shader patch that also supports offline inspection. */
export function isShipSignalMaterial(m: THREE.Material): m is THREE.Material & {
  onBeforeCompile(shader: import('../interior/light.ts').LightShader): void;
} {
  return m.name==='CelestialStorm' && m.customProgramCacheKey().endsWith('-storm');
}
