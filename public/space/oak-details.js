import {sheet, tube} from './geometry.js';
import {stream} from './scene/noise.js';
import {spiralHeight, spiralPoint} from '../../shared/oak-heartwood.js';
import {OAK_PANES} from '../../shared/window-views.js';

// The small fittings of the upper boughs use the same lit timber batches as their rooms.
// Positions below are in local plan metres. Each assembly stays in its collision footprint.
const bark = [.31, .18, .10], walnut = [.72, .43, .24], straw = [1.45, 1.02, .61];
const brass = [2.1, 1.31, .46], paper = [1.95, 1.73, 1.3], ink = [.12, .17, .22];
const fern = [.38, .71, .35], sage = [.64, 1.03, .53], blue = [.28, .62, .89], rust = [1.21, .36, .15];

export function furnishUpper({box, rod}, id, [x, y, w, d], z) {
  const block = (a, b, h, width, depth, height, tint) => box(x+a, y+b, z+h, width, depth, height, tint);
  const line = (pts, tint) => rod(pts.map(([a,b,h,r]) => [x+a, y+b, z+h, r]), tint);
  const post = (a,b,h,r,top,s,tint) => line([[a,b,h,r],[a,b,top,s]], tint);
  const table = h => {
    block(0,0,h-.047,w,d,.094,walnut);
    for (const a of [-1,1]) for (const b of [-1,1]) {
      post(a*(w/2-.075), b*(d/2-.075), 0, .032, h-.06, .056, bark);
    }
    block(0,0,.26,w-.12,d-.12,.065,bark);
  };
  if (id === 'highBooks') {
    // Run the cap across both bays. The divider stops at its underside.
    const board = .08, span = (d-3*board)/2;
    block(-(w-board)/2,0,1.14,board,d,2.28,bark);
    for (const b of [-1,1]) block(board/2,b*(d-board)/2,1.14,w-board,board,2.28,walnut);
    block(board/2,0,1.09,w-board,board,2.18,walnut);
    block(board/2,0,2.21,w-board,d-2*board,.06,straw);
    for (let row = 0; row < 5; row++) {
      const h = .11 + row * .42;
      for (const b of [-1,1]) block(board/2,b*(span+board)/2,h,w-board,span,.06,straw);
      for (let i = -12; i <= 12; i++) {
        if (!i || (i + row) % 9 === 0) continue;
        const t = .26 + .061 * Math.cos(i*3+row);
        block(.015,i*.147,h+.03+t/2,.39,.136,t,[rust,ink,fern,walnut,blue][(i+row+15)%5]);
        if ((i+row)%3 === 0) block(.214,i*.147,h+.11,.009,.105,.024,brass);
      }
    }
  } else if (id === 'desk') {
    table(.77);
    // Loose sheets, ink strokes, red seal and a pale feather standing in the ink pot.
    block(0,0,.79,.91,.62,.038,paper);
    for (let i = 0; i < 7; i++) block(-.07,.205-i*.058,.811,.56+.08*Math.sin(i),.011,.004,ink);
    post(.32,-.2,.81,.05,.829,.046,rust);
    post(.68,.14,.77,.095,.93,.066,ink);
    line([[.68,.14,.91,.008],[.77,.2,1.1,.013],[.87,.25,1.36,.002]],straw);
    line([[.72,.17,1,.005],[.78,.2,1.18,.052],[.87,.25,1.36,.002]],paper);
  } else if (id === 'study') {
    table(.85);
    // A naturalist's herbarium, with paired leaves pinned to each sheet.
    for (const b of [-.66,0,.66]) {
      block(0,b,.89,.52,.57,.08,bark);
      block(0,b,.935,.46,.51,.012,paper);
      line([[-.16,b,.95,.008],[.18,b,.95,.005]],walnut);
      for (const i of [-1,0,1]) for (const sign of [-1,1]) {
        line([[i*.1,b,.95,.006],[i*.1+.04,b+sign*.084,.966,.031],[i*.1+.07,b+sign*.15,.964,.003]],
          b < 0 ? rust : b ? sage : fern);
      }
    }
  } else if (id === 'rain') {
    table(.56);
    // Stepped collecting bowls and narrow brass spouts.
    for (let i = -1; i <= 1; i++) {
      const a = i * .62, h = .9 + i*.12;
      post(a,0,.56,.081,h,.19,blue);
      post(a,0,h,.196,h+.025,.196,brass);
      post(a,0,h+.025,.182,h+.032,.001,ink);
      line([[a+.235,.11,.56,.019],[a+.235,.11,1.46,.019],[a,.01,1.46,.019],[a,.01,1.39,.026]],brass);
    }
  } else if (id === 'roots') {
    for (let i = -4; i <= 4; i++) {
      line([[i*.32,0,0,.103],[i*.28,.018,.48,.084],[i*.22-.14,-.04,1.29,.068],
        [i*.29,.017,1.89,.064],[i*.32+.09,0,2.82,.05]], i%2 ? bark : walnut);
    }
  }
}

// Sink the dark part of each cut into the boards. A narrow, pale lip on
// one edge picks up the light. Both versions share every branch and leaf.
export function branchCarving({rod}, x, face, z, out = -1) {
  const cut = points => {
    rod(points.map(([a,h,r]) => [x+a,face-out*r*.44,z+h,r]),[.105,.049,.028],undefined,6);
    rod(points.map(([a,h,r]) => [x+a+r*.75,face+out*.002,z+h-r*.47,r*.37]),straw,undefined,5);
  };
  cut([[.006,-.39,.003],[-.013,-.29,.021],[.008,-.14,.018],[-.027,.003,.015],
    [.01,.135,.012],[.076,.226,.008],[.082,.31,.005],[.115,.42,.001]]);
  for (const s of [-1,1]) {
    const line=pts=>cut(pts.map(([a,h,r])=>[a*s,h+(a>.06?s*.022:0),r]));
    line([[0,-.225,.015],[.043,-.288,.013],[.135,-.318,.007],[.206,-.372,.001]]);
    line([[.045,-.29,.009],[.079,-.354,.005],[.118,-.399,.001]]);
    line([[.003,-.17,.015],[.059,-.08,.013],[.138,.01,.011],[.221,.052,.008],[.32,.063,.006],[.423,.123,.001]]);
    line([[.119,-.015,.01],[.165,.086,.008],[.165,.173,.006],[.222,.25,.002]]);
    line([[-.019,.019,.011],[.071,.134,.01],[.168,.168,.007],[.278,.178,.005],[.369,.27,.001]]);
    line([[.066,.124,.007],[.091,.232,.005],[.15,.33,.001]]);
    line([[.221,.052,.006],[.272,.117,.004],[.304,.196,.001]]);
    for(const [a,h,angle] of [[.317,.063,-.5],[.38,.10,1],[.222,.242,1],[.15,.329,1.2],
      [.33,.231,1.64],[.304,.19,.51],[.244,.082,1.5],[.165,.09,2.24],[.15,.028,.12],[.084,.236,2]]) {
      const u=Math.cos(angle)*.056,v=Math.sin(angle)*.056;
      line([[a,h,.002],[a+.45*u-.11*v,h+.45*v+.11*u,.012],[a+u,h+v,.001]]);
    }
  }
  cut([[-.02,.026,.009],[-.048,.155,.008],[-.025,.267,.005],[-.065,.366,.001]]);
}

export function hollowDoor(kit, room) {
  const {box, rod} = kit, [west, east, , north] = room.bounds;
  const x = (west+east)/2, z = room.base;
  if (room.id === '20') {
    box(x,north-.03,z+1.34,1.12,.06,1.20,bark);
    for (const k of [-1,1]) box(x,north-.072,z+1.34+k*.53,1.18,.048,.055,walnut);
    branchCarving(kit,x,north-.06,z+1.34);
  } else if (room.id === '18') {
    // The Forgotten Hall door is already closed. Vines pass in front of its lintel and braces.
    for (let i = -4; i <= 4; i++) {
      const a = x+i*.21, bottom = z+1.14+.83*Math.cos(i*2.7);
      const stem = t => [a+.057*Math.sin(i+t*9), north-.098, bottom+t*(z+2.66-bottom)];
      rod(Array.from({length: 11}, (_,j) => [...stem(j/10), .009+j*.001]), bark);
      for (let j = 0; j < 7; j++) {
        const [u,v,h] = stem(.08+j*.125), s = j%2 ? 1 : -1;
        rod([[u,v,h,.007],[u+s*.066,v,h-.04,.028],[u+s*.115,v,h-.125,.003]], (i+j)%3 ? fern : sage);
      }
    }
  }
}

// Folded leaves and blossom petals share one double-sided mesh. The
// ridge of each leaf takes more light than the underside of its fold.
function gardenLeaves({THREE,lit}) {
  const vertices=[], colours=[], indices=[];
  return {
    leaf([x,y,z],[dx,dy,dz],width,tint) {
      const a=Math.atan2(dy,dx), u=-Math.sin(a)*width, v=Math.cos(a)*width;
      const start=vertices.length/3;
      for(const [t,w,h,k] of [[0,0,0,.45],[.45,1,0,.81],[.43,0,.46,1.31],[.45,-1,0,.58],[1,0,0,1.05]]) {
        vertices.push(x+t*dx+w*u,z+t*dz+h*width,-y-t*dy-w*v);
        colours.push(tint[0]*k,tint[1]*k,tint[2]*k);
      }
      for(const i of [0,1,2,0,2,3,2,1,4,2,4,3]) indices.push(start+i);
    },
    finish() {
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
      g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
      g.setIndex(indices);
      g.computeVertexNormals();
      lit(g,null,'leaves');
    }
  };
}

const greens=[[.27,.49,.055],[.59,.8,.095],[.134,.39,.08],[.37,.61,.057]];
function orchard(kit,x,y,z) {
  const {rod,box}=kit, {leaf,finish}=gardenLeaves(kit), random=stream(23,417);
  const stem=(path,tint)=>rod(path,tint,undefined,6);
  const point=(a,b,h,r)=>[x+a,y+b,z+h,r];
  for(const b of [-1,1]) {
    for(const u of [-.76,.76]) stem([point(-.42,b+u,.44,.034),point(-.42,b+u,2.36,.029)],walnut);
    for(const h of [1.03,1.56,2.1]) box(x-.42,y+b,z+h,.045,1.6,.037,straw);
    stem([point(-.09,b,.45,.091),point(-.162,b-.031,1.31,.064),point(-.105,b+.031,2.51,.016)],bark);
    for(let i=0;i<3;i++) for(const sign of [-1,1]) {
      const h=1.03+i*.51;
      const branch=Array.from({length:9},(_,j)=>point(-.14-.017*j,b+sign*j*.092,
        h-.16*Math.exp(-j)+.045*Math.sin(j*.8+b)+.013*j,.042-.0036*j));
      stem(branch,walnut);
      for(const [a,u,v] of branch.slice(1)) {
        for(let j=0;j<8;j++) {
          const angle=random()*6.28;
          leaf([a,u,v],[.115+.226*Math.cos(angle),.17*Math.sin(angle),random()*.4-.145],
            .047+.052*random(),greens[j%4]);
        }
      }
      for(const j of [1+Math.floor(3*random()),5+Math.floor(3*random())]) {
        const [a,u,v]=branch[j], h=v-.078-.116*random(), scale=.74+.39*random();
        stem([[a,u,v,.01],[a+.119,u,h+.05,.006]],bark);
        const fruit=t=>[a+.12,u,h+t*scale];
        rod([[-.078,.001],[-.054,.059],[.018,.081],[.062,.064],[.074,.003]]
          .map(([k,r])=>[...fruit(k),r*scale]),random()<.37?[1.62,.53,.064]:[1.52,.163,.042],'leaves',8);
        leaf(fruit(.071),[.131,.039*sign,.072],.04,greens[0]);
        leaf([a+.12+.075*scale,u+.013,h+.027],[.004,.023,.016],.008,[1.86,.85,.34]);
      }
    }
  }
  // A central tree fern rises above the trained fruit. Shorter fronds
  // grow at its foot and at the two ends of the bed.
  stem([point(.09,0,.45,.147),point(-.02,.08,1.49,.108),point(-.08,0,2.49,.137)],bark);
  for(const b of [-1.29,0,1.29]) {
    const pot=(h,r)=>point(.097,b,h,r);
    rod([pot(.48,.156),pot(.73,.224),pot(.756,.24),pot(.81,.239),pot(.814,.002)],[.94,.37,.16],undefined,12);
    rod([pot(.732,.227),pot(.756,.244)],straw,undefined,12);
  }
  for(let i=0;i<230;i++) {
    const a=random()*.94-.47,b=random()*3.6-1.8;
    leaf(point(a,b,.492),[.096*Math.sin(i*4),.12*Math.cos(i),.084+random()*.16],.036,greens[i%4]);
  }
  for(const [b,base,scale] of [[0,2.44,1],[0,.8,.56],[-1.29,.8,.37],[1.29,.8,.37]]) {
    for(let i=0;i<(base>2?24:12);i++) {
      const a=2.4*i, u=Math.cos(a), v=Math.sin(a), lift=(.79+.84*random())*scale;
      const reach=scale*(1.36+.36*random());
      const frond=Array.from({length:12},(_,j)=>{
        const t=j/11;
        return point((base>2?-.051:.13)+.22*u*t*reach,b+v*reach*t,
          base+lift*Math.sin((i%3?2.57:3.36)*t)+.17*t,.019*(1-t)+.002);
      });
      stem(frond,[.41,.55,.074]);
      for(let j=1;j<11;j++) for(const side of [-1,1]) {
        const length=.283*Math.sin(j*.286)*scale;
        const [x0,y0,z0]=frond[j], [x1,y1,z1]=frond[j+1];
        leaf(frond[j],[.88*(x1-x0)-side*v*length,.88*(y1-y0)+side*u*length,
          .84*(z1-z0)-.091*scale],.065*scale,greens[(i+j)%4]);
      }
    }
  }
  finish();
}

// Flowering vines rooted in baskets on the outside of the garden rail.
export function gateFlowers(kit,{base:z,bounds:[,e,s,n]}) {
  const {rod}=kit,{leaf,finish}=gardenLeaves(kit), random=stream(23,7);
  const petal=[[1.35,.65,.94],[.81,.38,.86],[1.53,1.23,1.55],[.57,.25,.68]];
  for(const side of [-1,1]) {
    const y=(s+n)/2;
    for(const u of [1.43,2.16,2.79]) {
      const v=y+side*u;
      rod([[e+.16,v,z+.67,.054],[e+.16,v,z+.94,.187],[e+.16,v,z+.99,.19],
        [e+.16,v,z+1,.002]],rust);
    }
    for(let i=0;i<22;i++) {
      const a=1.18+i*.083, top=1.15+.13*Math.sin(i*1.6), h=top+.14;
      const root=[e+.15,y+side*a,z+.94], b=e+.28+.12*random();
      rod([[...root,.012],[b,root[1],z+top,.012],[b+.079,root[1],z+h,.004]],fern,'leaves',4);
      for(let j=0;j<12;j++) {
        const angle=6.28*random();
        leaf([b,root[1],z+top-.1*random()],[.22*Math.cos(angle),.21*Math.sin(angle),.42*random()-.19],
          .073,greens[j%4]);
      }
      if(i%2) continue;
      const length=.31+.79*random();
      for(let j=0;j<18;j++) {
        const t=j/18,r=(1-t)*.091;
        const p=[b+.126+.053*Math.sin(5*t+i),root[1]+.047*Math.cos(i+t*6),z+h-t*length];
        for(let k=0;k<3;k++) {
          const angle=j*2.4+k*2.1;
          leaf(p,[r*Math.cos(angle),r*Math.sin(angle),-.071],.042-.023*t,petal[(j+k+i)%4]);
        }
      }
    }
  }
  finish();
}

// A fan of oak spindles follows the arched back. Its centre sits in a
// turned boss above the cushion. Local a points out towards the stair.
function crownBench({THREE,rod,box,lit},x,y,z) {
  const point=(a,b,h,r)=>[x+a,y+b,z+h,r];
  const rail=(path,tint=walnut,sides=9)=>rod(path.map(p=>point(...p)),tint,undefined,sides);
  const arch=b=>1.01+.31*(1-(b/1.19)**2);
  const crest=(dh,r,tint)=>rail(Array.from({length:33},(_,i)=>{
    const b=1.19*(i/16-1);
    return [-.256,b,arch(b)+dh,r];
  }),tint);
  const honey=[1.54,.79,.37];
  crest(0,.063,honey);
  crest(-.068,.023,walnut);
  crest(.061,.014,straw);
  for(const sign of [-1,1]) {
    const b=1.148*sign;
    for(const a of [-.2,.309]) {
      rail([[0,.071],[.041,.082],[.082,.046],[.18,.035],[.258,.061],[.324,.043],[.424,.057]]
        .map(([h,r])=>[a,b,h,r]),walnut);
      rail([[a,b,.287,.052],[a,b,.306,.054]],brass);
    }
    rail([[-.2,b,.38,.055],[-.23,b,.75,.047],[-.26,b,1.04,.054],
      [-.26,b,1.102,.034],[-.26,b,1.153,.064],[-.26,b,1.207,.034],[-.26,b,1.218,.001]],honey);
    rail([[.309,b,.42,.054],[.309,b,.565,.029],[.294,b,.637,.044],[.302,b,.712,.039]]);
    rail([[-.25,b,.732,.056],[-.01,b,.763,.059],[.185,b,.763,.064],
      [.311,b,.739,.068],[.348,b,.727,.062],[.365,b,.713,.044],[.372,b,.71,.002]],honey,12);
    rail([[.36,b,.717,.034],[.378,b,.713,.03],[.383,b,.712,.002]],brass,12);
    rail([[.04,b,.755,.032],[.145,b,.655,.026],[.282,b,.594,.031]]);
    for(let i=1;i<=8;i++) {
      const u=i*.13*sign;
      rail([[-.18,u*.16,.57,.023],[-.22,u*.63,.8+.16*(1-Math.abs(u)),.017],
        [-.256,u,arch(u),.03]],i%2?honey:straw,6);
    }
  }
  rail([[-.18,0,.565,.031],[-.256,0,arch(0),.041]],straw);
  rail([[-.179,-1.18,.571,.047],[-.179,1.18,.571,.047]]);
  rail([[-.26,0,.591,.143],[-.121,0,.591,.145],[-.105,0,.591,.003]],walnut,20);
  rail([[-.127,0,.591,.101],[-.081,0,.591,.098],[-.062,0,.591,.002]],brass,20);
  rail([[-.078,0,.591,.071],[-.058,0,.591,.066],[-.041,0,.591,.002]],honey,16);
  for(const a of [-.18,.306]) box(x+a,y,z+.348,.077,2.37,.093,walnut);
  for(let i=0;i<6;i++) box(x-.19+.104*i,y,z+.425,.1,2.43,.075,honey);
  rail([[.36,-1.205,.423,.036],[.36,1.205,.423,.036]],straw);

  // Rounded, buttoned seat pad with a woven stripe at either end.
  const ns=16, nt=80;
  const pad=sheet(THREE,(u,v)=>{
    const a=(u-.5)*2,b=(v-.5)*2;
    const tuck=Math.exp(-11*(Math.sin(b*Math.PI*4)**2+Math.cos(a*Math.PI)**2));
    return [x+.084+.273*a*(1-.14*b**10),y+1.076*b*(1-.03*a**8),
      z+.461+(.116-.037*tuck)*Math.sqrt((1-a**4)*(1-b**10))];
  },{ns,nt});
  for(let j=0;j<=nt;j++) for(let i=0;i<=ns;i++) {
    const end=Math.min(j,nt-j), k=j*(ns+1)+i;
    const tint=[2,5,8].includes(end)?straw:end<8?rust:[.29,.48,.225];
    const v=.22+7.1*(pad.attributes.position.getY(k)-z-.46);
    pad.attributes.color.setXYZ(k,...tint.map(c=>c*v));
  }
  lit(pad,null,'linen');
  rod(Array.from({length:41},(_,j)=>{
    const b=j/20-1;
    return point(.353-.038*b**10,b*1.043,.499,.008);
  }),straw,'linen',5);
  for(const a of [-.05,.218]) for(let i=-3;i<=3;i++) {
    const b=.269*i;
    rod([point(a,b,.535,.019),point(a,b,.55,.014),point(a,b,.552,.001)],straw,'linen',6);
  }
}

// Furniture on the open boughs. Each piece fits its authored, collision-checked footprint.
export function furnishCanopy(kit, id, [x, y, w, d], z) {
  const {box,rod}=kit;
  const block = (a,b,h,width,depth,height,tint) => box(x+a, y+b, z+h, width, depth, height, tint);
  const line = (pts, tint, name) => rod(pts.map(([a,b,h,r]) => [x+a,y+b,z+h,r]), tint, name);
  const post = (a,b,h,r,top,s,tint) => line([[a,b,h,r],[a,b,top,s]],tint);
  if (id === 'bed') {
    for (const a of [-1,1]) for (const b of [-1,1]) post(a*(w/2-.06), b*(d/2-.06), 0, .054, b>0 ? 1 : .56, .043, walnut);
    block(0,0,.31,w,d,.14,bark);
    block(0,0,.46,w-.12,d-.14,.2,paper);
    block(0,d/2-.06,.67,w-.08,.085,.56,walnut);
    block(0,.67,.62,.84,.46,.155,paper);
    block(0,-.32,.56,w-.03,1.41,.095,blue);
    for (let i = -2; i <= 2; i++) block(0,-.32+i*.25,.612,w-.035,.045,.012,straw);
  } else if (id === 'planter') {
    // Recess the box behind the staves and keep the brass bands proud of both.
    block(0,0,.235,w-.024,d-.024,.47,walnut);
    block(0,0,.47,w-.09,d-.1,.045,bark);
    for(const h of [.1,.4]) block(0,0,h,w,d,.04,brass);
    for(let i=-8;i<=8;i++) block(w/2-.014,i*.23,.237,.016,.014,.46,bark);
    orchard(kit,x,y,z);
  } else if (id === 'perch') {
    post(0,0,0,.105,1.25,.05,walnut);
    block(0,0,1.24,w,d,.07,bark);
    for (const sign of [-1,1]) {
      post(0,sign*.26,1.25,.022,1.63,.022,straw);
      line([[-.16,sign*.26,1.62,.029],[0,sign*.26,1.76,.029],[.16,sign*.26,1.62,.029]],walnut);
    }
    for (let i = -3; i <= 3; i++) block(i*.053,0,1.77-.041*Math.abs(i),.053,d,.046,rust);
    post(0,0,1.28,.08,1.34,.117,brass);
  } else if (id === 'telescope') {
    for (let i = 0; i < 3; i++) {
      const t = i*2*Math.PI/3;
      line([[.4*Math.cos(t),.4*Math.sin(t),0,.031],[0,0,1.22,.042]],walnut);
    }
    block(0,0,1.25,.19,.21,.18,brass);
    line([[-.34,0,1.55,.105],[.25,0,1.22,.071]],blue);
    line([[-.36,0,1.56,.11],[-.29,0,1.52,.11]],brass);
    line([[.25,0,1.22,.049],[.4,0,1.135,.033]],ink);
  } else if (id === 'weather') {
    // A bank of brass gauges with enamel faces and a small wind vane.
    block(0,0,.51,w,d,1.02,walnut);
    block(0,0,1.21,.34,d-.13,.53,bark);
    for (const u of [-.5,0,.5]) {
      block(.175,u,1.23,.048,.418,.412,brass);
      block(.204,u,1.23,.024,.37,.365,paper);
      line([[.228,u,1.23,.017],[.228,u+.139*Math.sin(u*4),1.23+.139*Math.cos(u*4),.009]],ink);
    }
    post(0,0,1.45,.033,2.12,.023,brass);
    line([[0,-.56,1.99,.025],[0,.48,1.99,.022],[0,.65,1.99,.005]],brass);
    block(0,-.42,1.99,.035,.34,.22,rust);
  } else if (id === 'crownBench') crownBench(kit,x,y,z);
}

// A shallow pierced lantern, fixed to the back wall. The same iron caps and
// handle identify it on the way down. Light weights are assigned by the room.
export function wallLantern(rod, [x,y,z], across, size=1) {
  const point = (a,h,r,d=0) => [x+size*(a*across[0]-d*across[1]), y+size*(a*across[1]+d*across[0]), z+h*size, r*size];
  const column = (profile, tint) => rod(profile.map(([h,r]) => point(0,h,r)), tint,undefined,6);
  column([[-.109,.05],[.102,.065]], [10,3.3,.59]);
  const iron=[.059,.067,.083];
  column([[-.18,.001],[-.156,.024],[-.132,.02],[-.116,.075],[-.096,.074]],iron);
  column([[.089,.086],[.112,.085],[.169,.023],[.19,.008]],iron);
  for(const h of [-.099,.095]) column([[h-.006,h<0?.075:.087],[h+.006,h<0?.075:.087]],brass);
  for (const s of [-1,1]) {
    rod([point(s*.058,-.105,.009),point(s*.075,.106,.009)],ink,undefined,5);
    rod([point(s*.031,-.105,.005,.052),point(s*.039,.106,.005,.064)],iron,undefined,5);
    if(size>1) rod([point(s*.03,-.093,.003,.055+s*.003),point(-s*.038,.094,.003,.066+s*.003)],iron,undefined,4);
  }
  // Seat both ends of the loop in the cap instead of crossing at the hook.
  rod(Array.from({length: 11}, (_,i) => {
    const angle = (i-5)*.18*Math.PI;
    return point(.038*Math.sin(angle),.218+.04*Math.cos(angle),.008);
  }),ink,undefined,5);
  rod([point(0,.224,.012,-.11),point(0,.255,.011,-.035),point(0,.25,.01,.019),point(0,.232,.006,.028)],ink,undefined,5);
}

const rootFloor=spiralHeight(72), wall=-4.7;
export const rootLamp=[1.135,wall+.067,rootFloor+1.56];

// A narrow rim of chipped stone turns into a ring of voussoirs at the
// spring line. Keep the joints dark even in the flat light fallback.
function rootArch({THREE,lit,rod},spring) {
  const stone=(point,key)=>{
    const depth=.097+.012*Math.sin(13.7*key);
    const inset=[0,.025,.052,.5,.944,.98,1];
    const relief=[.004,.72,.92,1,.96,.68,.004];
    const shade=[.26,.6,.94,1,.82,.47,.23];
    const tone=.92+.18*Math.sin(4*key);
    const g=sheet(THREE,(s,t)=>{
      const i=Math.round(t*6), u=.006+.988*inset[Math.round(s*6)];
      const [x,h]=point(u,inset[i]);
      const d=depth*relief[i]*relief[Math.round(s*6)];
      return [x,wall+.005+d,rootFloor+h];
    },{ns:6,nt:6,outward:[0,1,0],uvAt:([x,,z])=>[x*.27+key*.3,z*.27]});
    const color=g.attributes.color;
    for(let i=0;i<color.count;i++) {
      const v=tone*shade[i%7]*shade[Math.floor(i/7)];
      color.setXYZ(i,v,v,v);
    }
    lit(g,[1.48,1.33,1.16],'stone');
  };
  for(const sign of [-1,1]) for(let i=0;i<5;i++) {
    stone((s,t)=>[sign*(.645+t*(.32+.026*Math.sin(i*5+sign))),(i+s)*spring/5],sign*(i+2));
  }
  for(let i=0;i<11;i++) {
    stone((s,t)=>{
      const a=(i+s)*Math.PI/11;
      const r=.645+t*(i===5?.312:.292+.019*Math.cos(5*i));
      return [r*Math.cos(a),spring+r*Math.sin(a)];
    },i+8);
  }
  for(const [r,d,size,c] of [[.619,.048,.029,bark],[.597,.056,.012,walnut]]) {
    const rim=Array.from({length:33},(_,i)=>[r*Math.cos(i*Math.PI/32),wall+d,rootFloor+spring+r*Math.sin(i*Math.PI/32),size]);
    rod([[r,wall+d,rootFloor,size],...rim,[-r,wall+d,rootFloor,size]],c);
  }
}

// Split roots form shallow relief, broad in the wall plane and always
// within the original 13 cm clearance in front of the closed door.
function rootShoulders({THREE,lit,rod}) {
  const stem=(sign,path,depth,tint)=>{
    const curve=new THREE.CatmullRomCurve3(path.map(([x,h,r])=>new THREE.Vector3(
      x+sign*.066*Math.sin(6*h+x),h,r)));
    const n=path.length*3;
    const points=curve.getPoints(n);
    const g=sheet(THREE,(s,t)=>{
      const i=Math.round(s*n),{x,y:h,z:r}=points[i];
      const a=points[Math.max(i-1,0)],b=points[Math.min(i+1,n)];
      const angle=Math.atan2(b.y-a.y,b.x-a.x);
      const u=r*Math.cos(Math.PI*t), bulge=Math.sin(Math.PI*t)*Math.min(1,r*13);
      return [sign*(x-u*Math.sin(angle)),wall+.003+depth*bulge,rootFloor+h+u*Math.cos(angle)];
    },{ns:n,nt:8,swapUv:true,outward:[0,1,0],tile:.78,
      colour:([,y])=>{
        const c=.18+.82*(y-wall)/depth;
        return [c,c,c];
      }});
    lit(g,tint,'bark');
  };
  for(const sign of [-1,1]) {
    const knot=sign<0?.08:-.04;
    stem(sign,[[1.44,-.18,.22],[1.68,.29,.164],[1.71,.52,.158],[1.55,.85,.12],[1.38,1.04,.11],
      [1.43,1.31,.148],[1.5+knot,1.5,.167],[1.38+knot,1.76,.142],[1.2,2,.12],[.91,2.13,.14],
      [.52,2.27,.098],[.19,2.34,.04],[.004,2.37,.005]],.123,[2.25,1.51,.82]);
    stem(sign,[[1.04,-.05,.018],[1.2,.42,.055],[1.37,.61,.088],[1.38,1,.062],[1.56,1.17,.071],
      [1.68,1.44,.11],[1.76,1.69,.127],[1.72,2.05,.14],[1.58,2.52,.184]],.094,[1.64,1.09,.73]);
    stem(sign,[[1.89,.44,.018],[1.8,.74,.088],[1.61,.87,.075],[1.42,1.18,.048],
      [sign>0?1.45:1.28,1.55,.04],[1.22,1.93,.062],[.83,2.16,.053],[.63,2.52,.097]],.111,[1.86,1.18,.57]);
    stem(sign,[[.81,2.25,.009],[1.16,2.21,.061],[1.34,2.15,.104],
      [1.56,1.93,.098],[1.86,1.91,.14],[2.14,1.94,.117]],.117,[1.98,1.34,.81]);
  }
  // Fronds trace the pocket just below the brighter lamp.
  for(let i=-2;i<=2;i++) {
    const at=(t,a,r)=>[1.39+i*.131*t-.14*t*t+a,wall+.048+.063*Math.sin(t*2),rootFloor+.62+t*(.69-.039*i*i)-.15*t*t-a*i*.4,r];
    rod([at(0,0,.009),at(.31,0,.008),at(.61,0,.006),at(1,0,.001)],fern,undefined,5);
    for(let j=1;j<7;j++) for(const side of [-1,1]) {
      const t=j/8, u=side*(.014+.046*Math.sin(t*Math.PI));
      rod([at(t,0,.003),at(t+.045,u*.54,.012),at(t+.115,u,.001)],j%2?fern:[.22,.44,.16],undefined,4);
    }
  }
}

export function rootDoor(kit) {
  const {THREE,lit,box,rod}=kit, spring=1.404;
  const block=(x,y,h,w,d,height,tint)=>box(x,wall+y,rootFloor+h,w,d,height,tint);
  block(0,.007,1.1,1.2,.014,2.2,ink);
  for(let i=-3;i<=3;i++) {
    const plank=sheet(THREE,(s,t)=>{
      const x=(i+s-.5)*1.2/7+.003*(1-2*s);
      const h=spring+Math.sqrt(.601**2-x*x);
      return [x,wall+.042,rootFloor+h*t];
    },{ns:6,nt:10,outward:[0,1,0],uvAt:([x,,z])=>[z*.67,x+i*.21],
      colour:([x,,z])=>{
        const edge=Math.abs(x-i*1.2/7)>.078;
        const v=(edge?.64:1)*Math.min(1,.39+3*(z-rootFloor),.45+4*(.6-Math.abs(x)));
        return [v,v,v];
      }});
    lit(plank,[.88+.13*Math.cos(4*i),.54,.31]);
  }
  rootArch(kit,spring);
  rootShoulders(kit);
  branchCarving(kit,0,wall+.042,rootFloor+1.34,1);
  const rivet=(x,h,r)=>rod([[x,wall+.067,rootFloor+h,r],[x,wall+.083,rootFloor+h,r],[x,wall+.092,rootFloor+h,.002]],brass);
  for(const h of [.39,1.68]) {
    block(-.415,.056,h,.414,.023,.071,ink);
    block(-.584,.074,h,.054,.052,.177,ink);
    for(const axis of [-1,1]) {
      rod([[-.31,wall+.062,rootFloor+h,.023],[-.256,wall+.062,rootFloor+h+.068*axis,.014],
        [-.23,wall+.062,rootFloor+h+.061*axis,.004]],ink);
    }
    rod([[-.281,wall+.061,rootFloor+h,.043],[-.177,wall+.061,rootFloor+h,.004]],ink);
    for(const x of [-.26,-.35,-.466,-.548]) rivet(x,h,.012);
  }
  for(let i=-3;i<=3;i++) rod([[i*.17,wall+.04,rootFloor+.099,.013],[i*.17,wall+.054,rootFloor+.099,.004]],ink);
  block(.392,.055,.98,.11,.022,.132,ink);
  rod([[.392,wall+.061,rootFloor+.93,.026],[.392,wall+.061,rootFloor+1.05,.053],[.392,wall+.061,rootFloor+1.138,.001]],ink);
  rivet(.392,1.042,.027);
  for(const [y,r,tint] of [[.078,.021,ink],[.088,.014,[1.11,.63,.28]]]) {
    rod(Array.from({length:33},(_,i)=>[.392+.076*Math.sin(i*Math.PI/16),wall+y,rootFloor+.959+.081*Math.cos(i*Math.PI/16),r]),tint,'polish');
  }
  // Flatten the sconce against the jamb so the glass clears a passing eye.
  wallLantern((points,tint,name,sides)=>{
    const g=tube(THREE,points,{sides});
    g.translate(0,0,rootLamp[1]).scale(1,1,.37).translate(0,0,-rootLamp[1]);
    lit(g,tint,name);
  },rootLamp,[1,0],1.37);
}

// A07. All decoration follows the landing's radial frame. The broad leaves of the
// ledger are propped on the Keeper's shallow writing shelf, inside its 18 cm depth.
export function nicheDetails({box, rod, lit, THREE}, {id, step, z}) {
  const at = (a,h,r,depth = .05) => [...spiralPoint(step,3.9-depth,a), z+h, r];
  wallLantern(rod,[...spiralPoint(step,3.829,.57),z+1.8],spiralPoint(step,0,-1),.78);
  const pane = OAK_PANES[id];
  if (pane) {
    const [w,h] = pane.half, centre = pane.centre[2]-z;
    for (const sign of [-1,1]) {
      const height = centre + sign*(h+.041), a = sign*(w+.041);
      rod([at(-w-.07,height,.04), at(w+.07,height,.04)], straw);
      rod([at(a,centre-h,.039), at(a,centre+h,.039)], walnut);
    }
  } else if (id === 'listening') {
    // The rings of a cut bough interrupt the grain in the quiet recess.
    for (let i = 1; i <= 6; i++) {
      const r = i*.074;
      rod(Array.from({length: 33}, (_,j) => {
        const t = Math.PI*j/16;
        return at(-.11+r*Math.cos(t),1.4+.94*r*Math.sin(t)+.018*Math.sin(3*t),.012,.009);
      }), i%2 ? bark : straw);
    }
  } else if (id === 'keeper') {
    box(0,-3.81,z+1,1,.18,.065,walnut);
    for (const x of [-.38,.38]) rod([[x,-3.87,z+.71,.023],[x,-3.75,z+.97,.025]],brass);
    const angle = .45, c = Math.cos(angle), s = Math.sin(angle);
    const page = (a,h,w,height,depth,tint) => {
      const g = new THREE.BoxGeometry(w,height,.006);
      g.rotateX(angle).translate(a,z+1.16+c*h+s*depth,3.821+s*h-c*depth);
      lit(g,tint);
    };
    page(0,0,.53,.28,0,rust);
    for (const sign of [-1,1]) {
      page(sign*.123,0,.236,.253,.009,paper);
      for (let i = -3; i <= 3; i++) {
        page(sign*.123,.028*i,.164+.027*Math.sin(i),.005,.015,ink);
      }
    }
    box(.375,-3.811,z+1.082,.10,.095,.10,ink);
    rod([[.375,-3.811,z+1.13,.008],[.416,-3.822,z+1.27,.026],[.455,-3.83,z+1.39,.002]],paper);
  }
}

// A10. The stencil stays rectangular at the wall. Carve back to that
// rectangle from a rounded inner edge, then roll the lip out into the room.
export function nestReveal({THREE,lit,rod,box},p) {
  const {half:[w,h],centre:[x,,z]}=OAK_PANES.nest;
  const count=64;
  function rim(t,offset,depth,square=false) {
    const a=t*Math.PI*2, u=Math.cos(a), v=Math.sin(a);
    const k=square ? Math.max(Math.abs(u),Math.abs(v)) : (u**4+v**4)**.25;
    return p(x+(w+offset)*u/k,z+(h+offset)*v/k,depth);
  }
  function band(from,to,tint) {
    lit(sheet(THREE,(t,s)=>{
      const a=rim(t,...from), b=rim(t,...to);
      return a.map((v,i)=>v+(b[i]-v)*s);
    },{ns:count,outward:[0,1,0]}),tint);
  }
  const back=[.003,0,true], lip=[-.014,.068], roll=[.02,.099], flat=[.145,.071];
  band(back,lip,[.17,.074,.04]);
  band(lip,roll,[.82,.4,.16]);
  band(roll,flat,[.38,.155,.07]);
  band(flat,[.22,0],bark);
  for(const [offset,depth,radius,tint] of [[.019,.1,.012,straw],[.135,.078,.029,walnut],[.18,.045,.012,bark]]) {
    rod(Array.from({length:count+1},(_,i)=>[...rim(i/count,offset,depth),radius]),tint);
  }
  // Bow the ledge in plan, keeping the full depth under the middle only.
  const sill=z-h, span=w+.27, front=t=>.217-.12*(2*t-1)**2;
  const point=(t,drop,depth)=>p(x+span*(2*t-1),sill-drop,depth);
  for(const [a,b,normal,tint] of [
    [[0,0],[0,1],[0,0,1],straw], [[0,1],[.104,1],[0,1,0],walnut],
    [[.104,1],[.104,0],[0,0,-1],bark]
  ]) {
    lit(sheet(THREE,(t,s)=>point(t,a[0]+s*(b[0]-a[0]),front(t)*(a[1]+s*(b[1]-a[1]))),
      {ns:24,outward:normal}),tint);
  }
  for(const [drop,r,tint] of [[.017,.017,straw],[.088,.019,bark]]) {
    rod(Array.from({length:25},(_,i)=>[...point(i/24,drop,front(i/24)),r]),tint);
  }
  for(const side of [-1,1]) {
    box(...p(x+side*span,sill-.052,.05),.024,.1,.105,walnut);
    const knee=(u,d,b,r)=>[...p(x+side*u,sill-d,b),r];
    rod([knee(.94,.58,.022,.032),knee(.9,.34,.048,.064),knee(.82,.19,.063,.069),knee(.67,.12,.063,.05)],bark);
    rod([knee(.91,.33,.051,.049),knee(.96,.19,.06,.046),knee(1.07,.12,.055,.032)],walnut);
    for(const dz of [-.24,0,.24]) {
      const peg=b=>[...p(x+side*(w+.075),z+dz,b),.014];
      rod([peg(.05),peg(.096),[...peg(.103).slice(0,3),.001]],straw);
    }
  }
}

// Coordinates on the spread run along the spine and out towards either
// fore-edge. Project the ink onto the same curved paper as the pages.
export function fieldBook({THREE,lit,rod,box},x,y,top) {
  const graphite=[.074,.046,.031], leather=[.46,.12,.056];
  const block=(a,b,h,w,d,t,tint)=>box(x+a,y+b,top+h,w,d,t,tint);
  block(0,0,.01,.427,.681,.02,leather);
  block(0,0,.029,.402,.652,.018,straw);
  const point=(a,b,lift=0)=>{
    const u=Math.abs(b)/.325;
    const curl=Math.max(0,(a+.13)*3.1)**4;
    const h=.039+.024*Math.sin(Math.PI*u)+.018*u**6*curl;
    return [x+a,y+b,top+h+lift];
  };
  const stroke=(pts,tint=graphite,r=.0015)=>rod(pts.map(([a,b])=>[...point(a,b,.0015),r]),tint,'paper',4);
  for(const side of [-1,1]) {
    const edge=t=>t*.4-.2;
    const page=(t,u)=>point(edge(t),side*.325*u);
    lit(sheet(THREE,page,{ns:6,nt:24,colour:([,v])=>{
      const tone=.58+.42*Math.min(1,Math.abs(v-y)*17);
      return [.92*tone,.74*tone,.51*tone];
    }}),null,'paper');
    for(const end of [0,1]) {
      lit(sheet(THREE,(u,t)=>{
        const [a,b,h]=page(end,u);
        return [a,b,h+t*(top+.036-h)];
      },{ns:24,outward:[end*2-1,0,0]}),[.55,.35,.19],'paper');
    }
    // Offset the long flight feather and the shorter barred one.
    const spine=t=>[-.142+.284*t,side*(.224-.106*t-.029*Math.sin(Math.PI*t))];
    const vane=(t,k)=>{
      const [a,b]=spine(t), width=(k>0?.04:.061)*Math.sin(Math.PI*t)**.72;
      return [a+.038*k*Math.sin(Math.PI*t),b+side*k*width];
    };
    for(const k of [-1,1]) {
      lit(sheet(THREE,(t,u)=>point(...vane(t,k*u),.0009),{ns:20,nt:4}),
        side>0 ? [.31,.265,.195] : [.13,.17,.17],'paper');
      for(let i=1;i<18;i++) {
        const t=i/19;
        stroke([spine(t),vane(t+.026,k*.49),vane(t+.047,k)],
          side<0 && i%4===0 ? [.71,.5,.28] : graphite,.0011);
      }
    }
    stroke(Array.from({length:21},(_,i)=>spine(i/20)),[.87,.64,.37],.002);
    stroke([[-.181,side*.263],spine(0),spine(.12)]);
    for(let i=0;i<3;i++) {
      const a=-.142+.014*i;
      stroke([[a,side*.054],[a+.003,side*.083],[a,side*(.136-.016*i)]],graphite,.0011);
    }
  }
  // A cedar pencil, sharpened at the end towards the glass.
  const lead=(a,r)=>[x+a,y-.392-.12*a,top+.009,r];
  rod([lead(-.167,.009),lead(.13,.009)],sage,'paper',6);
  rod([lead(.13,.009),lead(.154,.003)],straw,'paper',6);
  rod([lead(.154,.003),lead(.16,.0005)],graphite,'paper',6);
}
