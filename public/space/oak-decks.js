import {highBridgeHeight, CANOPY} from '../../shared/oak-rooms.js';

const timber = [.8,.6,.42], worn = [1.31,1.12,.86], shadow = [.3,.2,.14];
// A04. Fit the boards crosswise over two stringers, with a bearing where each
// meets a landing. The High Bridge has the walker's fixed sag and no sway.
export function crossing({box, face, rod}, room) {
  const [w,e,s,n] = room.bounds;
  const height = room.id === '24' ? highBridgeHeight : () => room.base;
  const point = (x,y) => [x,y,height(x)];
  const boards = 64, step = (e-w)/boards;
  for (let i=0; i<boards; i++) {
    const x=w+i*step, z=height(x), dz=height(x+step)-z;
    const span = [step,0,dz], across = [0,n-s,0];
    face(point(x,s),span,across,[0,0,1],i%2 ? timber : [1,.81,.55],'oak-floor');
    face([x,s,z-.095],span,across,[0,0,-1],shadow);
    for (const y of [s,n]) face(point(x,y),span,[0,0,-.095],[0,y===s?-1:1,0],timber);
  }
  for (const y of [s+.18,n-.18]) {
    rod(Array.from({length:boards+1},(_,i)=>{
      const x=w+i*step;
      return [x,y,height(x)-.135,.069];
    }),shadow);
  }
  for (const x of [w+.08,e-.08]) box(x,(s+n)/2,height(x)-.15,.16,n-s+.12,.22,timber);
}

// Rail runs are interrupted only at walkable cuts. Follow the actual deck
// curve beneath the posts, including the short pieces on either side of a spur.
export function guards({box,rod},room) {
  const [w,e,s,n] = room.bounds;
  const height = room.id === '24' ? highBridgeHeight : () => room.base;
  for (const [edge,fixed,start,end,horizontal] of [
    ['west',w,s,n,false], ['east',e,s,n,false], ['north',n,w,e,true], ['south',s,w,e,true]
  ]) {
    function rail(a,b) {
      if (b-a<.005) return;
      const count=Math.ceil((b-a)/.64);
      const points=Array.from({length:count+1},(_,i)=>{
        const u=a+(b-a)*i/count;
        const [x,y]=horizontal?[u,fixed]:[fixed,u];
        const z=height(x);
        box(x,y,z+.5,.068,.068,1.03,timber);
        return [x,y,z];
      });
      for (const h of [.4,1]) rod(points.map(([x,y,z])=>[x,y,z+h,h===1?.05:.026]),h===1?worn:timber);
    }
    let cursor=start;
    for (const [u,width,kind] of room[edge] ?? []) {
      if (kind) continue;
      rail(cursor,u-width/2);
      cursor=u+width/2;
    }
    rail(cursor,end);
  }
}

// Lantern Walk is open to the branch above. The original lantern hangs
// between two posts, rather than on an invisible roof.
export function lanternBeam({box},room) {
  const [w,e,s,n]=room.bounds;
  for (const x of [w,e]) box(x,(s+n)/2,room.base+1.46,.1,.1,2.92,shadow);
  box((w+e)/2,(s+n)/2,room.top-.055,e-w,.1,.11,timber);
}
