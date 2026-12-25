export type Config = typeof import('./lakeside-foliage.ts').LAKESIDE_FOLIAGE;
export type FoliagePatch = Config['patches'][number];
export interface MotionPatch {
  type: string; exposure: number; maxDisplacement: number; random: number; delay: number;
}
import { sampleWind } from './wind.ts';

const TAU=Math.PI*2;
const clamp=(x: number,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=(x: number)=>{x=clamp(x);return x*x*(3-2*x);};
const mod=(x: number,n: number)=>((x%n)+n)%n;
const phase=(seconds: number,period: number,offset=0)=>mod(seconds,period)/period*TAU+offset;
export function seedValue(seed: number,id: string){
  let h=seed>>>0;
  for(let i=0;i<id.length;i++)h=Math.imul(h^id.charCodeAt(i),16777619)>>>0;
  return h/4294967296;
}

// One piece of foliage's pose: `random` in [0, 1) sets its own periods and phases, and `delay` (seconds) is how long after
// the origin a gust reaches it. Direct evaluation, including gust amplitude: no frame history or wall clock.
export function foliageMotion(motionSeconds: number,{type,exposure,maxDisplacement,random,delay}: MotionPatch,seed: number=941,windOverride: number | null=null){
  const t=Number.isFinite(motionSeconds)?motionSeconds:0;
  const wind=clamp(windOverride??sampleWind(t),0,1);
  const delayed=t-delay;
  const crest=smooth((Math.sin(phase(delayed,17.3,seed*.01))+.25)/1.25);
  const broad=.5+.5*Math.sin(phase(delayed,31.7,1.9));
  const gust=crest*(.6+.4*broad);
  const strength=clamp(wind/.53)*exposure;
  const sway=Math.sin(phase(t,type==='grass'?5.1+random*1.7:3.8+random,random*TAU));
  const settling=Math.sin(phase(delayed,8.1,random*.8));
  const bend=maxDisplacement*strength*(.13+.55*gust+.16*sway+.06*settling);
  const flutter=maxDisplacement*strength*(type==='leaf'?.085:.035)*
    Math.sin(phase(t,.65+random*.7,random*TAU))*(.25+.75*gust);
  return {bend,flutter,lift:type==='grass'?Math.abs(bend)*.12:bend*.16,gust};
}

export function sampleFoliage(motionSeconds: number,patch: Pick<FoliagePatch, 'id' | 'bounds' | 'type' | 'exposure' | 'maxDisplacement'>,seed: number=941,windOverride: number | null=null){
  const [x,y]=patch.bounds;
  return foliageMotion(motionSeconds,{type:patch.type,exposure:patch.exposure,maxDisplacement:patch.maxDisplacement,
    random:seedValue(seed,patch.id),delay:x/520+y/1800},seed,windOverride);
}

// The shared part of foliageMotion for a shader, which must never be handed a large time: `time` wraps every WIND_WRAP
// seconds, and the gust and settling phases (radians in [0, 2π), at zero delay, with sampleFoliage's offsets; settling's
// per-piece offset is added by the caller) are reduced here in double precision. `strength` is the wind's 0–1 share.
export const WIND_WRAP=4096;
export function windClock(motionSeconds: number,seed=941){
  const t=Number.isFinite(motionSeconds)?motionSeconds:0;
  return {time:mod(t,WIND_WRAP),crest:mod(phase(t,17.3,seed*.01),TAU),broad:mod(phase(t,31.7,1.9),TAU),
    settle:mod(phase(t,8.1),TAU),strength:clamp(sampleWind(t)/.53)};
}

// The side attachment margin keeps cut boundaries stationary, even where the
// source joins an unselected tuft or twig. Every vertex at the root is fixed.
export function foliageWeights(u: number,v: number,patch: FoliagePatch){
  const tip=patch.type==='grass'?1-v:v;
  const sides=smooth(u/.18)*smooth((1-u)/.18);
  const bend=smooth(tip)*sides;
  return [bend,bend*tip*tip];
}

export function createFoliageMesh(patch: FoliagePatch,atlasSize: readonly number[]){
  const [x,y,w,h]=patch.bounds,[ax,ay]=patch.rect,[aw,ah]=atlasSize,[columns,rows]=patch.mesh;
  const vertices: number[]=[];
  const vertex=(u: number,v: number)=>vertices.push(x+u*w,y+v*h,(ax+u*w)/aw,(ay+v*h)/ah,...foliageWeights(u,v,patch));
  for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
    const u=col/columns,v=row/rows,uu=(col+1)/columns,vv=(row+1)/rows;
    vertex(u,v);vertex(uu,v);vertex(u,vv);vertex(u,vv);vertex(uu,v);vertex(uu,vv);
  }
  return new Float32Array(vertices);
}

export function validateFoliageConfig(config: Config,width: number,height: number){
  const fail=()=>{throw new Error('Invalid foliage configuration');};
  if(!config||config.version!==1||!Number.isInteger(config.seed)||!Array.isArray(config.atlasSize)||config.atlasSize.length!==2||
    !config.atlasSize.every(n=>Number.isInteger(n)&&n>0)||!Array.isArray(config.patches)||!config.patches.length||config.patches.length>32)fail();
  if(!['baseDay','baseNight','day','night'].every(key=>typeof config.assets?.[key]==='string'&&config.assets[key].length))fail();
  const ids=new Set(),rects=[],bounds=[];
  for(const patch of config.patches){
    if(typeof patch.id!=='string'||ids.has(patch.id)||!['grass','leaf'].includes(patch.type))fail();ids.add(patch.id);
    for(const [key,size]of [['bounds',4],['rect',4],['anchor',2],['mesh',2]] as const)if(!Array.isArray(patch[key])||patch[key].length!==size||!patch[key].every(Number.isFinite))fail();
    const [x,y,w,h]=patch.bounds,[ax,ay,aw,ah]=patch.rect;
    if(![...patch.bounds,...patch.rect].every(Number.isInteger)||x<0||y<0||w<=0||h<=0||x+w>width||y+h>height||aw!==w||ah!==h||
      ax<4||ay<4||ax+aw+4>config.atlasSize[0]||ay+ah+4>config.atlasSize[1]||
      !patch.mesh.every(n=>Number.isInteger(n)&&n>=2&&n<=24)||
      patch.anchor[0]!==.5||patch.anchor[1]!== (patch.type==='grass'?1:0)||
      !Number.isFinite(patch.maxDisplacement)||patch.maxDisplacement<0||patch.maxDisplacement>8||
      !Number.isFinite(patch.exposure)||patch.exposure<0||patch.exposure>1||!Number.isFinite(patch.order))fail();
    for(const [rx,ry,rw,rh]of rects)if(ax-4<rx+rw+4&&ax+aw+4>rx-4&&ay-4<ry+rh+4&&ay+ah+4>ry-4)fail();
    for(const [rx,ry,rw,rh]of bounds)if(x<rx+rw&&x+w>rx&&y<ry+rh&&y+h>ry)fail();
    rects.push(patch.rect);bounds.push(patch.bounds);
  }
  return config;
}
