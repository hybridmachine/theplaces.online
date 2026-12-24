import type {OakKit, OakRoom} from './oak-kit.ts';
import {sheet, tube, mergeGeometries} from './geometry.ts';
import {stream} from './scene/noise.ts';
import {oak, walnut, recess, ink, honey, jade, curve, worktop, dial} from './oak-joinery.ts';

const tau=2*Math.PI, iron=[.053,.038,.03], brass=[.708,.35,.102];

// One folded surface per leaflet, with a high midrib and a paler tip.
// The two-sided batch also shows the backs on the return walk.
function fronds({THREE,lit}: Pick<OakKit, 'THREE' | 'lit'>) {
  const xyz: number[]=[], rgb: number[]=[], index: number[]=[];
  function leaflet(start: readonly number[],delta: readonly number[],across: readonly number[],fold: readonly number[],c: readonly number[]) {
    const base=xyz.length/3;
    for(const [t,w,b,k] of [[0,0,0,.54],[.29,1,0,.92],[.4,0,1,1.23],
      [.29,-1,0,.65],[.68,.74,0,1.07],[.68,-.74,0,.85],[1,0,0,1.18]]) {
      const at=(i: number)=>start[i]+t*delta[i]+w*across[i]+b*fold[i];
      xyz.push(at(0),at(2),-at(1));
      rgb.push(k*c[0],k*c[1],k*c[2]);
    }
    for(const i of [0,1,2,0,2,3,1,4,2,2,5,3,2,4,6,2,6,5]) index.push(base+i);
  }
  function finish() {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    g.setIndex(index);
    g.computeVertexNormals();
    lit(g,null,'leaves');
  }
  return {leaflet,finish};
}

export function fernTrough(kit: OakKit,[x,y,w,d]: readonly number[],z: number) {
  // Keep the back of the trough ahead of the wall posts.
  x-=.035;
  const {block,line}=worktop(kit,x,y,z), {leaflet,finish}=fronds(kit);
  const width=w-.078, green=[.147,.328,.082];
  for(const b of [-1.21,0,1.21]) block(0,b,.051,.216,.133,.102,walnut);
  block(0,0,.122,width-.02,d-.069,.066,walnut);
  block(0,0,.308,width-.061,d-.111,.324,walnut);
  for(let i=-7;i<=7;i++) {
    block(-.111,.178*i,.315,.033,.171,.327,i%2?[.41,.153,.061]:[.518,.226,.093]);
  }
  for(const sign of [-1,1]) block(0,sign*1.344,.31,width-.035,.059,.33,oak);
  for(const h of [.161,.467]) {
    block(0,0,h,width-.007,d-.041,.043,walnut);
    block(-.138,0,h,.008,d-.05,.011,brass,'bronze');
    for(let j=-3;j<=3;j++)
      line([[-.134,j*.412,h,.012],[-.144,j*.412,h,.005]],honey,'bronze',8);
  }
  block(0,0,.482,.244,d-.054,.048,recess);
  for(const sign of [-1,1]) {
    block(sign*.126,0,.505,.03,d,.045,oak);
    block(0,sign*1.381,.505,.221,.034,.045,oak);
  }

  const random=stream(9,235);
  const palette=[[.109,.309,.084],[.287,.493,.103],[.093,.276,.145],[.383,.536,.108]];
  for(let i=-2;i<=2;i++) {
    const centre=i*.465;
    for (let j=-2;j<=2;j++) {
      const sway=.042*(random()-.5), spread=j*(.144+.043*random());
      const side=Math.sin(i*3+j*2+.7)*.067;
      const rise=.67+.297*random()-.119*Math.abs(j);
      const c=palette[Math.floor(random()*4)];
      const stalk=(t: number)=>[x+sway+side*t,y+centre+spread*t**1.45,z+.497+rise*(1.61*t-.61*t*t)-.078*j*j*t**4];
      kit.rod(curve(12,t=>[...stalk(t),.006-.0048*t]),green,'paper',5);
      for(let k=0;k<10;k++) for(const sign of [-1,1]) {
        const t=.185+.078*k+.012*sign;
        const taper=Math.sin(Math.PI*t)**.69*(1-.43*t);
        const len=(.123+.038*random())*taper;
        leaflet(stalk(t),[sign*len*.415,sign*len*.814+spread*.066,
          .04+.063*taper-.039*t*t*j*j-sign*len*j*.47],
          [.006,.009*j,.027*taper],[.007,0,.017],c);
      }
    }
    // A curled fiddlehead breaks the taller silhouette.
    const h=.976+.298*random(), a=x-.082, b=y+centre+.116;
    const crook=curve(22,t=>{
      const r=.055-.044*t;
      return [a,b+r*Math.cos(t*tau*1.23),z+h+r*Math.sin(t*tau*1.23),.01-.005*t];
    });
    kit.rod([[a+.06,b,z+.5,.009],[a,b+.067,z+h-.163,.009],...crook],[.51,.659,.174],'paper',7);
  }
  // A shorter layer of broad blades hides the bare earth between crowns.
  for(let i=-12;i<=12;i++) {
    const b=i*.102, a=x+.112*(random()-.5);
    for (const sign of [-1,1]) {
      const h=.103+random()*.204;
      leaflet([a,y+b,z+.499],[.114*(random()-.5),sign*(.073+.082*random()),h],
        [.04,.019,-.027*sign],[-.023,.016,.039],palette[Math.floor(random()*4)]);
    }
  }
  finish();
}

// A pair of pierced copper lanterns, one carried at rail height and the
// other hung from the crosspiece visible through the High Bridge windows.
export function walkLantern(kit: OakKit,x: number,y: number,z: number,scale=1) {
  const {turn,line}=worktop(kit,x,y,z);
  const ring=(profile: readonly (readonly number[])[],c: readonly number[],name='bronze')=>turn(0,0,0,profile.map(([h,r])=>[h*scale,r*scale]),c,name,12);
  ring([[-.204,0],[-.19,.045],[-.151,.115],[-.13,.116],[-.117,.092]],iron);
  ring([[-.157,.107],[-.148,.118],[-.138,.118]],brass);
  ring([[-.132,.091],[-.09,.097],[.105,.091],[.13,.086]],[5.6,2.48,.56],'flame');
  ring([[.11,.086],[.117,.126],[.14,.127],[.151,.117],[.21,.039],[.238,.03],[.24,0]],iron);
  ring([[.135,.129],[.143,.128],[.162,.107],[.203,.054]],brass);
  ring([[.213,.037],[.226,.042],[.238,.03],[.253,.019],[.262,0]],honey);
  const polar=(a: number,h: number,radius: number,width: number)=>[scale*radius*Math.cos(a),scale*radius*Math.sin(a),scale*h,scale*width];
  for (let i=0;i<6;i++) {
    const a=tau*i/6;
    line([polar(a,-.139,.1,.012),polar(a,.134,.098,.011)],iron,'bronze',6);
    for(const sign of [-1,1]) {
      line(curve(6,t=>polar(a+sign*t*Math.PI/6,.021+.075*Math.sin(t*Math.PI/2),.099,.004)),brass,'bronze',5);
      line([polar(a,-.04,.1,.004),polar(a+sign*Math.PI/6,-.104,.102,.004)],brass,'bronze',5);
    }
    line([polar(a,.132,.119,.008),polar(a,.21,.04,.006)],iron,'bronze',6);
  }
}

export function lanternPost(kit: OakKit,[x,y]: readonly number[],z: number) {
  const {turn,line}=worktop(kit,x,y,z);
  turn(0,0,0,[[0,.116],[.058,.117],[.09,.099],[.173,.098],[.206,.073],[.263,.079],
    [.345,.055],[.802,.046],[.856,.068],[.876,.068],[.957,.044],[1.01,.073],[1.106,.056]],walnut,'joinery',10);
  for(const [h,r] of [[.083,.103],[.215,.082],[.852,.07],[1.014,.077]]) {
    turn(0,0,h,[[0,r],[.013,r+.003],[.027,r]],brass,'bronze',10);
  }
  for(let i=0;i<5;i++) {
    const s=Math.sin(i*tau/5), c=Math.cos(i*tau/5);
    const p=(r: number,h: number)=>[r*c,r*s,h,.008];
    line([p(.047,.908),p(.089,.974),p(.104,1.09),p(.055,1.145)],iron,'bronze',6);
  }
  walkLantern(kit,x,y,z+1.279);
  line(curve(18,t=>[0,.057*Math.sin(t*tau),1.578-.057*Math.cos(t*tau),.008]),iron,'bronze',6);
}

// Keep the original face and pivot cap; moving hands sit in separate depth planes.
function clockFace(kit: OakKit,x: number,y: number,z: number) {
  const {stroke,disk,tick,needle}=dial(kit,[x,y,z],[0,-1],.347);
  for(let i=0;i<60;i++) tick(i*tau/60,i%5?.808:.767,.868,i%5?.006:.012,iron);
  const glyphs: Record<string, number[][][]> = {
    I:[[[0,-1],[0,1]]],
    V:[[[-.52,1],[0,-1]],[[0,-1],[.52,1]]],
    X:[[[-.49,1],[.49,-1]],[[.49,1],[-.49,-1]]],
  };
  const numerals=['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'];
  numerals.forEach((label,i)=>{
    const a=i*tau/12;
    const u=.628*Math.sin(a), h=.628*Math.cos(a);
    for(let j=0;j<label.length;j++) for(const path of glyphs[label[j]]) {
      const mid=u+(label.length===4?.061:.083)*(j-(label.length-1)/2);
      stroke(path.map(([s,t])=>[mid+.081*s,h+.075*t,.07,.011]),iron);
    }
  });
  disk([[.06,.482],[.065,.473],[.065,.468],[.059,.46]],brass);
  disk([[.058,.416],[.061,0]],[.943,.674,.334],'paper');
  if (kit.animated) {
    const pivot=[x,y-.04,z];
    for (const [period,length,width,depth] of [[12,.179,.009,0],[1,.272,.005,.018]]) {
      const g=tube(kit.THREE,[[-.044,.001],[-.033,width],[.038,width*.64],
        [length*.75,width],[length,.0007]].map(([h,r])=>[x,y-.04-depth,z+h,r]));
      kit.animated(g,brass,'bronze',pivot,(mesh,frame)=>{
        const hour=frame.calendar?.hour != null && Number.isFinite(frame.calendar.hour) ? frame.calendar.hour : 0;
        // Viewed from the south, clockwise is negative Three Z.
        mesh.rotation.z=-tau*(hour%period)/period;
      });
    }
  } else {
    needle(-1.14,.517,.039,.109,iron);
    needle(.843,.785,.024,.159,ink);
  }
  disk([[.062,.043],[.172,.044],[.18,.069],[.208,.06],[.223,0]],brass,'bronze',18);
}

export function longcaseClock(kit: OakKit,[x,y,w,d]: readonly number[],z: number) {
  if(kit.bare) return;
  const {block,line,turn}=worktop(kit,x,y,z);
  // Recess the movement behind two turned columns and a pair of brass weights.
  block(0,.017,.109,w-.083,d-.173,.218,walnut);
  block(0,.004,.233,w-.027,d-.106,.062,oak);
  block(0,.013,.277,w-.102,d-.166,.033,walnut);
  block(0,.059,.735,1.02,.409,.91,walnut);
  block(0,-.158,.719,.709,.036,.829,[.052,.026,.02]);
  for (const sign of [-1,1]) {
    block(sign*.341,-.181,.713,.022,.027,.824,honey,'bronze');
    const a=sign*.457;
    turn(a,-.208,.28,[[0,.081],[.047,.089],[.099,.068],[.142,.084],[.182,.057],
      [.674,.048],[.712,.075],[.763,.061],[.806,.083],[.868,.08]],oak,'joinery',14);
    for(const h of [.391,1.016])
      turn(a,-.208,h,[[0,.075],[.014,.084],[.03,.075]],honey,'bronze',14);
    const u=sign*.22;
    line([[u,-.219,.867+sign*.061,.006],[u,-.219,1.184,.005]],brass,'bronze');
    turn(u,-.219,.647+sign*.061,[[0,0],[.018,.038],[.047,.04],[.215,.036],[.239,.02],[.251,0]],honey,'bronze',12);
  }
  const pendulum=[
    [[[0,-.237,.44,.012],[0,-.237,1.19,.016]],brass,8],
    [[[0,-.209,.551,.021],[0,-.228,.551,.139],[0,-.271,.551,.144],
      [0,-.293,.551,.106],[0,-.314,.551,.001]],honey,32],
    [[[0,-.306,.551,.036],[0,-.328,.551,.029],[0,-.331,.551,.001]],walnut,14],
  ] as const;
  if (kit.animated) {
    const parts=pendulum.map(([path,c,sides])=>{
      const g=tube(kit.THREE,path.map(([a,b,h,r]: readonly number[])=>[x+a,y+b,z+h,r]),{sides});
      const colour=g.attributes.color;
      for(let i=0;i<colour.count;i++) colour.setXYZ(i,c[0], c[1], c[2]);
      return g;
    });
    const g=mergeGeometries(kit.THREE,parts);
    parts.forEach(part=>part.dispose());
    kit.animated(g,null,'bronze',[x,y-.237,z+1.19],(mesh,frame)=>{
      const seconds=Number.isFinite(frame.motionSeconds) ? frame.motionSeconds : 0;
      mesh.rotation.z=Math.sin(seconds*2.6)*.085;
    });
  } else for(const [path,c,sides] of pendulum) line(path,c,'bronze',sides);

  block(0,0,1.142,w-.102,d-.103,.068,oak);
  block(0,.003,1.554,w-.16,d-.149,.76,walnut);
  block(0,-.275,1.56,.817,.02,.731,recess);
  for(const side of [-1,1]) {
    block(side*.489,-.274,1.56,.104,.064,.742,oak);
    block(side*.49,-.313,1.56,.034,.019,.681,walnut);
    for(const h of [1.265,1.863])
      line([[side*.49,-.312,h,.022],[side*.49,-.338,h,.012],[side*.49,-.343,h,.002]],honey,'bronze');
    turn(side*.51,.01,2.002,[[0,.052],[.055,.054],[.098,.029],[.129,.041],[.176,.001]],oak,'joinery',10);
  }
  clockFace(kit,x,y-.277,z+1.56);
  block(0,0,1.949,w-.072,d-.094,.054,oak);
  block(0,0,1.992,w-.03,d-.07,.043,walnut);
  // A curved pediment with a turned brass finial.
  const crest=(t: number)=>2.006+.198*Math.sin(Math.PI*t)**2;
  kit.lit(sheet(kit.THREE,(s,t)=>[x+.886*(s-.5),y-.164,z+2.005+t*(crest(s)-2.005)],
    {ns:24,outward:[0,-1,0]}),walnut);
  line(curve(24,t=>[.9*(t-.5),-.168,crest(t),.037]),oak,'joinery',10);
  turn(0,-.163,2.216,[[0,.033],[.046,.022],[.081,.052],[.11,.054],[.165,.001]],honey,'bronze');
}

// These three wall bays avoid the portrait collection, openings and root straps.
// The deepest point is 84 mm from the wall; everything starts above 2.20 m.
export function passageCraft(kit: OakKit,room: OakRoom) {
  if(kit.bare || room.connector || !['09','18','19'].includes(room.id)) return;
  const [,e,s]=room.bounds;
  const along=room.id==='09' ? -11.2 : room.id==='18' ? -2.25 : -7.25;
  const east=room.id==='09', z=room.base;
  const p=(u: number,d: number,h: number): [number, number, number] =>east ? [e-d,along+u,z+h] : [along+u,s+d,z+h];
  const box=(u: number,d: number,h: number,width: number,depth: number,height: number,c: readonly number[])=>
    kit.box(...p(u,d,h),east?depth:width,east?width:depth,height,c,'joinery');
  const line=(pts: readonly (readonly number[])[],c: readonly number[],name='bronze')=>kit.rod(pts.map(([u,d,h,r])=>[...p(u,d,h),r]),c,name,6);
  box(0,.046,2.36,.64,.076,.026,walnut);
  for(const side of [-1,1]) {
    // Carved brackets stop short of the shelf underside by 3 mm.
    line([[side*.245,.023,2.235,.012],[side*.245,.029,2.28,.012],
      [side*.245,.069,2.332,.012]],oak,'joinery');
    line([[side*.245,.01,2.258,.009],[side*.245,.037,2.258,.009]],honey);
  }
  // A tiny seed vessel and a single bent botanical stem above the shelf.
  const {turn}=worktop(kit,...p(-.12,.045,2.376));
  turn(0,0,0,[[0,.016],[.016,.024],[.052,.021],[.06,.012]],jade,'glaze',10);
  line([[-.12,.045,2.44,.003],[-.105,.046,2.49,.003],[-.075,.047,2.513,.001]],honey);
  for(const [u,h] of [[-.135,2.466],[-.087,2.486]])
    line([[u-.014,.046,h-.009,.001],[u,.046,h,.006],[u+.016,.046,h+.006,.001]],jade,'leaves');
}

const straps=[[-1.13,.775,.084],[-.032,1.189,.093],[.836,1.322,.093]];

// The blocks behind the straps belong to the wall. Butt them against the
// rear face of each bracket where the collision footprint ends.
export function rootMounts({box}: Pick<OakKit, 'box'>,[x,y]: readonly number[],north: number,z: number) {
  const back=y+.118;
  for(const [a,h] of straps)
    box(x+a,(back+north)/2,z+h,.384,north-back,.194,walnut);
}

// The carpenters followed the roots up the wall. Only the first short
// length is vertical, so every vertex of the foot ring rests on the floor.
export function rootwork(kit: OakKit,[x,y]: readonly number[],z: number) {
  const {line,block}=worktop(kit,x,y,z);
  const wood=[2.13,1.65,1.06], bark=[1.64,1.12,.68];
  const branch=(points: readonly (readonly number[])[],tint=wood)=>{
    let path=points.map(([a,h,r])=>[a,-.021,h,r]);
    if(path[path.length-1][2]===2.59) {
      const [a,b,h,r]=path[path.length-1];
      path.splice(-1,0,[a,b,h-.063,r]);
    }
    // Round the elbows without moving either end off its bearing.
    for(let pass=0;pass<2;pass++) {
      const next=[path[0]];
      for(let i=1;i<path.length;i++) for(const t of [.25,.75])
        next.push(path[i].map((v,j)=>(1-t)*path[i-1][j]+t*v));
      next.push(path[path.length-1]);
      path=next;
    }
    line(path,tint,'bark',10);
    // Follow the front of the living grain with two raised ridges.
    for(const sign of [-1,1]) {
      const vein=path.map(([a,b,h,r],i)=>{
        const u=.43*sign+.173*Math.sin(i*.375+a);
        return [a+r*u,b-r*Math.sqrt(1-u*u)*.958,Math.max(.014,Math.min(2.576,h)),r*.096];
      });
      line(vein,sign===1?walnut:[.5,.236,.115],'joinery',5);
    }
  };
  branch([[-1.181,0,.088],[-1.181,.203,.079],[-1.116,.523,.076],[-1.14,.844,.069],
    [-1.06,1.123,.072],[-1.09,1.413,.066],[-1.165,1.63,.051],[-1.21,2.02,.045],[-1.161,2.285,.044],[-1.09,2.59,.038]]);
  branch([[-.773,0,.066],[-.773,.13,.062],[-.855,.339,.054],[-1.095,.502,.042]],bark);
  branch([[-1.063,1.13,.054],[-.843,1.397,.052],[-.587,1.543,.044],[-.407,1.836,.028],[-.191,2.08,.024]]);
  branch([[-.68,1.501,.028],[-.809,1.74,.026],[-.716,2.16,.027],[-.521,2.414,.021],[-.55,2.59,.019]],bark);
  branch([[-.377,0,.083],[-.377,.13,.078],[-.203,.421,.076],[-.143,.67,.075],
    [.012,.937,.084],[-.044,1.121,.089],[-.02,1.329,.081],[.109,1.578,.069],
    [.073,1.827,.074],[-.146,2.073,.058],[-.22,2.32,.051],[-.123,2.59,.046]],bark);
  branch([[.332,0,.072],[.332,.137,.068],[.221,.297,.052],[.065,.395,.063],[-.148,.649,.057]]);
  branch([[-.13,.674,.055],[-.346,.923,.043],[-.619,1.075,.037],[-.847,1.398,.029]],wood);
  branch([[.07,1.82,.062],[.336,2.09,.048],[.579,2.211,.044],[.716,2.38,.048],[.79,2.59,.043]]);
  branch([[1.207,0,.085],[1.207,.151,.083],[1.148,.413,.071],[.906,.744,.067],
    [.799,1.034,.079],[.832,1.359,.065],[.994,1.609,.065],[1.015,1.863,.053],
    [1.186,2.255,.044],[1.246,2.59,.044]]);
  branch([[.791,1.03,.052],[.509,1.24,.044],[.402,1.448,.042],[.116,1.581,.035]],bark);
  branch([[.987,1.623,.044],[.839,1.908,.038],[.581,2.219,.031]]);
  branch([[.662,0,.048],[.662,.139,.045],[.659,.384,.046],[.89,.742,.033]],bark);

  // An iron strap wraps each root. The wings fasten to the wood behind
  // the trunk, leaving the dark stretches of uninterrupted bark visible.
  for(const [a,h,r] of straps) {
    block(a,.054,h,.424,.128,.235,walnut);
    block(a,-.015,h,.389,.025,.161,oak);
    const wrap=(t: number)=>[a+r*Math.cos(Math.PI*t),-.021-r*Math.sin(Math.PI*t)];
    kit.lit(sheet(kit.THREE,(s,t)=>{
      const [u,v]=wrap(s);
      return [x+u,y+v,z+h+.099*(t-.5)];
    },{ns:14,outward:[0,-1,0]}),iron,'bronze');
    for(const sign of [-1,1]) {
      line(curve(14,t=>[...wrap(t),h+sign*.047,.005]),brass,'bronze',6);
      block(a+sign*(.187+r)/2,-.031,h,.187-r,.018,.103,iron,'bronze');
      line([[a+sign*.148,-.032,h,.023],[a+sign*.148,-.051,h,.021],
        [a+sign*.148,-.058,h,.001]],honey,'bronze',8);
    }
  }
}

// Thin relief on the Forgotten Hall door. The hinge straps and ring
// follow the existing two braces and remain behind the door jambs.
export function oldLatch({box,rod}: Pick<OakKit, 'box' | 'rod'>,p: (a: number, b: number, h: number) => [number, number, number],size: (w: number, d: number, h: number) => [number, number, number],u: number,z: number) {
  const block = (a: number,d: number,h: number,w: number,depth: number,height: number,c: readonly number[],name: string) => box(...p(u+a,z+h,d),...size(w,depth,height),c,name);
  const line = (path: readonly (readonly number[])[],c: readonly number[],name: string,sides?: number) => rod(path.map(([a,d,h,r]) => [...p(u+a,z+h,d),r]),c,name,sides);
  for(const h of [.35,1.93]) {
    block(-.323,.083,h,.547,.011,.077,iron,'bronze');
    line([[-.592,.087,h-.091,.022],[-.592,.087,h+.091,.022]],brass,'bronze');
    for(const a of [-.493,-.302,-.118,.463])
      line([[a,.084,h,.016],[a,.098,h,.015],[a,.102,h,.001]],honey,'bronze',8);
  }
  block(.413,.052,1.022,.129,.038,.287,iron,'bronze');
  for(const h of [.891,1.152]) block(.413,.073,h,.16,.015,.031,brass,'bronze');
  line([[.413,.066,1.07,.045],[.413,.094,1.07,.037],[.413,.116,1.07,.013]],honey,'bronze',12);
  line(curve(24,t=>[.413+.073*Math.sin(t*tau),.105,.997+.073*Math.cos(t*tau),.012]),brass,'bronze',8);
}

export function trailingIvy(kit: OakKit,x: number,y: number,z: number) {
  const {leaflet,finish}=fronds(kit), random=stream(18,3);
  const palette=[jade,[.19,.309,.088],[.392,.443,.117],[.093,.225,.064]];
  for(const [i,[u,length]] of [[-.856,1.092],[-.695,1.96],[-.487,.997],[-.287,.417],[-.03,.756],
    [.129,.29],[.312,.677],[.57,.478],[.748,1.457],[.9,.725]].entries()) {
    const stem=(t: number)=>{
      const a=u+.061*Math.sin(t*length*6+i)+.026*Math.sin(16*t+i);
      const pull=Math.max(0,1-t*length*3);
      return [x+a*(1-.277*pull),y-.106,z+2.297-t*length];
    };
    const n=Math.ceil(length/.093);
    kit.rod(curve(n,t=>[...stem(t),.009-.006*t]),walnut,'joinery',6);
    for(let j=1;j<=n;j++) {
      const t=j/n,side=j%2?-1:1, size=(.072+.059*random())*(1-.28*t);
      const [a,b,h]=stem(t);
      const colour=palette[Math.floor(random()*4)];
      const s=side*size;
      leaflet([a,b,h],[s,-.006,-size],[s*.372,.004,size*.454],[0,-.016,.009],colour);
      if(j%4===1) {
        leaflet([a,b,h],[-s*.17,-.011,-size*1.205],[.031,.002,-.009],[0,-.019,0],jade);
        for(const k of [-1,1]) {
          const q=a+k*.021;
          kit.rod([[a,b,h,.003],[q,b-.004,h-.039,.003],[q,b-.005,h-.055,.014],
            [q,b-.005,h-.069,.002]],k<0?honey:[.764,.182,.055],'paper',7);
        }
      }
    }
  }
  finish();
}

// The original shallow carving stays exposed. The gold fillet sits inside
// the stepped frame and the narrow rails stop short of the wall posts.
export function carvingFrame(kit: OakKit,x: number,y: number,z: number) {
  const {block,line}=worktop(kit,x,y,z);
  for(const sign of [-1,1]) {
    block(sign*.553,-.077,1.34,.092,.061,1.001,walnut);
    block(sign*.554,-.109,1.34,.035,.011,.929,oak);
    block(0,-.069,1.34+sign*.598,1.213,.067,.078,walnut);
    block(0,-.104,1.34+sign*.594,1.169,.012,.024,oak);
    block(sign*.49,-.068,1.34,.016,.018,.974,honey,'bronze');
    block(0,-.068,1.34+sign*.484,.96,.018,.015,honey,'bronze');
    for (const k of [-1,1]) {
      const a=sign*.531,h=1.34+k*.532;
      line([[a,-.093,h,.041],[a,-.109,h,.039],[a,-.121,h,.012]],honey,'bronze',8);
      line([[sign*.479,-.079,1.34+k*.343,.009],[sign*.34,-.079,1.34+k*.476,.009]],honey,'bronze',6);
    }
  }
}

// The outside of each narrow throat is visible from the walk. Dress the
// return without narrowing its original opening or extending past the rail.
export function lanternFrames(kit: OakKit,room: OakRoom) {
  const [w,e,s,n]=room.bounds, x=(w+e)/2;
  const {block,line}=worktop(kit,x,(s+n)/2,room.base);
  for(const side of [-1,1]) {
    line([[side*.994,0,2.159,.051],[side*.922,0,2.378,.048],[side*.777,0,2.604,.042],
      [side*.567,0,2.741,.04],[side*.374,0,2.824,.031]],walnut,'joinery',10);
    for(const h of [1.129,2.117]) {
      block(side*.998,0,h,.122,.123,.106,iron,'bronze');
      block(side*.998,0,h+.019,.127,.127,.022,brass,'bronze');
    }
  }
  for(const direction of [-1,1]) {
    const b=direction*((n-s)/2-.047);
    block(0,b,2.355,1.691,.091,.15,walnut);
    block(0,b,2.446,1.765,.126,.038,oak);
    for(const sign of [-1,1]) {
      const a=sign*.672;
      block(a,b,1.14,.134,.089,2.28,walnut);
      block(a,b-.046*direction,1.133,.083,.019,2.219,oak);
      for(const h of [.269,2.197]) block(a,b,h,.146,.106,.067,iron,'bronze');
      line([[a,b,2.353,.031],[a,b-.054*direction,2.353,.024],[a,b-.07*direction,2.353,.001]],honey,'bronze',10);
    }
  }
}
