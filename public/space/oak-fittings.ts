import type {OakKit} from './oak-kit.ts';
import {sheet, tube} from './geometry.ts';
import {stream} from './scene/noise.ts';

import {oak, walnut, recess, porcelain, celadon, ink, honey, clay, jade, curve, worktop, upholsteredPad, lookoutScope} from './oak-joinery.ts';
import {fernTrough, lanternPost, longcaseClock} from './oak-old-walks.ts';

// The same builders serve the lower rooms and the footprint checks.
export const forkFurniture = {
  books:libraryCase, armchair:readingChair, tea:teaTable, counter:kitchenDresser,
  workbench:shipwrightBench, scope:lookoutScope, display:boatDisplay, bench:porchSeat,
  ferns:fernTrough, lantern:lanternPost, antique:longcaseClock,
};

// Bake a soft contact into the support itself. A second surface for the
// shadow would compete with the cloth or countertop when viewed edge on.
function contacts(stops: readonly (readonly number[])[]) {
  return ([x,y]: readonly number[]): [number, number, number] => {
    let value=1;
    for (const [a,b,r] of stops) {
      const d=((x-a)**2+(y-b)**2)/(r*r);
      value*=1-.75*Math.exp(-d);
    }
    return [value,value,value];
  };
}

function teaTable(kit: OakKit,[x,y,w,d]: readonly number[],z: number) {
  const {block,line,turn,knob} = worktop(kit,x,y,z);
  const leg = [[0,.048],[.025,.056],[.058,.04],[.11,.031],[.16,.047],
    [.22,.039],[.395,.026],[.46,.055],[.5,.046],[.535,.064],[.68,.059]];
  for (const a of [-.51,.51]) {
    for (const b of [-.31,.31]) {
      turn(a,b,0,leg,oak,'joinery',12);
      turn(a,b,0,[[.504,.051],[.518,.058]],honey,'bronze',12);
    }
    block(a,0,.17,.051,.62,.06,walnut);
  }
  block(0,0,.17,1.02,.044,.044,oak);
  block(0,0,.614,w-.26,d-.2,.12,walnut);
  for (const side of [-1,1]) {
    line(curve(16,t=>[t-.5,.33*side,.549+.044*Math.sin(Math.PI*t),.014]),oak,'joinery');
  }
  block(0,0,.671,w-.12,d-.085,.039,walnut);
  block(0,0,.707,w-.09,d-.078,.046,oak);
  for (const b of [-.386,.386]) line([[-.59,b,.705,.017],[.59,b,.705,.017]],oak,'joinery');

  // Run the cloth down both ends. The stripes follow the very same folds.
  const shade = contacts([[x,y,.14],[x-.385,y-.044,.11],[x+.385,y+.044,.11]]);
  const cloth = (s: number,t: number) => {
    const a = 2*s-1, hanging = Math.max(0,Math.abs(a)-.75)*4;
    const fold = Math.sin(6*Math.PI*t+.5)*hanging;
    return [x+Math.sign(a)*(Math.min(.613,Math.abs(a)*.818)+.014*hanging+.009*fold),
      y+.43*(t-.5),z+.741-.202*hanging+.009*fold];
  };
  const drape = (a: number,b: number,lift: number,c: readonly number[]) => {
    const layer = (s: number,t: number) => {
      const p = cloth(s,a+(b-a)*t);
      p[0]+=Math.sign(s-.5)*lift*Math.max(0,Math.abs(2*s-1)-.75)*4;
      p[2]+=lift;
      return p;
    };
    kit.lit(sheet(kit.THREE,layer,{ns:32,nt:lift?1:16,colour:shade}),c,'linen');
  };
  drape(0,1,0,ink);
  for (const edge of [.053,.101,.88,.928]) drape(edge,edge+.019,.003,porcelain);
  for (const s of [0,1]) for (let i=0;i<19;i++) {
    const [u,v,h] = cloth(s,(i+.5)/19);
    kit.rod([[u,v,h+.003,.005],[u,v,h-.037-.006*Math.cos(i*3),.003]],porcelain,'linen',5);
  }

  // The two cups sit at slightly different depths on their saucers.
  for (const side of [-1,1]) {
    const a=.385*side, b=.044*side, enamel=side>0 ? celadon : porcelain;
    turn(a,b,.741,[[0,.054],[.006,.076],[.018,.119],[.025,.121],[.03,.115],
      [.015,.068],[.014,0]],porcelain);
    turn(a,b,.755,[[0,.043],[.01,.043],[.016,.037],[.032,.056],[.067,.074],
      [.103,.079],[.107,.072],[.065,.066],[.023,.038],[.02,0]],enamel);
    turn(a,b,.755,[[.098,.079],[.105,.08],[.109,.072]],honey,'bronze');
    turn(a,b,.755,[[.087,.074],[.087,0]],[.128,.036,.012]);
    line(curve(12,t=>[a+side*(.056+.059*Math.sin(Math.PI*t)+.017*(1-t)),
      b,.817+.033*Math.cos(Math.PI*t),.009]),enamel);
  }

  const pot = (profile: readonly (readonly number[])[],c: readonly number[]) => turn(0,0,.741,profile,c,'glaze',24);
  pot([[0,.078],[.013,.084],[.02,.077],[.043,.114],[.09,.145],[.143,.15],
    [.191,.135],[.225,.097],[.234,.092],[.245,.104],[.25,0]],jade);
  pot([[.244,.104],[.254,.109],[.273,.08],[.285,.036],[.285,0]],celadon);
  pot([[.229,.096],[.238,.099]],honey);
  pot([[.036,.105],[.047,.12]],honey);
  knob(0,0,1.024,.026);
  line(curve(16,t=>[.11+.132*Math.sin(Math.PI*t),0,.885+.083*Math.cos(Math.PI*t),.016]),jade);
  line([[-.095,0,.826,.063],[-.162,0,.868,.049],[-.186,0,.928,.031],
    [-.22,0,.974,.023],[-.261,0,.994,.027]],celadon,'glaze',14);
  line([[-.248,0,.988,.021],[-.259,0,.993,.001]],recess,'glaze',14);
}

// Between the posts on the south wall, a pressed tea branch in a shallow
// arch. It sits behind the table, entirely within the wall trim depth.
export function teaPanel({THREE,box,lit,rod}: Pick<OakKit, 'THREE' | 'box' | 'lit' | 'rod'>,[w,e,s]: readonly number[],base: number) {
  const x=(w+e)/2;
  const rail=(h: number,width: number,depth: number,thick: number,c: readonly number[])=>box(x,s+.046,base+h,width,depth,thick,c);
  rail(.56,e-w-.22,.048,.77,oak);
  rail(.947,e-w-.19,.072,.081,walnut);
  rail(.991,e-w-.23,.081,.018,honey);
  for (let i=-6;i<=6;i++) box(x+i*.36,s+.074,base+.582,.029,.019,.66,walnut);

  const arch = (t: number,r: number,h: number) => [x-r*Math.cos(t*Math.PI),s+h,base+1.76+r*Math.sin(t*Math.PI)];
  box(x,s+.047,base+1.39,1.29,.032,.74,ink,'linen');
  lit(sheet(THREE,(u,v)=>arch(1-u,.645*v,.063),{ns:28,outward:[0,1,0]}),ink,'linen');
  for (const [r,thick,c] of [[.654,.042,walnut],[.603,.012,honey]] as const) {
    rod(curve(28,t=>[...arch(t,r,.079),thick]),c);
    for (const a of [-r,r]) rod([[x+a,s+.079,base+.98,thick],[x+a,s+.079,base+1.76,thick]],c);
  }
  const twig=(a: number,h: number,u: number,k: number,r: number)=>rod([[x+a,s+.084,base+h,r],[x+u,s+.084,base+k,r*.6]],honey,'linen',6);
  for (const [dx,dz] of [[-.42,.62],[.135,1.03],[.47,.51]]) {
    const at=(t: number): [number,number]=>[-.04+dx*t,1.12+dz*t];
    twig(...at(0),...at(1),.009);
    for (let i=0;i<7;i++) {
      const [a,h]=at(.22+.107*i), side=i%2?1:-1;
      const u=.134*(dx+side*dz),v=.151*(dz-side*dx);
      lit(sheet(THREE,(t,b)=>{
        const bow=(b-.5)*.57*Math.sin(Math.PI*t);
        return [x+a+t*u+v*bow,s+.088+.004*t,base+h+t*v-u*bow];
      },{ns:6,outward:[0,1,0]}),i%3?celadon:porcelain,'linen');
    }
    const [a,h]=at(1);
    for(let i=0;i<5;i++) {
      const t=i*Math.PI*.4;
      rod([[x+a,s+.098,base+h,.009],[x+a+.041*Math.sin(t),s+.10,base+h+.041*Math.cos(t),.024],
        [x+a+.062*Math.sin(t),s+.098,base+h+.062*Math.cos(t),.002]],porcelain,'linen',7);
    }
    rod([[x+a,s+.094,base+h,.02],[x+a,s+.12,base+h,.001]],honey,'linen');
  }
}

// The dresser faces east. Its shallow upper shelves leave room to work
// along the front of the counter. The back clears the central wall post.
function kitchenDresser(kit: OakKit,[x,y,w,d]: readonly number[],z: number) {
  const {block,line,turn,knob} = worktop(kit,x,y,z);
  block(0,0,.067,w-.16,d-.13,.134,walnut);
  block(-.006,0,.458,w-.12,d-.077,.674,recess);
  for (let i=-2;i<=2;i++) {
    const b=i*.51;
    block(.202,b,.395,.046,.493,.474,jade);
    block(.23,b,.395,.015,.395,.373,[.126,.265,.176]);
    block(.215,b,.709,.038,.49,.115,oak);
    line([[.229,b-.092,.713,.013],[.256,b-.07,.69,.011],[.256,b+.07,.69,.011],
      [.229,b+.092,.713,.013]],honey,'bronze');
    const a=b+(i<0?.17:-.17);
    line([[.231,a,.537,.015],[.249,a,.537,.024],[.261,a,.537,.02],[.269,a,.537,.001]],honey,'bronze',12);
  }
  block(.028,0,.797,w-.095,d-.036,.041,walnut);
  const top = new kit.THREE.BoxGeometry(w-.068,.046,d,10,1,54);
  const shade = contacts([[.006,-.95,.149],[.071,-.72,.084],[.058,-.36,.193],[.069,.263,.16],[.063,.831,.136]]);
  const {position,uv}=top.attributes;
  const colours=new kit.THREE.BufferAttribute(new Float32Array(position.count*3).fill(1),3);
  for (let i=0;i<position.count;i++) {
    const a=position.getX(i)+.034, b=-position.getZ(i);
    if (position.getY(i)>0) colours.setXYZ(i,...shade([a,b]));
    uv.setXY(i,a+position.getY(i),b);
  }
  top.setAttribute('color',colours);
  top.translate(x+.034,z+.84,-y);
  kit.lit(top,oak);
  block(-.179,0,1.499,.044,d-.20,1.27,jade);
  for (let j=-7;j<=7;j++) block(-.155,j*.159,1.5,.009,.008,1.251,recess);
  for (const b of [-1.256,1.256]) {
    block(-.025,b,1.489,.335,.067,1.252,walnut);
    for (const h of [1.367,1.795]) {
      const bracket=(t: number)=>[-.165+.309*(1-Math.cos(t)),b*.929,h-.247+.242*Math.sin(t),.023];
      line(curve(9,t=>bracket(t*Math.PI/2)),oak,'joinery');
    }
  }
  for(const h of [1.403,1.831]) {
    block(-.02,0,h-.024,.288,2.446,.048,oak);
    block(.127,0,h-.036,.025,2.443,.017,walnut);
  }
  block(-.008,0,2.152,.361,2.61,.076,walnut);
  block(-.008,0,2.198,.396,2.679,.028,oak);
  line(curve(24,t=>[.134,2.47*(t-.5),1.925+.19*Math.sin(Math.PI*t)**.65,.033]),oak,'joinery');

  // The dark blue stripe on the storage jars matches the Tea Room runner.
  function jar(a: number,b: number,h: number,size: number,colour: readonly number[]) {
    const part=(shape: readonly (readonly number[])[],c: readonly number[])=>turn(a,b,h,shape.map(([k,r])=>[k*size,r*size]),c);
    part([[0,.084],[.02,.102],[.185,.11],[.216,.10],[.238,.077],[.25,.079],[.251,0]],colour);
    for(const k of [.046,.164]) part([[k,.111],[k+.013,.111]],colour===porcelain?ink:porcelain);
    part([[.247,.088],[.263,.088],[.279,.034],[.281,0]],walnut);
    knob(a,b,h+size*.279,.022*size);
  }
  for (const [i,b] of [-.985,-.68,-.37,.59,.915].entries())
    jar(-.023,b,1.403,[.99,.85,1,.76,.92][i],i%2?clay:porcelain);
  for (const [b,r,c] of [[-.84,.112,celadon],[-.49,.135,porcelain],[.1,.118,clay],[.68,.134,celadon]] as const) {
    turn(-.016,b,1.831,[[0,.061],[.029,.083],[.102,r],[.121,r],[.122,r-.013],[.043,.061],[.033,0]],c);
  }
  for (let i=0;i<4;i++) {
    const b=-.096+.141*i;
    const glaze=i%2?celadon:porcelain;
    turn(-.034,b,1.403,[[0,.049],[.014,.059],[.08,.066],[.083,.058],[.01,0]],glaze,'glaze',12);
    line(curve(9,t=>[.024+.035*Math.sin(t*Math.PI),b,1.443+.025*Math.cos(t*Math.PI),.007]),glaze);
  }

  // A shallow flared bowl with orchard fruit and a few stems.
  turn(.058,-.36,.863,[[0,.093],[.024,.092],[.076,.163],[.15,.193],[.158,.186],
    [.083,.152],[.032,.071],[.032,0]],celadon,'glaze',24);
  turn(.058,-.36,.863,[[.137,.19],[.15,.195]],porcelain,'glaze',24);
  for (const [a,b,h,c] of [[0,-.435,.988,clay],[.117,-.407,.997,honey],[.058,-.29,.991,clay],[.018,-.352,1.077,honey]] as const) {
    turn(a,b,h,[[-.062,0],[-.041,.044],[0,.058],[.034,.056],[.055,.03],[.049,0]],c,'glaze',12);
    line([[a,b,h+.044,.005],[a+.016,b,h+.081,.003]],walnut,'joinery',5);
  }
  jar(.006,-.95,.863,1.22,porcelain);
  jar(.071,-.72,.863,.69,clay);
  for (let i=0;i<4;i++) turn(.069,.263,.863+i*.022,
    [[0,.084],[.009,.122],[.034,.164],[.04,.16],[.023,.109],[.019,0]],i%2?ink:porcelain);
  turn(.063,.831,.863,[[0,.096],[.053,.122],[.117,.119],[.176,.052],[.203,.049],
    [.216,.064],[.223,.048],[.19,.04]],clay);
  for (let i=-2;i<=2;i++) {
    const b=.831+.124*i, h=1.246+.045*Math.cos(i*2);
    line([[.063,.831,1.03,.005],[.09,.831+.018*i,1.126,.005],[.16,b,h,.002]],jade);
    for (let j=1;j<=4;j++) {
      const t=j*.207, v=.831+i*(.018+.106*t), k=1.126+t*(h-1.126), side=j%2?1:-1;
      line([[.09+.07*t,v,k,.003],[.135+.06*t,v+side*.05,k+.03,.021],[.21,v+side*.102,k+.069,.001]],
        j%3 ? [.125,.32,.089] : [.43,.56,.138],'glaze',6);
    }
  }
}

// One library in two orientations. The lower shelves face south, the upper
// pair east. Distances along a shelf run left to right as the reader sees it.
const bindings = [jade, [.34,.065,.029], ink, [.46,.235,.082], [.195,.264,.113],
  [.19,.05,.058], [.105,.207,.26], [.33,.153,.069]];
const pages = [.85,.624,.365];
function laidBook(block: ReturnType<typeof worktop>['block'],a: number,b: number,h: number,width: number,depth: number,thickness: number,cover: readonly number[]) {
  const board=.009;
  for (const level of [h+board/2,h+thickness-board/2])
    block(a,b,level,width,depth,board,cover,'paper');
  block(a,b,h+thickness/2,width-.017,depth-.012,thickness-2*board,pages,'paper');
}

export function libraryCase({THREE,box,rod,lit}: Pick<OakKit, 'THREE' | 'box' | 'rod' | 'lit'>,[x,y,w,d]: readonly number[],z: number,upper=false) {
  const width=upper?d:w, depth=upper?w:d, front=depth/2, height=upper?2.28:2.1;
  const point=(a: number,b: number,h: number): [number, number, number] =>upper?[x+b,y+a,z+h]:[x+a,y-b,z+h];
  const block=(a: number,b: number,h: number,l: number,m: number,n: number,c: readonly number[],name?: string)=>box(...point(a,b,h),upper?m:l,upper?l:m,n,c,name);
  const side=.08, back=.07, bays=upper?2:1, span=(width-(bays+1)*side)/bays;
  // Build the shared grid of bindings directly, avoiding a separate sheet
  // and normal calculation per book. Raised bands are part of the spine.
  const vertices: number[]=[], colours: number[]=[], indices: number[]=[];
  const levels=[0,.036,.12,.142,.164,.5,.837,.858,.879,.965,1];
  const wear=[.36,.86,1.12,.92,.42];
  function spine(u: number,f: number,base: number,l: number,t: number,cover: readonly number[],style: number) {
    for (let row=0;row<levels.length;row++) {
      const band=row===3||row===7, end=row===0||row===levels.length-1;
      const c=band&&style<.72?honey:cover;
      for (let j=0;j<5;j++) {
        const s=j/4-.5, shade=wear[j]*(end?.55:1);
        const bow=end ? -.002 : .011-s*s*.048+(band?.002:0);
        const [a,b,h]=point(u+l*s,f+bow,base+levels[row]*t);
        const i=vertices.length/3;
        vertices.push(a,h,-b);
        colours.push(c[0]*shade,c[1]*shade,c[2]*shade);
        if (j && row) indices.push(i-6,i-5,i,i-6,i,i-1);
      }
    }
    if (style<.39) {
      block(u,f+.009,base+t*.654,l*.65,.007,.048,recess,'paper');
      block(u,f+.014,base+t*.654,l*.45,.003,.006,pages,'paper');
    } else if (style<.68) {
      for(const k of [.6,.67]) block(u,f+.011,base+k*t,l*.49,.004,.005,honey,'paper');
    }
  }
  // Carry the top across the bays. All other edges butt into their supports.
  block(0,-front+back/2,(height-.08)/2,width,back,height-.08,recess);
  for (let i=0;i<=bays;i++) {
    const u=-width/2+side/2+i*(span+side);
    block(u,(back-.02)/2,(height-.08)/2,side,depth-back-.02,height-.08,walnut);
    block(u,front-.02,height/2,.046,.024,height-.22,oak);
    for(const h of [.18,height-.185]) rod([[...point(u,front-.012,h),.011],
      [...point(u,front-.004,h),.004],[...point(u,front-.001,h),.001]],honey,'paper');
  }
  block(0,0,height-.058,width-.024,depth-.03,.044,walnut);
  block(0,0,height-.018,width,depth,.036,oak);
  block(0,front-.011,height-.055,width-.044,.009,.009,honey);
  for(let bay=0;bay<bays;bay++) {
    const mid=(bay-(bays-1)/2)*(span+side);
    block(mid,.012,.046,span,depth-.124,.092,walnut);
    for (let row=0;row<5;row++) {
      const h=.092+row*(upper?.418:.381), surface=h+.052;
      block(mid,(back-.038)/2,h+.026,span,depth-back-.038,.052,oak);
      block(mid,front-.033,h+.016,span-.002,.01,.022,walnut);
      const random=stream(4401+bay+2*bays,row);
      const stack=(row+bay*2)%3===1 || row===3;
      const left=stack && (row+bay)%2===0;
      if (stack) {
        const a=mid+(left?-1:1)*(span/2-.211);
        let level=surface;
        for(let i=0;i<3;i++) {
          const t=.056+.032*random();
          laidBook(block,a+.023*Math.sin(3*i+row),.014,level,.344-i*.026,.297,t,bindings[(row+2*i)%bindings.length]);
          level+=t;
        }
      }
      // Runs of companion volumes share a binding, with slight variation
      // in wear, depth and page colour. Leave a little air at each end.
      let start=mid-span/2+(left?.419:.013);
      const end=mid+span/2-(stack&&!left?.419:.013);
      while(end-start>.065) {
        const count=1+Math.floor(random()*4), colour=bindings[Math.floor(random()*bindings.length)];
        const size=.068+.066*random(), tall=.198+.112*random(), style=random();
        for (let i=0;i<count && end-start>.065;i++) {
          const l=Math.min(end-start,size+random()*.012), u=start+l/2;
          const f=front-.066-.039*random(), t=tall+.008*random();
          const cover=colour.map(c=>c*(.83+.24*random()));
          block(u,f-.149,surface+t/2,l,.298,t,cover,'paper');
          block(u,f-.15,surface+t+.002,l-.014,.267,.004,pages,'paper');
          spine(u,f,surface,l,t,cover,style);
          start+=l+.005;
        }
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(2*vertices.length/3),2));
  g.setIndex(indices);
  g.computeVertexNormals();
  lit(g,null,'paper');
}

function readingChair(kit: OakKit,[x,y,w,d]: readonly number[],z: number) {
  const {block,turn,line}=worktop(kit,x,y,z);
  const leather=[.383,.083,.044], thread=[.94,.53,.196];
  const frame=d/2-.077;
  block(0,0,.359,w-.098,d-.084,.11,walnut);
  block(0,0,.412,w-.072,d-.064,.032,oak);
  for (const sign of [-1,1]) {
    const b=frame*sign;
    for (const a of [-.31,.304]) turn(a,b,0,[[0,.043],[.035,.056],[.069,.036],[.189,.026],
      [.216,.048],[.26,.052],[.29,.036],[.34,.054]],oak,'joinery',10);
    turn(.287,b,.427,[[0,.043],[.074,.03],[.125,.043],[.17,.027],[.237,.044],[.266,.054]],oak,'joinery',12);
    line([[-.28,b,.392,.051],[-.31,b,.737,.052],[-.347,b,1.115,.048],
      [-.35,b,1.158,.064],[-.35,b,1.201,.034],[-.35,b,1.23,.001]],oak,'joinery',12);
    line([[-.31,b,.719,.061],[-.108,b,.701,.055],[.136,b,.713,.059],
      [.27,b,.735,.071],[.338,b,.716,.076],[.362,b,.679,.052],
      [.348,b,.644,.04],[.311,b,.642,.008]],oak,'joinery',12);
    line([[.32,b,.715,.032],[.389,b,.715,.035],[.399,b,.715,.025],[.403,b,.715,.002]],walnut,'joinery');
    line([[.388,b,.715,.019],[.402,b,.715,.016],[.408,b,.715,.001]],thread,'linen');
  }
  const crest=(t: number)=>1.107+.122*Math.sin(t*Math.PI)**2;
  for(const [offset,r,c] of [[0,.054,walnut],[.043,.017,oak],[-.034,.012,thread]] as const)
    line(curve(28,t=>[-.341,(2*t-1)*frame,crest(t)+offset,r]),c,'joinery',10);
  upholsteredPad(kit,(u,v,h)=>[x+.048+.344*u,y+.371*v,z+.463+h],[0,0,1],.095,leather,thread);
  upholsteredPad(kit,(u,v,h)=>[x-.271-.042*v+h,y+.372*u,z+.796+.348*v+.055*(1-u*u)*v],
    [1,0,0],.088,leather,thread,[[-.5,.5],[0,.5],[.5,.5],[-.25,0],[.25,0]]);
  // A green bolster settles into the crease between seat and back.
  upholsteredPad(kit,(u,v,h)=>[x-.094-.061*v+h,y+.254*u,z+.664+.131*v+.019*u],
    [1,0,.4],.082,jade,pages,[[0,0]]);
}

// Open correspondence on a leather writing surface. Each stroke follows
// the paper curl, including at the lifted front corner.
export function writingDesk(kit: OakKit,[x,y,w,d]: readonly number[],z: number) {
  const {block,turn,line}=worktop(kit,x,y,z);
  for (const a of [-.885,.885]) {
    for (const b of [-.277,.277]) turn(a,b,0,[[0,.052],[.044,.063],[.098,.037],[.169,.052],
      [.227,.036],[.414,.029],[.501,.051],[.546,.043],[.572,.068],[.71,.062]],oak,'joinery',12);
    block(a,0,.175,.058,.554,.052,walnut);
  }
  block(0,0,.175,1.77,.046,.044,walnut);
  block(0,0,.621,w-.14,d-.156,.147,walnut);
  for(const a of [-.59,0,.59]) {
    block(a,-.33,.622,.559,.034,.107,oak);
    block(a,-.35,.622,.48,.014,.076,walnut);
    line([[a-.093,-.354,.646,.018],[a-.069,-.38,.613,.013],[a,-.381,.597,.012],
      [a+.069,-.38,.613,.013],[a+.093,-.354,.646,.018]],honey,'bronze');
  }
  block(0,0,.704,w-.065,d-.046,.042,walnut);
  block(0,0,.747,w,d,.046,oak);
  block(0,0,.777,1.067,.658,.014,jade,'linen');
  for(const a of [-.5,.5]) block(a,0,.785,.006,.603,.002,honey,'linen');
  for(const b of [-.301,.301]) block(0,b,.785,.99,.006,.002,honey,'linen');
  for(let i=0;i<3;i++) laidBook(block,-.746,.065,.77+i*.078,.338-i*.017,.425-i*.019,.078,bindings[2*i]);

  const leaf=(a: number,b: number,lift=0)=>[x+a+.063*b,y+b-.063*a,z+.807+lift+.054*((a+.432)/.864)**7*((.26-b)/.52)**5];
  block(-.016,.011,.794,.891,.546,.019,pages,'paper');
  kit.lit(sheet(kit.THREE,(s,t)=>leaf((s-.5)*.864,(t-.5)*.52),{ns:14,nt:10}),porcelain,'paper');
  const scribble=(a: number,b: number,l: number,c: readonly number[])=>kit.rod(curve(6,t=>[...leaf(a+l*t,b+.002*Math.sin(11*t+a*20),.003),.0035]),c,'paper',5);
  const random=stream(15,1);
  for (let j=0;j<8;j++) {
    const b=.184-j*.046;
    for(let a=-.354+(j%4===0?.065:0);a<(j%4===3?.042:.235);) {
      const length=.026+.069*random();
      scribble(a,b,length,j===0?clay:ink);
      a+=length+.012+.013*random();
    }
  }
  turn(.264,-.166,.809,[[0,.051],[.009,.056],[.017,.049],[.014,.032],[.014,0]],bindings[1],'glaze');
  line([[.24,-.168,.823,.005],[.269,-.154,.827,.006],[.289,-.177,.825,.003]],honey,'paper');

  turn(.704,.128,.77,[[0,.092],[.017,.101],[.099,.093],[.136,.062],[.152,.056],
    [.163,.074],[.18,.074],[.183,.052],[.156,.046],[.147,0]],ink);
  turn(.704,.128,.77,[[.159,.072],[.164,.076],[.175,.076]],honey,'bronze');
  const spine=(t: number)=>[x+.69+.238*t+.043*Math.sin(t*Math.PI),y+.12+.127*t,z+.914+.553*t];
  line(curve(16,t=>{
    const [a,b,h]=spine(t);
    return [a-x,b-y,h-z,.009-.006*t];
  }),pages,'paper',6);
  for (const sign of [-1,1]) {
    const vane=(s: number,t: number)=>{
      const r=.218+t*(.782-.067*s*sign)-.07*s;
      const [a,b,h]=spine(r);
      const flare=.07*s*sign*Math.sin(t*Math.PI)**.71;
      return [a+flare,b+.24*flare-.023*s,h-.46*flare];
    };
    kit.lit(sheet(kit.THREE,vane,{ns:3,nt:22,outward:[0,-1,0]}),sign>0?porcelain:pages,'linen');
  }
}

// Fit two framed lake studies between the Scriptorium wall posts. The
// horizon crosses the timber in the middle. All the coloured paper cuts
// sit behind the frame lip and share the desk's untextured paper batch.
export function lakeStudies({THREE,box,rod,lit}: Pick<OakKit, 'THREE' | 'box' | 'rod' | 'lit'>,[west,east,,north]: readonly number[],base: number) {
  const outward=[0,-1,0], width=1.09, height=.77;
  for(const side of [-1,1]) {
    const x=(west+east)/2+side*.75;
    const p=(s: number,h: number,depth: number)=>[x+(s-.5)*width,north-depth,base+1.294+h*height];
    const block=(a: number,h: number,b: number,w: number,d: number,t: number,c: readonly number[])=>box(x+a,north-b,base+1.294+h,w,d,t,c);
    block(0,height/2,.031,1.19,.03,.87,walnut);
    for(const sign of [-1,1]){
      block(sign*.574,height/2,.064,.065,.05,.898,oak);
      block(0,height/2+sign*.418,.064,1.083,.05,.062,oak);
      block(sign*.542,height/2,.085,.014,.018,.788,honey);
      block(0,height/2+sign*.389,.085,1.07,.018,.013,honey);
      rod([[x,north-.05,base+2.361,.004],[x+sign*.452,north-.054,base+2.101,.005]],walnut);
    }
    rod([[x,north-.043,base+2.361,.021],[x,north-.074,base+2.361,.003]],honey,'paper');
    const layer=(depth: number,bottom: number,top: (u: number) => number,tint: readonly number[],count=32)=>{
      const g=sheet(THREE,(s,t)=>p(s,bottom+(top(s)-bottom)*t,depth),{ns:count,outward});
      lit(g,tint,'paper');
    };
    layer(.05,0,()=>1,[1,.684,.35],1);
    if(side<0) lit(sheet(THREE,(s,t)=>p(.583+.088*t*Math.cos(2*Math.PI*s),
      .713-.125*t*Math.sin(2*Math.PI*s),.053),{ns:28,outward}),[1.56,1.32,.766],'paper');
    for(const [i,c] of [[0,[.58,.302,.193]],[1,[.32,.244,.183]],[2,[.077,.186,.16]]] as const) {
      layer(.056+i*.003,0,s=>{
        const q=s+side*.692;
        return .475-.083*i+.18*Math.abs(q)**1.6+.048*Math.sin(10*q+3*i)+
          .036*Math.sin(19*q+i)+.024*Math.sin(39*q+2*i);
      },c);
    }
    layer(.065,0,()=>.292,[.26,.464,.456],1);
    for(let i=0;i<12;i++) {
      const u=side<0?.582+.06*Math.sin(4*i):.5+.386*Math.cos(3*i);
      const span=.033+.045*Math.sin(i)**2;
      const h=.047+.02*i;
      rod([[...p(u-span,h,.07),.001],[...p(u,h,.07),.004],[...p(u+span,h,.07),.001]],
        side<0?porcelain:[.46,.636,.579],'paper',5);
    }
    // A dark headland and the nearer firs frame the open centre.
    const shore=(s: number)=>.034+.224*(side<0?1-s:s)**2;
    layer(.074,0,shore,[.045,.103,.092]);
    for(let i=0;i<8;i++) {
      const u=.063+.053*i, a=side<0?u:1-u;
      const h=shore(a)-.026, size=(.42+.15*Math.sin(4*i))*(1-1.9*u);
      const fir=sheet(THREE,(s,t)=>p(a+(s-.5)*.218*size*(1-t),h+size*t,.076+.001*i),{outward});
      lit(fir,[.037,.079,.065],'paper');
    }
  }
}

// The nook is a dead end. Wrap its three solid walls, stopping short of
// the returns so the edge of the corridor remains light on the way back.
export function nookPanels({box}: Pick<OakKit, 'box'>,[west,east,south,north]: readonly number[],base: number) {
  for (const y of [south+.067,north-.067])
    box(west+.067,y,base+.638,.122,.122,.772,walnut);
  for(const side of [0,1,-1]) {
    const length=(side?east-west:north-south)-.252;
    const panel=(a: number,b: number,h: number,w: number,d: number,t: number,c: readonly number[])=>side?
      box((west+east)/2+a,(side>0?north:south)-side*b,base+h,w,d,t,c):
      box(west+b,(south+north)/2+a,base+h,d,w,t,c);
    panel(0,.036,.597,length,.035,.712,[.405,.201,.109]);
    panel(0,.056,.949,length+.034,.056,.075,walnut);
    panel(0,.055,1.002,length+.038,.085,.035,oak);
    panel(0,.081,.917,length+.01,.016,.014,honey);
    for(let i=-3;i<=3;i++) if(i) panel(i*.413,.058,.592,.048,.024,.663,walnut);
  }
}

// Clinker-built models share a keel line. The open boat on the stocks
// still needs the upper planks on its near side.
function modelHull({THREE,lit,rod}: Pick<OakKit, 'THREE' | 'lit' | 'rod'>,x: number,y: number,z: number,length: number,paint: readonly number[],building=false) {
  const plank=(s: number,t: number,side: number,inset=0)=>{
    const u=2*s-1, bow=1-u*u;
    const beam=(.16-inset)*Math.sin(t*1.4)*bow**.72;
    return [x+length*u*(.44+.06*t),y+side*length*beam,z+length*(.102*u*u+.158*t+.024*t*u*u)];
  };
  const strake=(point: (u: number) => number[],r: number,c: readonly number[],name?: string)=>rod(curve(24,s=>[...point(s),r*length]),c,name);
  strake(s=>plank(s,0,1),.014,walnut);
  for(const side of [-1,1]) {
    const open=building&&side<0;
    const skin=(lo: number,hi: number,inset: number,c: readonly number[])=>{
      const g=sheet(THREE,(s,t)=>plank(s,lo+(hi-lo)*t,side,inset),
        {ns:24,nt:5,outward:[0,inset?-side:side,0]});
      lit(g,c,'paper');
    };
    skin(0,open?.34:.84,0,paint);
    skin(.014,open?.34:1,.012,oak);
    if (!open) skin(.84,1,0,porcelain);
    strake(s=>plank(s,open?.34:.84,side),.006,honey,'bronze');
    strake(s=>plank(s,1,side),.014,walnut);
    strake(s=>plank(s,1.05,side),.009,pages,'paper');
    if (building) for(let i=1;i<10;i++) {
      const points=curve(8,t=>[...plank(i/10,t,side,.013),length*.011]);
      rod(points,oak);
    }
  }
}

function shipwrightBench(kit: OakKit,[x,y,w,d]: readonly number[],z: number) {
  const {block,line,turn}=worktop(kit,x,y,z);
  const blue=[.035,.124,.164];
  // Frame and inset tool drawers.
  for (const a of [-.68,.68]) for (const b of [-.286,.286]) {
    block(a,b,.391,.111,.113,.782,walnut);
    block(a,b,.114,.119,.122,.053,oak);
    block(a,b,.149,.121,.124,.013,honey,'bronze');
  }
  block(0,0,.461,w-.193,d-.194,.562,walnut);
  for (const a of [-.398,0,.398]) for (const h of [.333,.591]) {
    block(a,-.31,h,.381,.048,.232,oak);
    block(a,-.338,h,.333,.012,.175,[.402,.185,.085]);
    block(a,-.348,h,.146,.009,.062,walnut);
    line([[a-.061,-.349,h+.014,.013],[a-.05,-.372,h-.008,.011],
      [a+.05,-.372,h-.008,.011],[a+.061,-.349,h+.014,.013]],honey,'bronze');
  }
  block(0,0,.754,w-.072,d-.056,.053,walnut);
  block(0,0,.819,w,d,.078,oak);

  // A sail plan chalked on the board directly above the unfinished boat.
  block(0,.311,1.439,1.394,.072,1.162,walnut);
  block(0,.271,1.52,1.31,.021,.908,blue,'paper');
  for (const sign of [-1,1]) {
    block(sign*.674,.268,1.522,.051,.049,.989,oak);
    block(0,.252,1.52+sign*.474,1.304,.052,.05,oak);
    for(const h of [1.104,1.935])
      line([[sign*.62,.262,h,.016],[sign*.62,.246,h,.002]],honey,'bronze');
  }
  const chalk=(pts: readonly (readonly number[])[],c=pages,r=.004)=>line(pts.map(([u,v])=>[u,.256,v,r]),c,'paper',6);
  const rule=[.24,.433,.413];
  for(let i=-5;i<=5;i++) {
    chalk([[i*.1,1.156],[i*.1,1.39]],rule,.002);
    chalk([[i*.1,1.202+.02*i*i/25],[i*.1,1.273+.06*i*i/25]],pages,.003);
  }
  chalk([[-.59,1.206],[.59,1.206]],rule,.002);
  for (const t of [0,1]) chalk(curve(18,s=>[(s-.5)*(1+.128*t),1.199+t*.074+(.09+.15*t)*(s-.5)**2]));
  for (const sign of [-1,1]) {
    chalk([[.5*sign,1.222],[.564*sign,1.333]]);
    const near=.062+.026*sign;
    const sail=[[near,1.344],[near,1.803],[sign*.465,1.371]];
    for(let i=0;i<3;i++) chalk([sail[i],sail[(i+1)%3]],sign<0?porcelain:honey);
  }
  chalk([[.062,1.883],[.062,1.28]]);
  chalk([[.063,1.882],[.206,1.846]],clay,.007);
  chalk([[.206,1.846],[.065,1.811]],clay,.007);
  // Low tray with a pair of cradles under the keel.
  block(-.084,-.04,.881,1.224,.524,.046,walnut);
  for(const sign of [-1,1]) {
    block(-.084,-.04+sign*.251,.924,1.22,.021,.04,oak);
    block(-.084+.6*sign,-.04,.924,.022,.48,.04,oak);
    block(-.084+.28*sign,-.04,.954,.049,.303,.1,oak);
  }
  modelHull(kit,x-.084,y-.04,z+.975,1.055,jade,true);
  for(const [b,h,c] of [[-.17,.146,clay],[.058,.203,jade]] as const) {
    turn(.638,b,.858,[[0,.079],[.019,.079],[.023,.043],[h-.023,.043],[h-.019,.079],[h,.079],[h,0]],oak,'joinery');
    turn(.638,b,.858,[[.021,.054],[.031,.066],[h-.033,.067],[h-.021,.053]],c,'paper');
    turn(.638,b,.858+h,[[0,.026],[.012,.024],[.012,0]],honey,'bronze');
  }
  // Brass rule at the near edge.
  block(-.084,-.344,.863,1.083,.056,.01,honey,'bronze');
  for(let i=-20;i<=20;i++) block(-.084+i*.025,-.353,.869,.004,i%5?.013:.032,.002,walnut,'bronze');
}

// Pressed specimens on folded paper. Local coordinates run across and up
// each sheet, with positive relief towards the viewer in the west aisle.
function specimen({THREE,lit,rod}: Pick<OakKit, 'THREE' | 'lit' | 'rod'>,x: number,y: number,z: number,type: number) {
  const green=[.165,.325,.093], moss=[.292,.412,.115], stem=[.184,.143,.046];
  const p=(a: number,h: number,r: number)=>[x-r,y-a,z+h];
  const stroke=(path: readonly (readonly number[])[],c: readonly number[])=>rod(path.map(([a,h,b,r])=>[...p(a,h,b),r]),c,'paper',6);
  const paper=(u: number,v: number)=>p(.506*(u-.5),.718*v,.005+.026*(u**7)*(1-v)**6);
  lit(sheet(THREE,paper,{ns:10,nt:10,outward:[-1,0,0]}),porcelain,'paper');
  for(const sign of [-1,1]) stroke([[sign*.215,.68,.003,.012],[sign*.215,.68,.02,.004]],honey);
  // A slight crease either side of each midrib catches the room light.
  function leaf(a: number,h: number,angle: number,len: number,width: number,c: readonly number[],relief: number,lobes=0) {
    const u=Math.sin(angle),v=Math.cos(angle);
    const pos=(s: number,t: number): [number,number,number]=>{
      const across=s*width*Math.sin(Math.PI*t)**.71*(1-.23*Math.sin(2*Math.PI*t*lobes));
      const along=len*t;
      return [a+along*u+across*v,h+along*v-across*u,relief+.009*(1-s*s)*Math.sin(t*Math.PI)];
    };
    lit(sheet(THREE,(s,t)=>p(...pos(2*s-1,t)),{ns:2,nt:lobes?24:8,outward:[-1,0,0]}),c,'paper');
    stroke(curve(7,t=>{const [a,h,d]=pos(0,t*.91);return [a,h,d+.001,.0022-.0016*t]}),pages);
  }
  if(type===0) {
    const stalk=(t: number)=>[-.084+.152*t*t,.103+.475*t,.016,.005-.003*t];
    stroke(curve(15,stalk),stem);
    for (let i=0;i<7;i++) for(const side of [-1,1]) {
      const t=.12+.127*i+(side>0?.045:0),[a,h]=stalk(t);
      leaf(a,h,side*(1.17-.087*i)+.18,.164-.011*i,.026-i*.001,side<0?green:moss,.014+.0016*i);
    }
    leaf(.068,.578,.444,.088,.019,green,.024);
  } else if (type<0) {
    stroke([[-.063,.099,.016,.006],[-.024,.244,.016,.004],[.049,.442,.016,.003]],stem);
    for (const [i,[a,h,t]] of [[-.05,.161,1.06],[-.027,.214,-.82],[.008,.327,.99],[.027,.386,-.74],[.047,.437,.169]].entries())
      leaf(a,h,t,.213,.059,i%2?moss:green,.016+i*.002,4);
  } else {
    for(const [i,[a,h,angle]] of [[.119,.424,1],[-.106,.507,-.84],[.052,.576,.7]].entries()) {
      const b=.019+i*.006;
      stroke([[-.027+i*.016,.112,b,.004],[a*.32,.276,b,.003],[a,h,b,.002]],green);
      leaf(a*.32,.276,angle,.167,.036,green,b);
      for(let j=0;j<6;j++) leaf(a,h,j*Math.PI/3+i,.082,.031,j%2?clay:[.69,.115,.036],b+.001*j);
      stroke([[a,h,b,.024],[a,h,b+.019,.021],[a,h,b+.023,.001]],honey);
    }
  }
  for(const t of [0,1]) stroke([[-.205,.071-t*.026,.011,.003],[-.09-t*.053,.071-t*.026,.011,.003]],stem);
}

export function herbarium(kit: OakKit,[x,y,w,d]: readonly number[],z: number) {
  const {block,line,turn}=worktop(kit,x,y,z);
  for(const a of [-.203,.203]) for(const b of [-.99,.99])
    turn(a,b,0,[[0,.042],[.033,.051],[.071,.031],[.157,.028],[.21,.054],[.68,.047],[.744,.06]],walnut,'joinery',10);
  block(0,0,.223,w-.11,d-.115,.056,oak);
  block(0,0,.652,w-.126,d-.176,.226,walnut);
  block(0,0,.775,w-.031,d-.05,.05,walnut);
  block(0,0,.826,w,d,.052,oak);
  for (const i of [-1,0,1]) {
    const b=i*.666;
    block(-.244,b,.65,.042,.632,.18,oak);
    block(-.268,b,.65,.018,.177,.081,honey,'bronze');
    block(-.279,b,.65,.009,.148,.058,pages,'paper');
    for(const offset of [-.219,.219])
      line([[-.26,b+offset,.65,.015],[-.273,b+offset,.65,.011],[-.28,b+offset,.65,.02],
        [-.297,b+offset,.65,.002]],honey,'bronze',10);
    for(let j=0;j<2+Number(i===1);j++)
      laidBook(block,-.004,b+.023*j,.251+.079*j,.392,.537-.024*j,.079,bindings[2+i+j]);
    const rise=i===0?.111:0;
    block(.214,b,1.356+rise/2,.083,.642,1.008+rise,walnut);
    block(.162,b,1.44+rise,.023,.581,.791,oak);
    block(.204,b,1.884+rise,.137,.657,.048,oak);
    block(.131,b,1.857+rise,.016,.624,.012,honey,'bronze');
    specimen(kit,x+.15,y+b,z+1.079+rise,i);
  }
  // A specimen press, with nuts at the four ends, and a tied bundle.
  for(const h of [.874,.997]) block(-.05,.644,h,.404,.528,.044,oak);
  block(-.05,.644,.935,.327,.36,.079,pages,'paper');
  for(const sign of [-1,1]) for(const end of [-1,1]) {
    const a=-.05+sign*.152,b=.644+end*.218;
    turn(a,b,.896,[[0,.013],[.168,.013],[.17,0]],walnut,'joinery',8);
    turn(a,b,1.019,[[0,.028],[.025,.028],[.025,.012]],honey,'bronze',6);
  }
  for(let i=0;i<2;i++) laidBook(block,-.053,-.012,.852+.053*i,.386-.017*i,.536,.053,i?pages:jade);
  block(-.053,-.017,.962,.398,.019,.008,clay,'paper');
  block(-.116,-.012,.969,.018,.55,.006,clay,'paper');
  for (const sign of [-1,1]) {
    block(-.053+sign*.196,-.017,.905,.006,.019,.106,clay,'paper');
    block(-.116,-.012+sign*.2715,.909,.018,.007,.114,clay,'paper');
  }
  for(const side of [-1,1]) line(curve(12,t=>[-.116+.054*Math.sin(t*2*Math.PI),
    -.017+side*.137*Math.sin(t*Math.PI),.969+.022*Math.sin(t*Math.PI),.006]),clay,'paper',5);
  // A round jar for the pencils.
  turn(-.021,-.674,.852,[[0,.086],[.032,.111],[.185,.109],[.211,.092],[.24,.104],
    [.25,.103],[.251,.081],[.191,.08],[.183,0]],jade);
  turn(-.021,-.674,.852,[[.193,.104],[.204,.1]],honey,'bronze');
  for(let i=-2;i<=2;i++) {
    const a=-.021+.027*Math.cos(i*3),b=-.674+i*.021;
    const h=1.234+.034*Math.sin(i);
    line([[a,b,1.018,.011],[a+.026,b+.024*i,h,.011]],i%2?clay:jade,'paper',6);
    line([[a+.026,b+.024*i,h,.011],[a+.03,b+.028*i,h+.033,.003]],pages,'paper',6);
    line([[a+.03,b+.028*i,h+.033,.003],[a+.031,b+.029*i,h+.041,.001]],ink,'paper',6);
  }
}

// The Lake Gallery faces north. Sew the stripe into each curved sail in
// adjoining panels so the colours share a seam at every viewing angle.
const lakeBlue=[.058,.204,.288], vermilion=[.64,.116,.046];
function modelYacht(kit: OakKit,x: number,y: number,z: number,length: number,rise: number,paint: readonly number[],mast: number) {
  const {THREE,lit}=kit, {block,line,turn}=worktop(kit,x,y,z);
  modelHull(kit,x,y,z,length,paint);
  const foot=.255*length, peak=foot+rise;
  turn(mast,0,.02,[[0,.014],[peak-.012,.01],[peak-.006,0]],walnut,'joinery',9);
  for (const sign of [-1,1]) {
    block(sign*length*.195,0,.124*length,.051,.156*length,.021,oak);
    const edge=.442*length*sign;
    line([[mast,0,peak-.132,.0027],[edge,0,.246*length,.0025]],walnut,'joinery',5);
    // Cap the meeting point of both rails at the stem and stern.
    line([[sign*.44*length,0,.102*length,.009],[sign*.5*length,0,.284*length,.013],
      [sign*.504*length,0,.305*length,.002]],walnut,'joinery',8);
    const main=sign<0;
    const height=rise*(main?.86:.68), corner=sign*length*(main?.418:.385);
    const cloth=(s: number,t: number)=>{
      const width=(1-t)*(corner-mast), fill=Math.sin(s*Math.PI)*(1-t);
      return [mast+sign*.007+s*width,.005+.08*fill*(.51+.49*Math.sin(Math.PI*t)),
        foot+t*height+(1-t)*(.01+s*.035-.024*Math.sin(Math.PI*s))];
    };
    const bands: [number, number, readonly number[]][] = main ? [[0,.104,porcelain],[.104,.244,paint],[.244,.278,porcelain],
      [.278,.311,paint],[.311,1,porcelain]] : [[0,1,pages]];
    for(const [lo,hi,tint] of bands) {
      const sail=sheet(THREE,(s,t)=>{
        const [a,b,h]=cloth(s,lo+(hi-lo)*t);
        return [x+a,y+b,z+h];
      },{ns:10,nt:Math.ceil((hi-lo)*12),outward:[0,1,0]});
      const {color}=sail.attributes;
      for(let i=0;i<color.count;i++) {
        const s=i%11/10, shade=.78+.21*Math.sin(Math.PI*s)+.043*Math.cos(4*Math.PI*s);
        color.setXYZ(i,shade,shade,shade);
      }
      lit(sail,tint,'canvas');
    }
    if(main) {
      line([[mast,0,foot,.009],[corner-.024,.01,foot+.032,.007]],walnut);
      line(curve(12,t=>[...cloth(1,t),.003]),pages,'paper',6);
    }
  }
  turn(mast,0,peak-.007,[[0,.011],[.014,.019],[.029,.006],[.031,0]],honey,'bronze',10);
  lit(sheet(THREE,(s,t)=>[x+mast+.191*s,y+.023*Math.sin(6*s),
    z+peak-.049+.071*(t-.5)*(1-s)+.014*Math.sin(5*s)],{ns:12,outward:[0,1,0]}),paint,'canvas');
}

function boatDisplay(kit: OakKit,[x,y,w,d]: readonly number[],z: number) {
  const {block,line,turn}=worktop(kit,x,y,z);
  for(const sign of [-1,1]) {
    for(const b of [-.14,.17]) turn(sign*1.206,b,0,[[0,.054],[.039,.057],[.093,.04],
      [.142,.053],[.478,.03],[.524,.05],[.627,.045],[.694,.062]],oak,'joinery',10);
    block(sign*1.206,.015,.148,.064,.313,.053,walnut);
  }
  block(0,.015,.148,2.411,.052,.051,walnut);
  block(0,.02,.654,w-.153,d-.145,.18,walnut);
  block(0,.022,.756,w-.042,d-.092,.044,oak);
  block(0,.03,.798,w,d-.06,.04,walnut);
  block(0,.257,.768,w-.056,.012,.011,honey,'bronze');

  // Different mast positions and rig heights give the three boats
  // distinct silhouettes even from the foot of the stair.
  for(const [a,length,rise,paint,mast] of [
    [-.884,.683,.551,jade,-.052],[0,.836,.774,vermilion,.065],[.884,.735,.639,lakeBlue,.027],
  ] as const) {
    block(a,.038,.839,length+.021,.327,.042,oak);
    block(a,.038,.863,length-.014,.289,.018,walnut);
    for(const sign of [-1,1]) {
      turn(a+sign*.205*length,.038,.872,[[0,.047],[.018,.042],[.044,.021],[.081,.032],[.088,.041],[.088,0]],honey,'bronze',10);
      const support=a+sign*.205*length;
      line([[support,-.032,.953,.001],[support,-.026,.953,.011],
        [support,.102,.953,.011],[support,.108,.953,.001]],walnut);
    }
    modelYacht(kit,x+a,y+.038,z+.946,length,rise,paint,mast);
    block(a,.229,.659,.431,.031,.118,oak);
    block(a,.249,.659,.35,.011,.082,honey,'bronze');
    block(a,.257,.659,.281,.006,.052,paint,'paper');
    for (const sign of [-1,1])
      line([[a+sign*.158,.251,.659,.009],[a+sign*.158,.26,.659,.002]],walnut,'bronze');
    block(a,.261,.662,.153,.002,.008,pages,'paper');
  }
}

// A low settle tucked against the west wall of the Water Porch.
function porchSeat(kit: OakKit,[x,y,w,d]: readonly number[],z: number) {
  const {block,line,turn}=worktop(kit,x,y,z);
  const side=d/2-.069;
  for(const sign of [-1,1]) {
    const b=sign*side;
    for(const a of [-.189,.217]) {
      turn(a,b,0,[[0,.039],[.032,.047],[.069,.028],[.145,.023],[.214,.043],[.251,.029],[.32,.048]],walnut,'joinery',10);
      turn(a,b,0,[[.202,.041],[.214,.045],[.223,.041]],honey,'bronze',10);
    }
    line([[-.186,b,.312,.043],[-.204,b,.754,.041],[-.224,b,1.061,.039],
      [-.222,b,1.082,.053],[-.222,b,1.139,.043],[-.222,b,1.166,.001]],oak,'joinery',12);
    // The arm falls gently to a turned wooden scroll.
    line([[-.21,b,.795,.053],[.047,b,.701,.049],[.188,b,.699,.047],
      [.24,b,.724,.055],[.259,b,.701,.042],[.24,b,.659,.027],[.217,b,.661,.002]],oak,'joinery',12);
    for (const a of [-.109,-.008,.093,.194]) {
      const h=.324-.142*a;
      turn(a,b,.383,[[0,.03],[.035,.021],[.092,.026],[.17,.015],[h-.045,.024],[h,.022]],walnut,'joinery',8);
    }
    line([[.239,b,.708,.029],[.239,b+.053*sign,.708,.027],[.239,b+.06*sign,.708,.001]],walnut,'joinery',12);
    line([[.239,b+.055*sign,.708,.011],[.239,b+.064*sign,.708,.003]],honey,'bronze',10);
  }
  block(.019,0,.313,w-.115,d-.078,.098,walnut);
  block(.019,0,.377,w-.072,d-.04,.04,oak);
  for(let i=-6;i<=6;i++)
    line([[-.174,.098*i,.374,.034],[-.221,.098*i,1.074,.032]],walnut,'joinery',8);
  line(curve(24,t=>[-.22,side*(2*t-1),1.051+.064*Math.sin(t*Math.PI)**2,.052]),oak,'joinery',12);
  upholsteredPad(kit,(u,v,h)=>[x+.054+.237*u,y+.634*v,z+.443+h],
    [0,0,1],.081,lakeBlue,pages);
  for(const sign of [-1,1]) {
    upholsteredPad(kit,(u,v,h)=>[x-.129-.028*v+h,y+.306*sign+.302*u,z+.777+.265*v],
      [1,0,0],.099,[.118,.334,.34],pages,[[-.5,0],[.5,0]]);
    const angle=sign<0?-.143:.19;
    const pillow=(u: number,v: number,h: number)=>[x+.026-.051*v+h,y+.389*sign+.188*u-.157*angle*v,
      z+.65+.155*v+.188*angle*u];
    const stripe=(u: number,v: number)=>Math.abs(v)<.21 ? vermilion : Math.abs(Math.abs(v)-.375)<.06 ? lakeBlue : porcelain;
    upholsteredPad(kit,pillow,[1,0,.32],.081,sign<0?null:vermilion,pages,[[0,0]],sign<0?stripe:null);
  }
}

// The curved backboard and the brass inlay are cut from the same arch.
// All the pipework returns to this screen inside the table footprint.
function rainScreen({THREE,lit,box,rod}: Pick<OakKit, 'THREE' | 'lit' | 'box' | 'rod'>,x: number,y: number,z: number,top: number) {
  const arch=(u: number,r: number)=>top-.294+Math.sqrt(Math.max(0,r*r-u*u));
  const panel=(r: number,b: number,c: readonly number[])=>{
    const p=(s: number,t: number)=>{
      const u=r*Math.sin((s-.5)*Math.PI);
      return [x+u,y+b,z+.65+t*(arch(u,r)-.65)];
    };
    lit(sheet(THREE,p,{ns:24,outward:[0,1,0]}),c,'paper');
  };
  const trim=(r: number,b: number,thickness: number,c: readonly number[],name: string)=>{
    const path=curve(24,t=>[x-r*Math.cos(t*Math.PI),y+b,z+top-.294+r*Math.sin(t*Math.PI),thickness]);
    path.unshift([x-r,y+b,z+.65,thickness]);
    path.push([x+r,y+b,z+.65,thickness]);
    rod(path,c,name,8);
  };
  panel(.294,-.203,ink);
  trim(.294,-.204,.022,walnut,'joinery');
  trim(.266,-.198,.005,honey,'bronze');
  panel(.245,-.195,[.067,.235,.242]);
  // Curved score lines catch a little light around the pipe socket.
  for(let i=-3;i<=3;i++) {
    const a=i*.297;
    rod([[x+.089*Math.sin(a),y-.19,z+top-.294+.089*Math.cos(a),.004],
      [x+.211*Math.sin(a),y-.19,z+top-.294+.211*Math.cos(a),.002]],celadon,'paper',5);
  }
  box(x,y-.211,z+.685,.546,.041,.07,walnut);
}

export function rainBowls(kit: OakKit,[x,y,w,d]: readonly number[],z: number) {
  const {block,line,turn}=worktop(kit,x,y,z);
  for (const a of [-.87,.87]) for(const b of [-.145,.145])
    turn(a,b,0,[[0,.05],[.036,.058],[.092,.036],[.365,.027],[.434,.057],[.532,.046]],walnut,'joinery',10);
  block(0,0,.175,w-.148,d-.136,.055,oak);
  block(0,0,.522,w-.1,d-.081,.158,walnut);
  block(0,0,.59,w-.037,d-.047,.047,oak);
  block(0,0,.627,w,d,.046,walnut);
  block(0,.236,.594,w-.091,.014,.011,honey,'bronze');
  for (const i of [-1,0,1]) {
    const a=i*.64,b=.028,base=.773+i*.156,lip=base+.281,top=lip+.699;
    const colour=i===0?celadon:i>0?lakeBlue:jade;
    rainScreen(kit,x+a,y,z,top);
    // Turned plinths step up towards the head of the flight.
    if(i>-1) {
      turn(a,b,.65,[[0,.151],[.032,.151],[.051,.128],[.062,.113],
        [base-.656,.098],[base-.628,.143],[base-.617,.143],[base-.617,0]],oak,'joinery',20);
      turn(a,b,.65,[[.033,.151],[.045,.143]],honey,'bronze');
    }
    const floor=i<0?.65:base+.033;
    turn(a,b,floor,[[0,.091],[.019,.104],[.04,.089],[.061,.076],[.082,.111],
      [.114,.15],[.166,.188],[.202,.201],[.22,.201],[.232,.213],[.247,.208],
      [.249,.192],[.231,.184],[.204,.181],[.146,.153],[.109,.094],[.108,0]],colour,'glaze',28);
    turn(a,b,floor,[[.218,.201],[.23,.215],[.24,.214],[.244,.211]],honey,'bronze',28);
    turn(a,b,floor,[[.157,.184],[.164,.189],[.176,.194]],porcelain,'glaze',28);
    const pool=floor+.196;
    turn(a,b,pool,[[0,.178],[-.003,.145],[-.003,0]],[.027,.091,.118],'glaze',32);
    for (const r of [.048,.098,.142]) {
      line(curve(18,t=>[a+r*Math.cos(4*t+r*29),b+r*Math.sin(4*t+r*29),
        pool-.001,.0003+.0027*Math.sin(Math.PI*t)]),[.293,.569,.563],'glaze',5);
    }
    const h=top-.294;
    line([[a,-.198,h,.051],[a,-.176,h,.072],[a,-.149,h,.049],[a,-.142,h,.026]],honey,'bronze',16);
    const bend=curve(12,t=>[a,-.144+.172*Math.sin(t*Math.PI/2),h+.063*Math.sin(t*Math.PI)-.09*t,.019]);
    line(bend,honey,'bronze',12);
    turn(a,b,h-.133,[[0,.016],[0,.032],[.017,.034],[.026,.031],[.047,.023],[.058,.019]],honey,'bronze',14);
    turn(a,b,h-.134,[[0,0],[0,.018],[.011,.018]],ink);
    turn(a,b,h-.179,[[0,0],[.006,.01],[.016,.011],[.033,.003],[.047,.002]],[.245,.56,.625],'glaze',10);
  }
}

// Great Fork (02) fitted bookcase replacing the original four-colour box shelves.
// Fits strictly inside oakFittings.shelves ([-6.7, -1.3, 0.48, 2.4]), facing east.
export function hallShelves(kit: OakKit, [x, y, w, d]: readonly number[], z: number) {
  const {block, turn, line} = worktop(kit, x, y, z);
  const back = -w / 2 + .035, side = .065, span = d - 2 * side - .006;
  // Plinth, sides, back panel, moulded cornice and brass lip.
  block(0, 0, .062, w - .03, d - .02, .124, walnut);
  block(back, 0, 1.01, .036, d - 2 * side, 1.88, recess);
  for (const s of [-1, 1]) {
    block(0, s * (d / 2 - side / 2), 1.01, w - .02, side, 1.88, walnut);
    block(w / 2 - .02, s * (d / 2 - side / 2), 1.01, .022, .038, 1.82, oak);
  }
  block(.002, 0, 1.984, w - .016, d - .012, .056, walnut);
  block(.004, 0, 2.026, w - .008, d - .004, .022, oak);
  block(w / 2 - .012, 0, 1.984, .01, d - .04, .016, honey, 'bronze');

  const random = stream(62, 2);
  const levels = [.145, .515, .885, 1.255, 1.625];
  for (let row = 0; row < levels.length; row++) {
    const h = levels[row];
    block(.014, 0, h, w - .052, span, .038, oak);
    block(w / 2 - .016, 0, h - .006, .012, span - .01, .012, honey, 'bronze');
    const shelfTop = h + .022;
    let cursor = -d / 2 + side + .04;
    const end = d / 2 - side - .04;
    let idx = 0;
    while (cursor < end - .14) {
      // Leave small breathing pauses for a laid folio (row 2) or celadon jar (row 3).
      if (row === 2 && Math.abs(cursor - .05) < .24) {
        laidBook(block, .02, .12, shelfTop, .28, .36, .056, bindings[2]);
        laidBook(block, .03, .11, shelfTop + .06, .24, .31, .048, bindings[0]);
        cursor = .36;
        continue;
      }
      if (row === 3 && Math.abs(cursor + .25) < .2) {
        turn(.02, -.14, shelfTop, [
          [0, .068], [.018, .086], [.095, .098], [.172, .082],
          [.204, .052], [.224, .056], [.226, 0],
        ], celadon, 'glaze', 18);
        turn(.02, -.14, shelfTop + .09, [[0, .1], [.012, .1]], honey, 'bronze', 18);
        cursor = .04;
        continue;
      }
      const thick = .052 + .042 * random();
      if (cursor + thick > end) break;
      const height = .21 + .105 * random();
      const depth = .24 + .08 * random();
      const cover = bindings[(row * 5 + idx * 3 + Math.floor(random() * 3)) % bindings.length];
      const by = cursor + thick / 2;
      const bx = .012 + (w / 2 - .058 - depth / 2) * (.5 + .5 * random());
      block(bx, by, shelfTop + height / 2, depth, thick - .004, height, cover, 'paper');
      // Subtle gilded spine band proud of the spine face.
      if (idx % 3 === 0) {
        block(bx + depth / 2 + .004, by, shelfTop + height * .76, .004, thick - .008, .012, honey, 'bronze');
      }
      cursor += thick + .008;
      idx++;
    }
    // Small brass bookend on the south end of shelf 1.
    if (row === 1) {
      line([[.02, end - .02, shelfTop, .01], [.02, end - .02, shelfTop + .14, .01],
        [.02, end - .11, shelfTop + .01, .008]], honey, 'bronze', 6);
    }
  }
}

// Great Fork (02) upholstered hall chair replacing the original slat box chair.
// Fits strictly inside oakFittings.chair ([-5.1, -0.65, 0.65, 0.65]), facing east.
export function hallChair(kit: OakKit, [x, y, w, d]: readonly number[], z: number) {
  const {block, turn, line} = worktop(kit, x, y, z);
  const leg = [[0, .034], [.026, .042], [.06, .026], [.18, .021],
    [.22, .036], [.26, .038], [.31, .028], [.38, .041]];
  const side = d / 2 - .065;
  for (const s of [-1, 1]) {
    const b = s * side;
    for (const a of [-.24, .24]) {
      turn(a, b, 0, leg, oak, 'joinery', 10);
      turn(a, b, .228, [[0, .039], [.014, .039]], honey, 'bronze', 10);
    }
    block(0, b, .155, .44, .034, .034, walnut);
    // Slightly raked rear stile topped with a turned finial (strictly inside x >= -w/2).
    line([[-.23, b, .37, .034], [-.258, b, .72, .032], [-.278, b, 1.02, .029],
      [-.278, b, 1.055, .038], [-.278, b, 1.095, .02], [-.278, b, 1.115, .001]], oak, 'joinery', 10);
  }
  block(0, 0, .385, w - .11, d - .09, .072, walnut);
  block(.01, 0, .426, w - .08, d - .07, .024, oak);
  // Shaped crest rail and five gently curved backrest spindles.
  const crest = (t: number) => 1.005 + .078 * Math.sin(t * Math.PI) ** 2;
  line(curve(22, t => [-.278, (2 * t - 1) * side, crest(t), .034]), walnut, 'joinery', 10);
  line(curve(22, t => [-.248, (2 * t - 1) * side, crest(t) + .022, .009]), honey, 'bronze', 6);
  for (let i = -2; i <= 2; i++) {
    const u = i * .095, t = (u / side + 1) / 2;
    line([[-.232, u, .435, .015], [-.256, u, .72, .014], [-.278, u, crest(t) - .018, .013]], oak, 'joinery', 7);
  }
  // Upholstered indigo-blue linen cushion with warm cream piping.
  upholsteredPad(kit, (u, v, h) => [x + .02 + .245 * u, y + .245 * v, z + .458 + h],
    [0, 0, 1], .062, lakeBlue, pages, [[0, 0]]);
}

// Little Kitchen (03) overhead oak-and-iron pot rack with copper pans and dried herbs.
// Hung cleanly along the east rafter bay (x = -8.15), well above 2.30 m headroom
// and clear of the central kitchen lantern at x = -9.
export function kitchenCeiling(kit: OakKit, [w, e, s, n]: readonly number[], top: number) {
  const x = e - 1.15, y = (s + n) / 2, barZ = top - .33;
  const {block, turn, line} = worktop(kit, x, y, barZ);
  const iron = [.08, .07, .065], copper = [.96, .38, .15], herb = [.24, .38, .14];
  // Two vertical iron hangers from the ceiling (stopping 4 mm below ceiling plane).
  for (const b of [-.72, .72]) {
    line([[0, b, 0, .011], [0, b, top - barZ - .004, .011]], iron, 'bronze', 6);
  }
  block(0, 0, 0, .06, 1.72, .055, walnut);
  block(0, 0, -.036, .018, 1.66, .014, iron, 'bronze');
  // Three turned copper pans hanging along the rack (lowest tip >= top - 0.62 > FORK + 2.30).
  for (const [b, r] of [[-.56, .115], [0, .135], [.56, .105]]) {
    line([[0, b, -.044, .006], [0, b, -.11, .006]], iron, 'bronze', 5);
    line([[0, b, -.105, .007], [.012, b, -.236, .009]], iron, 'bronze', 5);
    // Vertical hanging copper pan body anchored directly onto the handle end.
    turn(.012, b, -.275, [[0, .02], [.018, r * .92], [.042, r], [.048, r * .92], [.024, .015]], copper, 'bronze', 16);
    turn(.012, b, -.275, [[.038, r * 1.02], [.044, r * 1.02]], honey, 'bronze', 16);
  }
  // Three hanging dried-herb bundles tucked between the pans.
  for (const b of [-.28, .28, .82]) {
    line([[0, b, -.044, .005], [0, b, -.09, .007]], pages, 'linen', 5);
    for (let j = 0; j < 5; j++) {
      const a = j * 2 * Math.PI / 5;
      line([
        [0, b, -.088, .008],
        [.032 * Math.cos(a), b + .032 * Math.sin(a), -.19, .016],
        [.048 * Math.cos(a), b + .048 * Math.sin(a), -.265, .003],
      ], j % 2 ? herb : celadon, 'leaves', 5);
    }
  }
}

// Rain Room (12) copper rain chain descending from the rafters into the central
// catchment screen plus animated concentric water-ripple rings responding to
// weather.rain and motionSeconds. Stays strictly clear of the three pool test
// rays at [rx + i*0.64 + 0.067, ry + 0.028].
export function rainChain(kit: OakKit, [x, y]: readonly number[], z: number, top: number) {
  const {turn, line} = worktop(kit, x, y, z);
  const copper = [.96, .38, .15], rippleTint = [.52, .84, .88];
  const chainTop = top - z - .006;
  const chainBottom = 1.77;
  const cy = -.155;
  // Linked flared copper catchment cups from ceiling down to the middle screen arch.
  line([[0, cy, chainBottom, .007], [0, cy, chainTop, .007]], honey, 'bronze', 6);
  const cups = 6;
  for (let i = 0; i < cups; i++) {
    const h = chainBottom + .08 + (chainTop - chainBottom - .16) * (i / (cups - 1));
    turn(0, cy, h, [
      [0, .016], [.018, .036], [.056, .054], [.066, .058], [.068, .048], [.026, .026],
    ], copper, 'bronze', 14);
    turn(0, cy, h + .056, [[0, .058], [.008, .059]], honey, 'bronze', 14);
  }
  // Three animated water-ripple rings hovering 6 mm above each glazed pool at
  // radius 0.118 (well clear of the r = 0.067 test ray) with raycast disabled.
  if (!kit.animated) return;
  for (const i of [-1, 0, 1]) {
    const a = i * .64, b = .028;
    const base = .773 + i * .156;
    const floor = i < 0 ? .65 : base + .033;
    const poolZ = z + floor + .202;
    const pts = curve(28, t => {
      const ang = t * 2 * Math.PI;
      return [x + a + .118 * Math.cos(ang), y + b + .118 * Math.sin(ang), poolZ, .0035];
    });
    const g = tube(kit.THREE, pts, {sides: 5});
    const phase = (i + 1) * .33;
    const mesh = kit.animated(g, rippleTint, 'glaze', [x + a, y + b, poolZ], (m, frame) => {
      const rain = frame?.rain ?? 0;
      m.visible = rain > .02;
      if (!m.visible) return;
      // Derive ripple phase from motionSeconds alone so changing rain intensity
      // never moves rings when reduced motion freezes motionSeconds.
      const raw = (frame?.motionSeconds ?? 0) * .72 + phase;
      const t = raw - Math.floor(raw);
      const s = .78 + .42 * t;
      m.scale.set(s, 1, s);
    });
    if (mesh) {
      mesh.raycast = () => {};
      mesh.userData.hideInFallback = true;
    }
  }
}
