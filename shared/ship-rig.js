// All sails, spars and lines here are measured in ship metres. The yard axis
// rotates around the raked spar. Brails hold the bundled courses off the deck.
import {SHIP_MASTS, SHIP_RECIPE, mastX, recipeToShip, squareSail} from './lakeside-ship.js';

export const TRIM = Object.freeze({min:.28, centre:SHIP_RECIPE.brace, max:.72});
const [fore,,mizzen] = SHIP_MASTS;
const foot = (mast, z) => [mastX(mast,z),0,z];
const points = list => list.map(recipeToShip);

export function shipRig(angle=TRIM.centre) {
  const sb=Math.sin(angle), cb=Math.cos(angle);
  const sails=[], lines=[];
  const line=(a,b,r,finish='paint')=>lines.push({a,b,r,finish});
  for(const m of SHIP_MASTS) for(const [z,w,d] of m.yards) {
    const x=mastX(m,z);
    const sample=(u,v)=>recipeToShip(squareSail(x,z,w*.92,d,2*u-1,v,sb,cb));
    sails.push(sample);
    const end=sign=>recipeToShip([x+sign*w*sb,sign*w*cb,z]);
    line(end(-1),end(1),.13,'wood');
    // The clews lead back up to the yard. No hanging line crosses a passage.
    for(const i of [0,1]) line(sample(i,1),end(2*i-1),.04);
    if(d<.009) for(const u of [.12,.31,.69,.88]) {
      for(let k=0;k<8;k++) line(sample(u,k/8),sample(u,(k+1)/8),.029);
    }
  }
  const panel=([a,b,c,d])=>(u,v)=>a.map((x,i)=>(x+(b[i]-x)*u)*(1-v)+(d[i]+(c[i]-d[i])*u)*v);
  for(const [z,b,c] of [[.108,[.038,0,.082],[.008,-.002,.081]],[.122,[.058,0,.087],[.026,-.002,.081]]]) {
    const a=foot(fore,z);
    sails.push(panel(points([a,a,b,c])));
    line(recipeToShip(a),recipeToShip(b),.04);
  }
  const spanker=points([foot(mizzen,.101),[-.113,-.001,.1115],[-.116,-.003,.084],foot(mizzen,.082)]);
  sails.push(panel(spanker));
  line(spanker[0],spanker[1],.14,'wood');
  line(spanker[3],spanker[2],.19,'wood');
  return {sails,lines};
}
