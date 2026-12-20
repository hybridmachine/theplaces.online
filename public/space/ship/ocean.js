import {BOTTLE_PROFILE, SHIP_DIMS, SHIP_SCALE, SHIP_STATIONS, BOTTLE_SCALE, recipeToShip} from '../../../shared/lakeside-ship.js';
import {sheet, mergeGeometries} from '../geometry.js';
import {windClock} from '../../../shared/foliage.js';
import {smoothstep} from '../scene/noise.js';

const {axis,water}=SHIP_DIMS;
const profile=BOTTLE_PROFILE.map(([r,x])=>recipeToShip([x,r,0]).slice(0,2));
// The stern doubles back on itself. Only interpolate the ascending profile.
function radius(table,s) {
  for (let i=1;i<table.length;i++) {
    const [x,r]=table[i-1], [u,v]=table[i];
    if (x<=s && s<=u && u>x) return r+(v-r)*(s-x)/(u-x);
  }
  return 0;
}
// Fade the wave displacement to zero where the still water meets the
// piecewise profile. Find the contact stations on the two sloping ends.
export function sea(THREE,hullHalfWidth) {
  const depth=axis-water;
  const atDepth=i=>{
    const [x,r]=profile[i-1], [y,q]=profile[i];
    return x+(y-x)*(depth-r)/(q-r);
  };
  const left=atDepth(profile.findIndex(([,r])=>r>=depth));
  const right=atDepth(profile.findIndex(([,r],i)=>i>1 && r<depth));
  const width=s=>Math.sqrt(Math.max(0,radius(profile,s)**2-depth**2));
  // Give each transverse seam the same vertices on either side. The end
  // patches add eighteen intervals across the width of the transom.
  const sideRows=36, middle=18, rows=2*sideRows+middle;
  const contact=x=>hullHalfWidth(x,water)+.055;
  const patch=(a,b,n,side)=>sheet(THREE,(u,v)=>{
    const x=a+(b-a)*u, out=width(x);
    if(side) return [x,side*(contact(x)+v*(out-contact(x))),water];
    const seam=b===0?0:a, inner=out*contact(seam)/width(seam), f=v*rows;
    const y=f<sideRows?-out+(out-inner)*f/sideRows:
      f>sideRows+middle?out-(out-inner)*(rows-f)/sideRows:
      inner*(2*(f-sideRows)/middle-1);
    return [x,y,water];
  },{ns:n,nt:side?sideRows:rows});
  const pieces=[patch(left,0,32,0),patch(0,38.5,82,1),patch(0,38.5,82,-1),patch(38.5,right,54,0)];
  const g=mergeGeometries(THREE,pieces);
  for(const part of pieces) part.dispose();
  const {position,normal}=g.attributes, count=position.count;
  // A clear patch above the shoal lets the eye follow the last white
  // links below the surface. The rest of the painted water stays opaque.
  const color=new THREE.BufferAttribute(new Float32Array(count*4),4);
  g.setAttribute('color',color);
  const floor=new Float32Array(count),fade=new Float32Array(count),lip=new Float32Array(count);
  const foamEdge=new Float32Array(count), transparency=new Float32Array(count);
  const distance=new Float32Array(count);
  const bow=new Float32Array(count), phaseA=new Float32Array(count), phaseB=new Float32Array(count);
  for(const a of [position,color,normal]) a.setUsage(THREE.DynamicDrawUsage);
  const unit=SHIP_SCALE*BOTTLE_SCALE;
  for(let i=0;i<count;i++) {
    const s=position.getX(i),p=-position.getZ(i), outer=smoothstep(0,1.4,width(s)-Math.abs(p));
    const hull=Math.max(-s,s-38.5,Math.abs(p)-hullHalfWidth(Math.max(0,Math.min(38.5,s)),water));
    floor[i]=axis-Math.sqrt(Math.max(0,radius(profile,s)**2-p*p));
    fade[i]=outer*smoothstep(.08,.88,hull);
    lip[i]=(1-outer)**4;
    foamEdge[i]=1-smoothstep(.10,.64,hull);
    distance[i]=Math.hypot(s-34.65,p-3.7);
    transparency[i]=.73*(1-smoothstep(1.65,3.6,Math.hypot(s-34.65,p-4.83)));
    // Match waveZ on the lacquer miniature at t=0. Only the amplitude
    // is subdued aboard, so its foreground crests clear the copper belt.
    const x=s/unit+SHIP_STATIONS[0][0], y=p/unit;
    phaseA[i]=x*76+y*44;
    phaseB[i]=x*134-y*68;
    bow[i]=.0038*Math.exp(-(((x-.022)*1.1)**2+(y*2.2)**2)/.00028);
  }
  let lastTime,lastHelm,lastAnchor;
  return {geometry:g,update({motionSeconds:t=0,actions={}}={}) {
    const helm=actions.helm??0, anchor=actions.anchor??0;
    if(t===lastTime && helm===lastHelm && anchor===lastAnchor) return;
    lastTime=t; lastHelm=helm; lastAnchor=anchor;
    const height=.17+.18*windClock(t).strength;
    for(let i=0;i<count;i++) {
      const s=position.getX(i),p=-position.getZ(i);
      const a=phaseA[i]-.53*t, b=phaseB[i]-.76*t, c=s*1.31-p*1.93+1.6*t;
      const swell=unit*(.0026*Math.sin(a)+.0016*Math.cos(b)+bow[i]);
      const ripple=Math.sin(c), amplitude=height*fade[i];
      let wake=0;
      if(s<0) {
        // At berth only the current is diverted. Two rolling ridges
        // start at the aft edge of the rudder and dissipate at the punt.
        const d=-s, path=p+helm*d*(.33+.021*d)+.13*Math.sin(d*1.8-t);
        const spread=.15+.122*d, band=Math.abs(Math.abs(path)-spread);
        wake=smoothstep(.38,1.32,d)*(1-smoothstep(6,9.8,d))*
          (1-smoothstep(.05,.62,band))*(.54+.31*Math.cos(3*d-1.6*t)+.14*ripple);
      }
      if(distance[i]<3.3 && anchor>.65) {
        const ring=distance[i]-(anchor-.65)*6;
        const ripple=.5+.5*Math.cos(8*ring-1.4*t);
        wake+=smoothstep(.65,.77,anchor)*(1-smoothstep(.25,1.25,Math.abs(ring)))*(.065+.26*ripple);
      }
      position.setY(i,Math.max(floor[i],water+amplitude*(swell+.18*ripple+.42*wake)+.16*lip[i]));
      const da=.0026*Math.cos(a),db=-.0016*Math.sin(b),dc=.18*Math.cos(c);
      normal.setXYZ(i,-amplitude*(76*da+134*db+1.31*dc),1,amplitude*(44*da-68*db-1.93*dc));
      const foam=Math.min(1,wake+smoothstep(1.12,1.62,swell+.15*ripple)+
        .88*lip[i]+(.45+.27*ripple)*foamEdge[i]);
      color.setXYZW(i,.009+.74*foam,.181+.082*swell+.67*foam,.247+.081*swell+.56*foam,1-(1-foam)*transparency[i]);
    }
    position.needsUpdate=color.needsUpdate=normal.needsUpdate=true;
  }};
}
