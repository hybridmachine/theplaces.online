import type {OakKit, OakRoom} from './oak-kit.ts';
import {sheet, tube, mergeGeometries} from './geometry.ts';
import {overcast} from '../../shared/sky.ts';
import {oak, walnut, recess, porcelain, honey, clay, jade, curve, worktop, dial, upholsteredPad} from './oak-joinery.ts';

const brass=[1.12,.617,.18], midnight=[.034,.101,.143], blue=[.051,.232,.34], cream=[.98,.812,.534];
const tau=2*Math.PI;
const finite=(value: number | undefined)=>value != null && Number.isFinite(value)?value:0;
const unit=(value: number)=>Math.max(0,Math.min(1,finite(value)));

// The cloth goes over both long edges, then doubles back at the pillow.
// Each band owns its rows of the sheet. There are no decals on the folds.
function quilt({THREE,lit,rod}: Pick<OakKit, 'THREE' | 'lit' | 'rod'>,x: number,y: number,z: number) {
  const sections: [number, number, number[]][]=[[-.883,0,midnight],[-.89,.025,midnight],[-.862,.036,cream],[-.844,.042,blue],
    [-.822,.047,clay],[-.781,.051,cream],[-.765,.053,blue],[-.711,.057,blue]];
  for(let i=1;i<=24;i++) sections.push([-.711+i*.042,.057,blue]);
  sections.push([.343,.057,blue],[.373,.081,cream],[.369,.108,cream],
    [.347,.126,cream],[.298,.131,blue],[.275,.128,cream],[.246,.125,cream],
    [.23,.124,clay],[.206,.123,cream],[.191,.121,midnight],[.18,.099,midnight],[.19,.049,midnight]);
  const point=(s: number,j: number)=>{
    const [b,h]=sections[j], u=2*s-1, a=Math.abs(u);
    const ripple=Math.sin(13*b+3*u)*.008+Math.cos(15*u+b*3)*.006;
    const tuck=Math.sin(u*Math.PI*4)**2 * Math.sin((b+.72)*Math.PI/.252)**2;
    const drop=.184*a**16;
    // Turn the foot hem into the mattress, including the two corners.
    const edge=j===0 ? .549*u : u*(.659-.058*a**8)+ripple*a**4;
    return [x+edge,
      y+b+.013*Math.sin(u*5+b)+.012*Math.cos(7*u)-.017*a**6,
      z+(j===0 ? .554 : .562+h+.022*tuck+.01*Math.cos(u*4)+ripple-drop)];
  };
  const n=40;
  for(let j=0;j<sections.length-1;j++) {
    const a=point(.5,j), b=point(.5,j+1);
    const g=sheet(THREE,(s,t)=>point(s,j+Math.round(t)),{ns:n,outward:[0,a[2]-b[2],b[1]-a[1]]});
    const c=g.attributes.color;
    for(let i=0;i<c.count;i++) {
      const u=2*(i%(n+1))/n-1;
      const v=.96-.27*u**8+.091*Math.cos(u*25.133);
      c.setXYZ(i,v,v,v);
    }
    lit(g,sections[j][2],'canvas');
  }
  for(const j of [1,sections.length-3]) rod(curve(n,s=>[...point(s,j),.007]),cream,'linen',6);
  for(const s of [0,1]) rod(sections.map((_,j)=>[...point(s,j),.007]),cream,'linen',6);
}

export function sleepingLoft(kit: OakKit,[x,y]: readonly number[],z: number) {
  const {turn,block,line}=worktop(kit,x,y,z);
  block(0,0,.306,1.152,1.934,.155,walnut);
  block(0,0,.377,1.171,1.946,.039,oak);
  block(0,0,.474,1.101,1.855,.169,porcelain,'linen');
  for(const side of [-1,1]) {
    const b=.979*side, h=side>0 ? 1.038 : .536;
    for(const a of [-.556,.556]) {
      turn(a,b,0,[[0,.052],[.043,.059],[.091,.039],[.177,.034],[.212,.062],
        [.324,.061],[.361,.048],[h-.061,.037],[h,.058],[h+.023,.058],[h+.049,.025],
        [h+.081,.047],[h+.121,.032],[h+.136,0]],oak,'joinery',12);
      turn(a,b,h,[[.003,.059],[.018,.059]],honey,'bronze',12);
    }
    block(0,b,.416,1.106,.061,.189,oak);
    line([[-.551,b,.514,.033],[.551,b,.514,.033]],walnut,'joinery',10);
    block(.576*side,0,.306,.019,1.884,.026,honey,'bronze');
  }
  // A fan of spindles between a pierced headboard and a bowed top rail.
  const crest=(u: number)=>1.034+.175*Math.cos(Math.PI*u*.5)**2;
  for(let i=-6;i<=6;i++) {
    const u=i/7;
    line([[u*.431,.978,.483,.021],[u*.505,.978,crest(u),.015]],walnut,'joinery');
  }
  line(curve(28,t=>[1.103*(t-.5),.979,crest(t*2-1),.049]),oak,'joinery',10);
  line(curve(28,t=>[1.102*(t-.5),.934,crest(t*2-1),.009]),brass,'bronze',6);
  upholsteredPad(kit,(u,v,h)=>[x+.464*u,y+.64+.228*v,z+.644+.077*v+h-.036*Math.exp(-6*(u*u+v*v))],
    [0,-.31,1],.119,porcelain,blue);
  quilt(kit,x,y,z);
}

// Enamel dials share the recessed bezel and local clock coordinates.
// The central one carries a sunburst and the side gauges carry red limits.
function gauge(kit: OakKit,x: number,y: number,z: number,r: number,side: number) {
  const {stroke,disk,tick,needle}=dial(kit,[x,y,z],[1,0],r);
  for(let i=-20;i<=20;i++) {
    const angle=i*.12;
    const major=i%5===0;
    tick(angle,major ? .639 : .758,.828,major ? .018 : .009,side*i>13 ? clay : recess);
  }
  disk([[.057,.608],[.062,.6],[.057,.588]],brass);
  if(side===0) {
    const p=(angle: number,u: number)=>[u*Math.sin(angle),-.343+u*Math.cos(angle),.073,.014];
    for(let i=0;i<12;i++) {
      const a=tau*i/12;
      stroke([p(a,.106),p(a,i%2 ? .157 : .198)],clay);
    }
    stroke(curve(18,t=>p(t*tau,.073)),clay);
  } else if (side<0) {
    stroke(curve(24,t=>[.117*Math.sin(t*tau)*(1-.56*Math.cos(t*tau)),
      -.37+.176*Math.cos(t*tau),.079,.019]),blue);
  } else {
    for(let i=-1;i<=1;i++) {
      stroke(curve(12,t=>[.47*(t-.5),-.36+.074*i+.028*Math.sin(t*tau),.077,.015]),blue);
    }
  }
  if(kit.animated) {
    const pivot=[x+r*.139,y,z];
    const g=tube(kit.THREE,[[-.156,.004],[-.117,.045],[.11,.0288],[.783*.75,.045],[.783,.002]]
      .map(([h,width])=>[pivot[0],y,z+r*h,r*width]));
    kit.animated(g,midnight,'paper',pivot,(mesh,frame)=>{
      const amount=side<0 ? unit(frame.rain) : side>0 ? unit(Math.abs(finite(frame.wind))) :
        overcast({cloud:finite(frame.weather?.cloud)});
      // The face looks east: clockwise sweeps towards plan +Y (Three -Z).
      mesh.rotation.x=2.4-4.8*amount;
    });
  } else needle(side<0 ? -1.25 : side===0 ? .494 : 1.835,.783,.045,.139,midnight);
  disk([[.059,.036],[.157,.042],[.164,.087],[.198,.084],[.228,0]],brass,'bronze',16);
  disk([[.214,.039],[.236,0]],recess,'bronze',12);
}

export function weatherStation(kit: OakKit,[x,y]: readonly number[],z: number) {
  if(kit.bare) return;
  const {block,line,turn}=worktop(kit,x,y,z);
  block(-.026,0,.558,.556,1.659,.783,walnut);
  block(-.011,0,.953,.658,1.789,.068,oak);
  block(-.011,0,.905,.615,1.748,.032,honey,'bronze');
  block(-.028,0,.178,.589,1.736,.084,oak);
  for (const sign of [-1,1]) {
    for(const a of [-.238,.219])
      turn(a,.775*sign,0,[[0,.061],[.028,.072],[.081,.045],[.123,.083],[.156,.086]],walnut,'joinery',10);
    block(.266,.792*sign,.547,.065,.073,.682,oak);
  }
  for(const i of [-1,0,1]) {
    const b=.536*i;
    for(const h of [.389,.719]) {
      block(.268,b,h,.053,.471,.312,oak);
      block(.298,b,h,.014,.41,.247,walnut);
      line([[.301,b,h,.029],[.328,b,h,.021],[.334,b,h,.043],[.345,b,h,0]],brass,'bronze',12);
    }
    const r=i===0 ? .279 : .209, h=i===0 ? 1.332 : 1.244;
    block(-.036,b,1.086,.242,.366,.209,walnut);
    line([[-.186,b,h,.001],[-.17,b,h,r*.873],[-.112,b,h,r*1.069],
      [.131,b,h,r*1.071],[.162,b,h,r*1.038],[.162,b,h,r*.877]],walnut,'joinery',36);
    gauge(kit,x+.156,y+b,z+h,r,i);
  }
  // A copper feather with a notched tail sits on the brass spindle.
  turn(-.048,0,1.548,[[0,.082],[.091,.081],[.109,.044],[.156,.019],[.42,.019],
    [.431,.052],[.5,.047],[.53,.017],[.586,.038],[.622,0]],brass,'bronze');
  const shaft=(u: number,h: number,r: number)=>[-.048,u,h+2.012,r];
  const feathers: import('three').BufferGeometry[]=[];
  const feather=(path: readonly (readonly number[])[],c: readonly number[],sides: number)=>{
    if(!kit.animated) return line(path,c,'bronze',sides);
    const g=tube(kit.THREE,path.map(([a,b,h,r])=>[x+a,y+b,z+h,r]),{sides});
    const colour=g.attributes.color;
    for(let i=0;i<colour.count;i++) colour.setXYZ(i,c[0], c[1], c[2]);
    feathers.push(g);
  };
  feather([shaft(-.606,0,.001),shaft(-.59,0,.014),shaft(.489,0,.014),shaft(.471,0,.089),shaft(.69,0,0)],honey,12);
  for(const sign of [-1,1]) for(let i=0;i<5;i++) {
    const b=-.537+.063*i;
    feather([shaft(b,0,.022),shaft(b-.072,sign*.081,.036),shaft(b-.113,sign*.114,.001)],clay,8);
  }
  if(kit.animated) {
    const g=mergeGeometries(kit.THREE,feathers);
    feathers.forEach(part=>part.dispose());
    kit.animated(g,null,'bronze',[x-.048,y,z+2.012],(mesh,frame)=>{
      const wind=finite(frame.wind), seconds=finite(frame.motionSeconds);
      mesh.rotation.y=wind*.65+Math.sin(seconds*.73)*.045*unit(Math.abs(wind));
    });
  }
}

// Brass studs sit 15 mm below the ceiling, with short, separately spaced lines.
export function loftCeilingStars(kit: OakKit,room: OakRoom) {
  if(kit.bare || room.id!=='22' || room.connector) return;
  const {THREE,lit,rod}=kit, [w,e,s,n]=room.bounds;
  const x=(w+e)/2, y=(s+n)/2, z=room.top-.015;
  const stars=[[-1.3,-.72,.085],[-.72,-.25,.06],[-.09,-.52,.09],[.57,.05,.07],
    [1.12,.64,.11],[.17,1.12,.065],[-.52,.67,.075]];
  for(const [a,b,r] of stars) {
    // Faceted five-point relief: the raised centre and rim share their edges.
    lit(sheet(THREE,(u,v)=>{
      const angle=tau*u, radius=(Math.round(u*10)%2 ? .4 : 1)*r*v;
      return [x+a+radius*Math.sin(angle),y+b+radius*Math.cos(angle),z-.004*(1-v)];
    },{ns:10,outward:[0,0,-1]}),brass,'bronze');
    rod([[x+a,y+b,z+.002,.006],[x+a,y+b,room.top-.004,.006]],brass,'bronze',6);
  }
  for(const [i,j] of [[0,1],[1,2],[2,3],[3,4],[3,5],[5,6]]) {
    const [a,b,r]=stars[i], [c,d,q]=stars[j], length=Math.hypot(c-a,d-b);
    const p=(t: number)=>[x+a+(c-a)*t,y+b+(d-b)*t,z-.008,.002];
    rod([p((r+.008)/length),p(1-(q+.008)/length)],honey,'bronze',5);
  }
}

// A sheltered seed tray with a copper roof. Each sloping face and its
// underside meet the ridge and the rolled eaves independently.
export function aviary(kit: OakKit,[x,y]: readonly number[],z: number) {
  const {block,line,turn}=worktop(kit,x,y,z);
  turn(0,0,0,[[0,.112],[.068,.114],[.101,.088],[.172,.09],[.224,.062],
    [.864,.047],[.924,.078],[.955,.075],[.98,.054],[1.04,.041],[1.139,.081],
    [1.177,.082],[1.19,.109],[1.218,.108]],oak,'joinery',12);
  for (const [h,r] of [[.154,.094],[.924,.081],[1.146,.086]]) {
    turn(0,0,h,[[0,r],[.024,r]],brass,'bronze',12);
  }
  block(0,0,1.224,.348,.738,.059,walnut);
  block(0,0,1.26,.369,.763,.023,oak);
  const copper=[.766,.225,.081];
  for(const side of [-1,1]) {
    const b=side*.262;
    line([[0,0,.977,.027],[0,.108*side,1.121,.023],[0,b,1.211,.031]],walnut,'joinery');
    turn(0,b,1.269,[[0,.039],[.039,.039],[.059,.023],[.259,.017],[.322,.04],[.452,.031],[.479,.014]],oak,'joinery',10);
    line([[0,b,1.537,.014],[0,b*.807,1.675,.014],[0,b*.403,1.757,.014]],walnut,'joinery');
    line([[-.154,b,1.619,.017],[0,b,1.736,.025],[.154,b,1.619,.017]],walnut,'joinery');
    line([[.173*side,-.356,1.294,.012],[.173*side,.356,1.294,.012]],brass,'bronze');
    for(const s of [-1,1]) block(.172*side,.358*s,1.284,.021,.02,.04,walnut);
    const roof=(u: number,v: number,offset=0)=>[side*(.001+.178*u),v*.38,1.776-.169*u+.028*u**4+.018*v**4+offset];
    for(const top of [-1,1]) {
      kit.lit(sheet(kit.THREE,(s,t)=>{
        const [a,b,h]=roof(s,2*t-1,top*.009);
        return [x+a,y+b,z+h];
      },{ns:6,nt:16,outward:[0,0,top]}),top===1 ? copper : walnut,'bronze');
    }
    for(let i=-4;i<=4;i++) {
      const edge=Math.abs(i)===4;
      line(curve(6,t=>[...roof(t,i/4,edge ? 0 : .009),edge ? .013 : .005]),edge ? brass : clay,'bronze',6);
    }
    line(curve(16,t=>[...roof(1,2*t-1),.016]),honey,'bronze');
  }
  line(curve(16,t=>[0,.783*(t-.5),1.777+.018*(2*t-1)**4,.02]),brass,'bronze',10);
  turn(0,0,1.771,[[0,.031],[.037,.032],[.077,.017],[.106,.037],[.143,0]],brass,'bronze',10);
  turn(0,0,1.271,[[0,.061],[.016,.068],[.047,.121],[.061,.124],[.066,.122],[.064,.109],[.019,.062],[.018,0]],jade);
  turn(0,0,1.288,[[0,.058],[.036,.108],[.054,0]],honey,'bronze');
  for(let i=0;i<21;i++) {
    const a=2.4*i, r=.021*Math.sqrt(i);
    turn(r*Math.cos(a),r*Math.sin(a),1.339-.161*r,[[0,.006],[.005,.011],[.013,0]],i%3 ? cream : walnut,'bronze',6);
  }
}

// A woven version of the view from the Crown. The coloured rows share
// edges, and every layer follows the same shallow folds over the post.
export function nightWeaving({THREE,rod,lit}: Pick<OakKit, 'THREE' | 'rod' | 'lit'>,east: number,y: number,z: number) {
  const p=(u: number,h: number,d=0)=>[east-.109-.004*Math.cos(u*19)-d,y+u,z+1.295+h+.012*u*u];
  const path=(points: readonly (readonly number[])[],c: readonly number[])=>rod(points.map(([u,h,r])=>[...p(u,h,.006),r]),c,'linen',6);
  const panel=(f: (u: number, v: number) => number[],c: readonly number[],ns=48,nt=1)=>lit(sheet(THREE,f,{ns,nt,outward:[-1,0,0]}),c,'linen');
  const far=(u: number)=>.319+.081*Math.sin(7*u)+.027*Math.sin(33*u)+.067*Math.cos(16*u);
  const near=(u: number)=>Math.min(far(u)-.034,.168+.069*Math.sin(5*u+.85)+.023*Math.sin(18*u));
  const bands: [(u: number) => number, number[]?][]=[[()=>0,cream],[()=>.028,clay],[()=>.053,[.052,.152,.17]],
    [near,[.159,.354,.411]],[far,midnight],[()=>.728,cream],[()=>.74,blue],[()=>.806]];
  for(let i=1;i<bands.length;i++) {
    const [lo,c=blue]=bands[i-1], [hi]=bands[i];
    panel((s,t)=>{
      const u=(s-.5)*1.536;
      return p(u,(1-t)*lo(u)+t*hi(u));
    },c);
  }
  panel((s,t)=>{
    const angle=(s-.5)*Math.PI;
    return p(-.284+.113*Math.cos(angle)*(.68-1.68*t),.541+.114*Math.sin(angle),.006);
  },cream,28);
  // A dark inner arc shapes the crescent against the night sky.
  panel((s,t)=>{
    const angle=(s-.5)*Math.PI;
    return p(-.219+.087*Math.cos(angle)*(1-2*t),.563+.093*Math.sin(angle),.009);
  },midnight,24);
  for(const [a,b,size] of [[-.568,.482,.029],[-.449,.577,.014],[-.12,.612,.019],
    [.101,.554,.037],[.28,.629,.019],[.391,.48,.026],[.591,.582,.035]]) {
    for(const sign of [-1,1]) path([[a-sign*size*.73,b,.001],[a,b,.008],[a,b+sign*size,.001]],cream);
  }
  for(let i=-20;i<=20;i++) {
    const a=i*.037;
    path([[a,0,.005],[a,-.036-.012*Math.cos(i),.005]],cream);
  }
  rod([[east-.068,y,z+2.113,.033],[east-.102,y,z+2.113,.034]],walnut);
  rod([[east-.107,y-.878,z+2.102,0],[east-.107,y-.837,z+2.102,.022],
    [east-.107,y+.837,z+2.102,.022],[east-.107,y+.878,z+2.102,0]],oak);
}
