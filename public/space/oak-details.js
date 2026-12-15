import {sheet} from './geometry.js';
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
    block(-.23,0,1.14,.08,d,2.28,bark);
    for (const b of [-1,0,1]) block(0,b*(d/2-.04),1.14,w,.08,2.28,walnut);
    for (let row = 0; row <= 5; row++) {
      const h = .11 + row * .42;
      block(0,0,h,w,d,.06,straw);
      if (row === 5) break;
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

// A fork and two smaller forks above three roots. The root door uses this same carving.
// 'face' is the y coordinate of the wood surface, 'out' points toward the visitor.
export function branchCarving({rod}, x, face, z, out = -1) {
  const cut = (points, tint = straw) => rod(points.map(([a,h,r]) => [x+a, face+out*.008, z+h, r]), tint);
  const ring = Array.from({length: 33}, (_,i) =>
    [.41*Math.sin(i*Math.PI/16), .41*Math.cos(i*Math.PI/16), .015]);
  cut(ring, brass);
  cut([[0,-.34,.016],[-.018,-.18,.05],[.023,.015,.035],[0,.31,.008]]);
  for (const s of [-1,1]) {
    cut([[-.014,-.17,.032],[s*.12,-.21,.022],[s*.22,-.28,.009]]);
    cut([[.018,-.03,.033],[s*.16,.09,.023],[s*.21,.27,.008]]);
    cut([[s*.16,.09,.021],[s*.32,.15,.008]]);
  }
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

// Furniture on the open boughs. Each piece fits its authored, collision-checked footprint.
export function furnishCanopy({box, rod}, id, [x, y, w, d], z) {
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
    // A pair of trellises and espaliered fruit trees lead onto the high bridge.
    block(0,0,.235,w,d,.47,walnut);
    block(0,0,.47,w-.09,d-.1,.045,bark);
    for (const h of [.1,.4]) block(0,0,h,w,d,.06,brass);
    for (const b of [-1,1]) {
      for (const u of [-.74,.74]) post(-.42,b+u,.44,.034,2.36,.034,walnut);
      for (const h of [1.03,1.56,2.1]) block(-.42,b,h,.046,1.56,.042,straw);
      post(-.09,b,.45,.088,2.28,.018,walnut);
      for (let i = 0; i < 3; i++) for (const s of [-1,1]) {
        const h = 1.03+i*.51;
        line([[-.09,b,h-.14,.041],[-.17,b+s*.3,h,.026],[-.29,b+s*.72,h+.1,.016]],walnut);
        for (let j = 0; j < 4; j++) {
          const u = b+s*(.17+j*.16);
          line([[-.26,u,h,.02],[.013,u,h+.13,.105],[.19,u+s*.1,h+.2,.009]], (i+j)%2 ? fern : sage);
          if ((i+j)%3 === 0) post(.065,u,h-.017,.066,h+.093,.055,rust);
        }
      }
    }
  } else if (id === 'perch') {
    post(0,0,0,.105,1.25,.05,walnut);
    block(0,0,1.24,w,d,.07,bark);
    for (const sign of [-1,1]) {
      post(0,sign*.26,1.25,.022,1.63,.022,straw);
      line([[-.16,sign*.26,1.62,.029],[0,sign*.26,1.76,.029],[.16,sign*.26,1.62,.029]],walnut);
    }
    for (let i = -3; i <= 3; i++) block(i*.053,0,1.77-.041*Math.abs(i),.066,d,.046,rust);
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
  } else if (id === 'crownBench') {
    // A low seat cut around the fork, with an old bough rising behind its back.
    for (const b of [-.98,.98]) for (const a of [-.07,.31]) post(a,b,0,.063,.41,.054,bark);
    for (let i = 0; i < 4; i++) block(-.09+i*.147,0,.445,.14,d,.084,straw);
    for (const b of [-.99,0,.99]) block(-.135,b,.77,.084,.071,.73,walnut);
    for (const h of [.77,.955]) block(-.112,0,h,.077,d,.16,straw);
    line([[-.23,-.32,0,.213],[-.28,-.15,.84,.165],[-.29,-.27,1.84,.146],[-.28,-.86,2.62,.107],[-.27,-1.2,3.05,.061]],straw,'bark');
    line([[-.29,-.22,1.55,.141],[-.285,.41,2.06,.11],[-.225,1.14,2.34,.064]],straw,'bark');
  }
}

// A shallow pierced lantern, fixed to the back wall. The same iron caps and
// handle identify it on the way down. Light weights are assigned by the room.
function lantern(rod, x, y, z, across) {
  const point = (a,h,r) => [x+a*across[0], y+a*across[1], z+h, r];
  const column = (profile, tint) => rod(profile.map(([h,r]) => point(0,h,r)), tint);
  column([[-.125,.036],[-.08,.045],[.08,.045],[.125,.036]], [8.6,4.9,1.62]);
  column([[-.165,.003],[-.133,.052],[-.106,.052]], brass);
  column([[.105,.052],[.127,.052],[.178,.011]], brass);
  for (const s of [-1,1]) rod([point(s*.047,-.128,.008),point(s*.047,.127,.008)], ink);
  rod(Array.from({length: 17}, (_,i) => point(.046*Math.sin(i*Math.PI/8),.2+.046*Math.cos(i*Math.PI/8),.007)), bark);
}

// The outer face of this slab is the last plane of the world. Even the iron
// straps, small pull ring and worn carving stay on the visitor's side of it.
export function rootDoor(kit) {
  const {box, rod} = kit, floor = spiralHeight(72), wall = -4.7;
  const block = (x,y,h,w,d,height,tint) => box(x,wall+y,floor+h,w,d,height,tint);
  block(0,.01,1.1,1.2,.02,2.2,ink);
  for (let i = -3; i <= 3; i++) {
    block(i*1.2/7,.035,1.1,1.2/7-.005,.03,2.19,[.78+.16*Math.cos(i*4),.45,.24]);
  }
  // A smoke-dark inset picks out the three roots of the same fork as in 20.
  block(0,.055,1.34,.91,.012,.91,bark);
  branchCarving(kit,0,wall+.061,floor+1.34,1);
  for (const h of [.36,1.97]) {
    block(.22,.066,h,.76,.03,.092,ink);
    block(.548,.082,h,.061,.053,.188,ink);
    for (const a of [-.11,.17,.45]) {
      rod([[a,wall+.079,floor+h,.017],[a,wall+.096,floor+h,.012]],brass);
    }
  }
  block(-.427,.061,.88,.11,.025,.165,ink);
  block(-.427,.088,.915,.05,.05,.04,brass);
  rod(Array.from({length: 25}, (_,i) => [-.427+.066*Math.sin(i*Math.PI/12),
    wall+.101, floor+.85+.066*Math.cos(i*Math.PI/12), .012]), brass);
  for (const x of [-.9,.9]) {
    block(x,.015,1.62,.145,.03,.43,bark);
    block(x,.048,1.84,.045,.074,.025,ink);
    lantern(rod, x,wall+.071,floor+1.6,[1,0]);
  }
}

// A07. All decoration follows the landing's radial frame. The broad leaves of the
// ledger are propped on the Keeper's shallow writing shelf, inside its 18 cm depth.
export function nicheDetails({box, rod, lit, THREE}, {id, step, z}) {
  const at = (a,h,r,depth = .05) => [...spiralPoint(step,3.9-depth,a), z+h, r];
  lantern(rod, ...spiralPoint(step,3.829,.57), z+1.8, spiralPoint(step,0,1));
  rod([at(.57,2.02,.015,.015), at(.57,2.02,.015,.09)], ink);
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
