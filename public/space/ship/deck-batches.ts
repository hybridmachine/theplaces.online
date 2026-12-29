import type {Paint, Path, RawBatch, Trace} from './model.ts';
import {required} from '../../../shared/guards.ts';
import {shipCell} from '../../../shared/lakeside-ship-art.ts';
import {V, basis} from '../geometry.ts';

const tau=2*Math.PI;
const clamp=(x: number,a: number,b: number)=>Math.min(b,Math.max(a,x));
const tint=(c: readonly number[],k: number)=>c.map(v=>v*k);

/** How light a face is by the way it turns: `n` is its normal, in ship metres. What a visitor sets down here is shaded the same. */
export const litBy=([a,b,c]: readonly number[])=>.48+.37*Math.abs(c)+.23*a+.115*b+.08*c;

// Write a small number of indexed meshes directly, one per cell, finish and
// pick surface. The UV basis follows the wood on horizontal and vertical faces.
const perVertex = (c: Paint): c is Path => Array.isArray(c[0]);
export function batches(weatherWidth: (s: number) => number, brass: number[], copper: number[]) {
  const sets = new Map<string, RawBatch>();
  let batch: RawBatch;
  // Furniture on one surface shares a draw per finish. Keep only moving
  // hardware independent so a shutter can turn about its own hinge.
  const movable=/^(shade|wick|weight|shutter|wheel|rope|pointer|tiller|bow|chart-|specimen-|mess-|galley|berth-|workshop-|cargo-|sounding-|watch-)/;
  function use(room: string | null,finish: string='paint',surface: string | null=null,part: string='') {
    if(part && !movable.test(part)) part='detail';
    const key=[room,finish,surface].join('/')+part;
    if (!sets.has(key)) sets.set(key,{room,finish,surface,part,key,index:[],position:[],normal:[],color:[],uv:[],light:[]});
    batch=required(sets.get(key), key);
  }
  function face(c: Paint,a: readonly number[],b: readonly number[],d: readonly number[],e?: readonly number[],uv?: readonly (readonly number[])[]) {
    const n=V.norm(V.cross(V.sub(b,a),V.sub(d,a)));
    const first=batch.position.length/3;
    const [x,y,z]=n.map(Math.abs), wall=z<.5;
    const shade=litBy(n);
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
      const rgb=perVertex(c)?c[batch.color.length/3-first]:c;
      batch.color.push(...(metal && z>.8?tint(rgb,1.2):rgb));
    }
    batch.index.push(first,first+1,first+2);
    if (e) batch.index.push(first,first+2,first+3);
  }
  function box(c: readonly number[],a: number,b: number,p: number,q: number,h: number,k: number) {
    const A=[a,p,h],B=[b,p,h],C=[b,q,h],D=[a,q,h],E=[a,p,k],F=[b,p,k],G=[b,q,k],H=[a,q,k];
    face(c,E,F,G,H); face(c,D,C,B,A);
    face(c,A,B,F,E); face(c,B,C,G,F); face(c,C,D,H,G); face(c,D,A,E,H);
  }
  function rod(c: readonly number[],a: readonly number[],b: readonly number[],r: number,steps=7,R=r,caps=true) {
    const [u,v]=basis(V.norm(V.sub(b,a)));
    const at=(i: number)=>V.add(V.scale(u,Math.cos(i*tau/steps)),v,Math.sin(i*tau/steps));
    let x=V.add(a,u,r),y=V.add(b,u,R);
    for(let i=1;i<=steps;i++) {
      const n=at(i),z=V.add(a,n,r),w=V.add(b,n,R);
      face(c,x,z,w,y);
      if(caps) { face(c,a,z,x); face(c,b,y,w); }
      x=z; y=w;
    }
  }
  function panel(name: string,c: readonly number[],points: readonly (readonly number[])[],coords: readonly (readonly number[])[]=[[0,0],[1,0],[1,1],[0,1]]) {
    face(c,points[0],points[1],points[2],points[3],coords.map(([u,v])=>shipCell(name,u,v)));
  }
  // One ring per bend. Separate straight rods leave overlapping facets
  // on the inside of a curve, especially on handles and fine brass work.
  function curve(c: readonly number[],r: number,n: number,point: Trace,sides=5) {
    const path=Array.from({length:n+1},(_,i)=>point(i/n));
    const loop=V.len(V.sub(path[n],path[0]))<1e-7;
    let first: number[][] = [], previous: number[][] = [], u: number[] | undefined;
    for(let i=0;i<=n;i++) {
      const a=path[i-1]??(loop?path[n-1]:path[0]), b=path[i+1]??(loop?path[1]:path[n]);
      const tangent=V.norm(V.sub(b,a));
      // Carry the cross-section along the tangent as in geometry.tube.
      const carried: number[] | undefined=u && V.add(u,tangent,-V.dot(tangent,u));
      u=carried && V.len(carried)>1e-6 ? V.norm(carried) : basis(tangent)[0];
      const axis=u, v=V.cross(tangent,axis);
      const ring=i===n && loop ? first : Array.from({length:sides},(_,j)=>{
        const t=tau*j/sides;
        return V.add(V.add(path[i],axis,r*Math.cos(t)),v,r*Math.sin(t));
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
