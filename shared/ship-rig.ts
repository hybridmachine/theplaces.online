export type Panel = (u: number, v: number) => number[];
// Ship metres. The renderer, rig clearance sweep and tap picks all use the
// same deformed cloth. The visitor's eye never inherits a wave or a gust.
import {SHIP_MASTS, SHIP_RECIPE, mastX, recipeToShip, squareSail} from './lakeside-ship.ts';
import {windClock} from './foliage.ts';

export const TRIM = Object.freeze({min:.28, centre:SHIP_RECIPE.brace, max:.72});
const [fore,main,mizzen] = SHIP_MASTS;
const foot = (mast: Parameters<typeof mastX>[0], z: number) => [mastX(mast,z),0,z];
const points = (list: readonly (readonly number[])[]) => list.map(recipeToShip);

// Each fall pays through its own block to a belaying pin. Fit a chain of n
// equal segments along a circular arc. Bisection on the half-angle preserves
// the paid-out length, even when both ends move. Gravity sets the sag plane.
function slackLine(a: readonly number[],b: readonly number[],length: number,n=16) {
  const delta=b.map((v,i)=>v-a[i]), span=Math.hypot(...delta);
  if(length<=span) return Array.from({length:n+1},(_,k)=>a.map((v,j)=>v+delta[j]*k/n));
  const dir=delta.map(v=>v/span), horizontal=Math.hypot(dir[0],dir[1]);
  const down=horizontal?[dir[0]*dir[2]/horizontal,dir[1]*dir[2]/horizontal,-horizontal]:[1,0,0];
  let lo=0,hi=Math.PI;
  for(let i=0;i<25;i++) {
    const half=(lo+hi)*.5;
    if(length*Math.sin(half)/(n*Math.sin(half/n))>span) lo=half;
    else hi=half;
  }
  const radius=length/(2*n*Math.sin(hi/n));
  return Array.from({length:n+1},(_,k)=>{
    if(k===0 || k===n) return k?b:a;
    const theta=hi*(2*k/n-1);
    const along=span*.5+radius*Math.sin(theta), sag=radius*(Math.cos(theta)-Math.cos(hi));
    return a.map((v,i)=>v+along*dir[i]+sag*down[i]);
  });
}

export function shipRig(angle=TRIM.centre,time=0,wind: {strength: number; crest: number}=windClock(time)) {
  const sb=Math.sin(angle), cb=Math.cos(angle);
  const sails: Panel[] = [], pennants: Panel[] = [];
  const lines: {a: readonly number[]; b: readonly number[]; r: number; finish: string; turning: boolean}[] = [];
  const braces: {pin: number[]; block: number[]; length: number; marks: number[][][]; path: readonly (readonly number[])[]}[] = [];
  let turning=true;
  const line=(a: readonly number[],b: readonly number[],r: number,finish='paint')=>lines.push({a,b,r,finish,turning});
  const hauled=(angle-TRIM.min)/(TRIM.max-TRIM.min);
  const gust=wind.strength*(.7+.30*Math.sin(wind.crest));
  for(const m of SHIP_MASTS) {
    const [x,p,h]=recipeToShip([m.xTop,0,m.zTop]);
    pennants.push((u,v)=>[x-2.65*u,p+gust*u*.49*Math.sin(8*u-time*2.3),
      h-.16-v*.56*(1-u*.96)-(.34-.29*gust)*u+.08*gust*u*Math.cos(time*3-7*u)]);
  }
  for(const m of SHIP_MASTS) for(const [z,w,d] of m.yards) {
    const x=mastX(m,z);
    const end=(sign: number)=>recipeToShip([x+sign*w*sb,sign*w*cb,z]);
    // The head is laced along the spar. Clews keep their full spread. Only
    // the cloth between them can fill, with the quickest motion at the leech.
    const sample=(u: number,v: number)=>{
      const k=2*u-1, pt=recipeToShip(squareSail(x,z,w*.92,d,k,v,sb,cb));
      const base=2.16*(1-.45*k*k);
      const flap=.12*gust*(1-.64*hauled)*k*k*Math.sin(11*v+21*z+7*k-time*4.7);
      const fill=(base*(-.38+.37*gust+.07*hauled)+flap)*Math.sin(Math.PI*v);
      pt[0]+=fill*cb-.36*(1-v)**5;
      pt[1]-=fill*sb;
      return pt;
    };
    sails.push(sample);
    line(end(-1),end(1),.13,'wood');
    for(const i of [0,1]) line(sample(i,1),end(2*i-1),.04);
    if(d<.009) for(const u of [.12,.31,.69,.88]) {
      for(let k=0;k<8;k++) line(sample(u,k/8),sample(u,(k+1)/8),.029);
    }
    if(m===main && z===m.yards[0][0]) for(const side of [-1,1]) {
      const tip=end(side), block=[20.27,side*4.54,3.12], pin=[20.27,side*4.47,1.27];
      // The windward brace takes up what its opposite lets out.
      const slack=side<0 ? 1-hauled : hauled;
      const length=Math.hypot(...tip.map((v,i)=>v-block[i]))+.008+slack*.096*(1-.5*gust);
      const range=angle<TRIM.centre?TRIM.centre-TRIM.min:TRIM.max-TRIM.centre;
      const stride=.10*side*(angle-TRIM.centre)/range;
      const marks=[.18,.28,.38].map(offset=>[0,.044].map(height=>{
        const z=pin[2]+offset+stride;
        const y=pin[1]+(block[1]-pin[1])*(z+height-pin[2])/(block[2]-pin[2]);
        return [pin[0],y,z+height];
      }));
      braces.push({pin,block,length,marks,path:slackLine(tip,block,length)});
    }
  }
  turning=false;
  const panel=([a,b,c,d]: readonly (readonly number[])[])=>(u: number,v: number)=>a.map((x,i)=>(x+(b[i]-x)*u)*(1-v)+(d[i]+(c[i]-d[i])*u)*v);
  for(const [z,b,c] of [[.108,[.038,0,.082],[.008,-.002,.081]],[.122,[.058,0,.087],[.026,-.002,.081]]] as const) {
    const a=foot(fore,z);
    sails.push(panel(points([a,a,b,c])));
    line(recipeToShip(a),recipeToShip(b),.04);
  }
  const spanker=points([foot(mizzen,.101),[-.113,-.001,.1115],[-.116,-.003,.084],foot(mizzen,.082)]);
  sails.push(panel(spanker));
  line(spanker[0],spanker[1],.14,'wood');
  line(spanker[3],spanker[2],.19,'wood');
  return {sails,lines,braces,pennants};
}
