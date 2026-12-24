// Sweep the geometry used by the renderer, including the outer edge of each
// spar or line. The breadth of the deck and the top are deliberately tested
// even above fittings which already exclude the visitor.
import {DECKS,deckHeight,halfWidth} from '../shared/ship-plan.ts';
import {shipRig,TRIM} from '../shared/ship-rig.ts';
import {BOTTLE_PROFILE,recipeToShip,SHIP_DIMS} from '../shared/lakeside-ship.ts';
import {pathToFileURL} from 'node:url';

const rings=BOTTLE_PROFILE.map(([r,x])=>recipeToShip([x,r,0]));
function glass(s: number) {
  for(let i=3;i<rings.length;i++) {
    const [x,r]=rings[i-1], [y,q]=rings[i];
    if(s>=x && s<=y) return r+(q-r)*(s-x)/(y-x);
  }
  throw new Error('Rig outside bottle');
}

export function sweepRig() {
  const result=[];
  for (let i=0;i<=44;i++) {
    const angle=TRIM.min+i*(TRIM.max-TRIM.min)/44;
    let weather=Infinity,lookout=Infinity,shell=Infinity,lookoutGap=Infinity;
    const top=DECKS.lookout;
    function check([s,p,h]: number[],r: number) {
      shell=Math.min(shell,glass(s)-Math.hypot(p,h-SHIP_DIMS.axis)-r);
      if(s>=-r && s<=43+r && Math.abs(p)<=halfWidth('weather',s)+r)
        weather=Math.min(weather,h-r-deckHeight('weather',s));
      const gap=Math.hypot(Math.max(0,s-top.s1,top.s0-s),Math.max(0,Math.abs(p)-1.25))-r;
      if (h+r>=top.h && h-r<=top.h+2.1) lookoutGap=Math.min(lookoutGap,gap);
      if(gap<=0 && h+r>=top.h) lookout=Math.min(lookout,h-r-top.h);
    }
    const {sails,lines}=shipRig(angle);
    for(const sail of sails) for(let j=0;j<=120;j++) for(let k=0;k<=60;k++) check(sail(j/120,k/60),.032);
    for(const {a,b,r} of lines) for(let k=0;k<=120;k++) check(a.map((v,j)=>v+(b[j]-v)*k/120),r);
    result.push({angle,weather,lookout,lookoutGap,shell});
  }
  return result;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(sweepRig(),null,2));
