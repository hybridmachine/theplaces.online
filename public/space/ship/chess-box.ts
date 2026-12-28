import type * as THREE from 'three';
import type {BrowserStorage} from '../../visit-memory.ts';
import type {InteriorLight} from '../interior/model.ts';
import type {DeckFrame,ShipArt} from './model.ts';
// The captain's chess box on the window seat. Asked for only while the chess
// set is switched on, and it never asks for the game itself. The leaves come
// from the same measurements as the island, whose place the opened box takes.
import {BOX,BOX_COLOURS,CHESS_BOX,CHESS_KEY,ROSE,TILE,boxToShip,gameWaits,leafPlanks,roseRim,slotOf} from '../../../shared/lakeside-chess.ts';
import {V,toThree} from '../geometry.ts';
import {createInteriorLight} from '../interior/light.ts';
import {cabinDials,daylight,shipLighting} from './lighting.ts';

type Point=[number,number,number];
type Span=readonly [number,number];
type Wood='x' | 'z' | null;

// The lid turns just above the lips, so the brass on the two leaves never quite meets.
const PIVOT=BOX.lip+.015, AJAR=4/180;
// A bed tray, level over the domed cushion. The ends stand up a little and
// carry the handles. An apron hides the hollow beneath, with a foot at each
// corner pressed into the cushion.
const TRAY={top:BOX.bottom-.004,under:-1.004,x:5.89,z:4.88,wall:.17,lip:-.5,apron:-1.42,foot:-2.72,handle:.11};

// What can be pressed: tray and box, from the foot of the apron to the lid's
// near edge when it rests ajar, and a hair over, so that the surfaces lie inside.
function pressed() {
  const {centre:[s,p],scale,reach}=CHESS_BOX, slack=.05, tilt=AJAR*Math.PI;
  const top=PIVOT+(PIVOT-BOX.bottom)*Math.cos(tilt)+BOX.z*Math.sin(tilt), middle=(top+TRAY.apron)/2;
  const half=[TRAY.z,TRAY.x+TRAY.handle,(top-TRAY.apron)/2].map(v=>(v+slack)*scale);
  return {surface:'living',at:[s,p,boxToShip([0,middle,0])[2]],half,reach};
}
export const chessTarget=pressed();

// Teak boards on the ship's sheet: how many, and their mean colour, which is taken back out of whatever wears them.
const BOARDS=8, TEAK=[.528,.46,.39];
// How much light gets under the lid when it is down, and how far it has lifted, of half a turn, when all of it does.
const GLOOM=.16, CLEAR=.42;

/** Whether an unfinished game is kept in this browser. */
export function waitingGame(storage: Pick<BrowserStorage,'getItem'> | null | undefined) {
  try { return gameWaits(storage?.getItem(CHESS_KEY)); } catch { return false; }
}

// Writes shapes in the box's own units. The weights of the cabin's light are
// worked out as deck-batches.ts does, where the finished box lies.
function carver(THREE: typeof import('three'),mapped: boolean,poses: readonly ((p: Point) => Point)[]) {
  const position: number[]=[],normal: number[]=[],color: number[]=[],uv: number[]=[],light: number[]=[],index: number[]=[];
  const tints=new Map<number,number[]>();
  let cut=0;
  function tint(hex: number) {
    let c=tints.get(hex);
    if(!c) {
      const {r,g,b}=new THREE.Color(hex);
      tints.set(hex,c=[r,g,b].map((v,i)=>mapped?v/TEAK[i]:v));
    }
    return c;
  }
  function weigh(p: Point,n: Point) {
    let day=0,lamp=0;
    for(const pose of poses) {
      const o=pose([0,0,0]),e=pose(n);
      const [s,q,h]=boxToShip(pose(p)), [nx,ny,nz]=[e[0]-o[0],e[1]-o[1],e[2]-o[2]];
      const shade=.48+.37*Math.abs(ny)+.23*nz+.115*nx+.08*ny;
      const pool=.95/(1+.7*((s%4.5-1.5)**2+(Math.abs(q)-2.6)**2));
      const join=.65+.35*Math.min(1,Math.max(0,(h+2.45)/.45));
      day=Math.max(day,(.26+.115*Math.abs(q))*shade*join);
      lamp=Math.max(lamp,(.46+.76*pool*pool)*shade*join);
    }
    light.push(day,lamp,0,0);
  }
  /** A flat face, counterclockwise from outside. `shade` darkens the corners that light does not reach. */
  function face(points: readonly Point[],hex: number,{along=null,shade=[]}: {along?: Wood; shade?: readonly number[]}={}) {
    const first=position.length/3, c=tint(hex);
    const [x,y,z]=V.norm(V.cross(V.sub(points[1],points[0]),V.sub(points[2],points[0])));
    // Cut from between the joints, which fall 19/30 further along on each board of the sheet.
    const board=cut%BOARDS, start=.603+board*19/30+.5+(cut*.377%1-.5)*.6;
    // Across the grain, on whichever way the face lies.
    const across=(p: Point)=>along==='x'?(Math.abs(y)>.5?p[2]:p[1]):(Math.abs(y)>.5?p[0]:p[1]);
    const spans=points.map(across), middle=(Math.max(...spans)+Math.min(...spans))/2;
    const ends=points.map(p=>along==='x'?p[0]:p[2]), centre=(Math.max(...ends)+Math.min(...ends))/2;
    const fit=Math.min(.07,.62/BOARDS/Math.max(.001,Math.max(...spans)-Math.min(...spans)));
    points.forEach((p,i)=>{
      const k=shade[i]??1;
      position.push(...p);normal.push(x,y,z);color.push(c[0]*k,c[1]*k,c[2]*k);
      weigh(p,[x,y,z]);
      if(along) uv.push(start+(ends[i]-centre)*.022,(board+.5)/BOARDS+(across(p)-middle)*fit);
      else uv.push(.31+p[0]*.0006,6.5/BOARDS+p[2]*.0006);
    });
    for(let i=2;i<points.length;i++) index.push(first,first+i-1,first+i);
  }
  /** `faces` leaves out what can never be seen: t(op), u(nder), l(eft), r(ight), n(ear) and f(ar). */
  function plank([a,b]: Span,[c,d]: Span,[e,f]: Span,hex: number,along: Wood=null,faces='tulrnf',shade=1) {
    const o={along,shade:[shade,shade,shade,shade]};
    cut++;
    if(faces.includes('t')) face([[a,d,f],[b,d,f],[b,d,e],[a,d,e]],hex,o);
    if(faces.includes('u')) face([[a,c,e],[b,c,e],[b,c,f],[a,c,f]],hex,o);
    if(faces.includes('n')) face([[a,c,f],[b,c,f],[b,d,f],[a,d,f]],hex,o);
    if(faces.includes('f')) face([[b,c,e],[a,c,e],[a,d,e],[b,d,e]],hex,o);
    if(faces.includes('r')) face([[b,c,f],[b,c,e],[b,d,e],[b,d,f]],hex,o);
    if(faces.includes('l')) face([[a,c,e],[a,c,f],[a,d,f],[a,d,e]],hex,o);
  }
  /** Turned round an axis that runs towards +z from `at`. Each ring is [radius, how far along, colour]. */
  function turn(at: Point,rings: readonly (readonly [number,number,number])[],sides: number,{axis='z',shade=1}: {axis?: 'x' | 'z'; shade?: number}={}) {
    const on=([r,l]: readonly number[],i: number): Point=>{
      const a=i/sides*2*Math.PI, u=Math.cos(a)*r,v=Math.sin(a)*r;
      return axis==='z'?[at[0]+u,at[1]+v,at[2]+l]:[at[0]+l,at[1]+u,at[2]+v];
    };
    for(let j=1;j<rings.length;j++) for(let i=0;i<sides;i++) {
      const [p,q]=[rings[j-1],rings[j]];
      const points=[on(p,i),on(p,i+1),on(q,i+1),on(q,i)];
      face(p[0]===0?[points[0],points[2],points[3]]:q[0]===0?points.slice(0,3):points,q[2],{shade:[shade,shade,shade,shade]});
    }
  }
  /** A star lying flat, cut to a ridge. */
  function rose([x,y,z]: Point,{outer,inner,ridge}: {outer: number; inner: number; ridge: number},up=1) {
    const rim=roseRim(outer,inner).map(([a,b]): Point=>[x+a,y,z-b*up]);
    for(let i=0;i<16;i++) face([[x,y+ridge*up,z],rim[i+1],rim[i]],BOX_COLOURS.brass);
  }
  return {
    face,plank,turn,rose,
    get count(){return index.length;},
    /** Fills in the geometry, measured from `y`, the height of whatever it turns about. */
    *build(g: THREE.BufferGeometry,y=0) {
      const put=(name: string,values: number[],n: number)=>g.setAttribute(name,new THREE.Float32BufferAttribute(values,n));
      put('position',position.map((v,i)=>i%3===1?v-y:v),3);put('normal',normal,3);put('color',color,3);
      yield;
      put('uv',uv,2);put('light',light,4);
      put('spill',new Array<number>(position.length/3*2).fill(0),2);
      g.setIndex(index);
      yield;
    }
  };
}
type Carver=ReturnType<typeof carver>;

// Boarding is put together between frames. Each of these stops often enough
// that no part of the box holds one up.
function* leaf(kit: Carver,side: 1 | -1) {
  for(const {x,y,z,of,along} of leafPlanks(side)) kit.plank(x,y,z,BOX_COLOURS[of],of==='mahogany'?along:null);
  yield;
  for(const across of [-1,1]) kit.rose([across*ROSE.at[0],ROSE.at[1],side*ROSE.at[2]],ROSE);
  for(const half of [0,1] as const) for(let i=0;i<16;i++) {
    const [x,y,z]=slotOf(half,i);
    if(Math.sign(z)!==side) continue;
    // Lost pieces lie in hollows pressed into the velvet.
    const rim=Array.from({length:17},(_,j): Point=>[x+.29*Math.cos(j/8*Math.PI),y+.003,z-.29*Math.sin(j/8*Math.PI)]);
    for(let j=0;j<16;j++) kit.face([[x,y+.003,z],rim[j],rim[j+1]],BOX_COLOURS.velvet,{shade:[.88,.66,.66]});
    if(i%4===3) yield;
  }
  for(let at=0;at<32;at++) {
    const file=at&7,rank=(at>>3)+(side>0?0:4), x=file-3.5,z=3.5-rank, pale=(file+rank)%2===1;
    kit.plank([x-TILE,x+TILE],[-.03,0],[z-TILE,z+TILE],pale?BOX_COLOURS.honey:BOX_COLOURS.seaGreen,pale?'z':'x','tlrnf');
    if((at&7)===7) yield;
  }
}

// What shows when it is shut: the compass of the rims, larger, in a band of the squares inside.
function* lidInlay(kit: Carver) {
  const {honey,seaGreen}=BOX_COLOURS, y=BOX.bottom-.006, middle=-BOX.z/2, size=.4, half=size/2-.008;
  kit.rose([0,BOX.bottom,middle],{outer:.95,inner:.28,ridge:.014},-1);
  const across=23,deep=9;
  for(let i=0;i<across;i++) {
    for(let j=0;j<deep;j++) {
      if(i && j && i<across-1 && j<deep-1) continue;
      const x=(i-(across-1)/2)*size,z=middle+(j-(deep-1)/2)*size, pale=(i+j)%2===0;
      kit.plank([x-half,x+half],[y,BOX.bottom],[z-half,z+half],pale?honey:seaGreen,pale?'z':'x','u');
    }
    if(i%8===7) yield;
  }
}

function tray(kit: Carver) {
  const {top,under,x,z,wall,lip,apron,foot,handle}=TRAY, wood=BOX_COLOURS.mahogany, shade=.5;
  kit.plank([-x+wall,x-wall],[under,top],[-z,z],wood,'x','tunf',shade);
  for(const side of [-1,1]) {
    const end: Span=side>0?[x-wall,x]:[-x,-x+wall];
    kit.plank(end,[under,lip],[-z,z],wood,'z','tulrnf',shade);
    kit.plank(end,[foot,under],[-z+.3,z-.3],wood,'z','lrnf',shade*.75);
    // Brass bails, flat against the ends.
    const out: Span=side>0?[x,x+handle]:[-x-handle,-x], bar=(a: Span,b: Span)=>kit.plank(out,a,b,BOX_COLOURS.brass);
    bar([-.72,-.62],[-1.1,-1]);bar([-.72,-.62],[1,1.1]);bar([-.82,-.74],[-1.1,1.1]);
    for(const near of [-1,1]) {
      const at=near*(z-.17), leg: Span=side>0?[x-.95,x-wall]:[-x+wall,-x+.95];
      kit.plank(leg,[foot,under],[at-.1,at+.1],wood,'z','lrnf',shade*.75);
    }
  }
  for(const near of [-1,1]) {
    const at=near*(z-.17);
    kit.plank([-x+.95,x-.95],[apron,under],[at-.07,at+.07],wood,'x','unf',shade*.8);
  }
}

// A light pawn left lying across the near lip, his foot inside and his head out.
// Darker than on the board, or the sun at the windows would bleach him.
function pawn(kit: Carver) {
  const P=0xefc98d,R=0xcfa367, along=4.262;
  kit.turn([1.5,.207,along],[[0,0,P],[.263,0,P],[.285,.034,P],[.24,.078,P],[.22,.13,P],[.165,.17,P],[.128,.224,P],
    [.143,.24,R],[.126,.262,R],[.143,.285,R],[.126,.308,R],[.139,.33,R],[.117,.352,R],
    [.14,.4,P],[.226,.45,P],[.236,.482,P],[.21,.548,P],[.12,.6,P],[0,.618,P]],14,{shade:.6});
}

// Dims whatever the lid covers, and gives it back its light as the lid lifts.
// `y` is the height the shape was measured from.
function underLid({attributes:{position,normal,light}}: THREE.BufferGeometry,y=0) {
  const inside=Array.from({length:position.count},(_,i)=>i).filter(i=>{
    const x=Math.abs(position.getX(i)),z=Math.abs(position.getZ(i));
    return position.getY(i)+y>BOX.velvet-.03 && z<BOX.z+.015 && (normal.getY(i)>.5 || x<BOX.wall+.001 && z<BOX.z-.09);
  });
  const full=inside.map(i=>[light.getX(i),light.getY(i)]);
  let last=1;
  return (share: number)=>{
    if(share===last) return;
    last=share;
    inside.forEach((i,j)=>light.setXY(i,full[j][0]*share,full[j][1]*share));
    light.needsUpdate=true;
  };
}

export type ChessBox=ReturnType<typeof createChessBox>;
/** The whole box at once, for whoever has no frames to keep up. */
export function createChessBox(...args: Parameters<typeof buildChessBox>) {
  const build=buildChessBox(...args);
  let result;
  do result=build.next(); while(!result.done);
  return result.value;
}

/** The box, a little at a time. Stopped part way, it leaves nothing behind. */
export function* buildChessBox(THREE: typeof import('three'),{art}: {art?: Pick<ShipArt,'surfaces'> | null}) {
  const map=art?.surfaces??null;
  const still=(p: Point)=>p, shut=([x,y,z]: Point): Point=>[x,2*PIVOT-y,-z];
  const near=carver(THREE,!!map,[still]), far=carver(THREE,!!map,[still,shut]);
  yield* leaf(near,1);
  tray(near);
  yield;
  // The hinge pins, a hair shorter than the plates they join.
  const {brass}=BOX_COLOURS;
  for(const side of [-1,1]) near.turn([side*4.155-.113,-.004,0],[[0,0,brass],[.03,0,brass],[.03,.226,brass],[0,.226,brass]],8,{axis:'x'});
  const pawnless=near.count;
  pawn(near);
  yield;
  yield* leaf(far,-1);
  yield* lidInlay(far);
  const light=createInteriorLight(THREE,{rooms:1}), shapes: THREE.BufferGeometry[]=[];
  let box;
  try {
    const shape=()=>{ const g=new THREE.BufferGeometry(); shapes.push(g); return g; };
    const base=shape(), lid=shape();
    yield* near.build(base);
    yield* far.build(lid,PIVOT);
    const nearShadow=underLid(base);
    yield;
    const shadows=[nearShadow,underLid(lid,PIVOT)];
    yield;
    box=assembled(THREE,{base,lid,map,light,pawnless,shadows});
    return box;
  } finally {
    if(!box) { for(const g of shapes) g.dispose(); light.dispose(); }
  }
}

interface BoxParts {
  base: THREE.BufferGeometry; lid: THREE.BufferGeometry; map: THREE.Texture | null; light: InteriorLight;
  /** How much of the base is drawn when no game waits. */
  pawnless: number;
  shadows: readonly ((share: number) => void)[];
}
function assembled(THREE: typeof import('three'),{base:nearShape,lid:farShape,map,light,pawnless,shadows}: BoxParts) {
  const receivers=shipLighting();
  let material: THREE.MeshBasicMaterial=light.material({map,sheen:.12,gloss:45}),flat=false;
  receivers.shade(material);
  const base=new THREE.Mesh(nearShape,material), lid=new THREE.Mesh(farShape,material), group=new THREE.Group();
  base.name='ship/chess-box';lid.name='ship/chess-lid';group.name='chess-box';
  lid.position.y=PIVOT;
  group.add(base,lid);
  // What the island is drawn in becomes ship metres: x to port, z to the cabin.
  group.position.set(...toThree(CHESS_BOX.centre));
  group.rotation.y=Math.PI/2;
  group.scale.setScalar(CHESS_BOX.scale);

  function set({open,waiting}: {open: number; waiting: boolean}) {
    const t=Number.isFinite(open)?Math.min(1,Math.max(0,open)):0, rest=waiting?AJAR:0, lifted=rest+(1-rest)*t;
    lid.rotation.x=Math.PI*(1-lifted);
    // Opened out, it is the island's twin, where that pawn is back in his place.
    base.geometry.setDrawRange(0,waiting && t<1?Infinity:pawnless);
    for(const shadow of shadows) shadow(GLOOM+(1-GLOOM)*Math.min(1,lifted/CLEAR));
  }
  set({open:0,waiting:false});
  return {
    group,scene:group,get lit(){return !flat;},
    /** `open` runs from shut, or ajar when a game waits, to flat on the tray. */
    set,
    /** Light it as the cabin round it is. `seen` is whether any of the cabin is. */
    update(frame: DeckFrame,seen: boolean) {
      const {variant='final'}=frame;
      group.visible=seen && variant!=='bare' && variant!=='lit';
      if(!group.visible || flat) return;
      const day=daylight(frame);
      receivers.set(day,frame);
      light.set(cabinDials(day));
    },
    fallBack() {
      if(flat) return;
      flat=true;
      material=new THREE.MeshBasicMaterial({vertexColors:true,map});
      base.material=lid.material=material;
      light.dispose();
    },
    dispose() {
      base.geometry.dispose();lid.geometry.dispose();
      if(flat) material.dispose();
      else light.dispose();
      group.clear();
    }
  };
}
