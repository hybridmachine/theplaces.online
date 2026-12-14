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
