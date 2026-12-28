import {required} from './guards.ts';
// Metres [s,p,h], stern towards bow, positive to port. A polygon edge
// marks the *inside* of the finished guard or hull lining. Zero is midships.
import {SHIP_STATIONS, SHIP_MASTS, SHIP_RECIPE, recipeToShip} from './lakeside-ship.ts';

function freeze<T>(x: T): T {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) {
    for (const child of Object.values(x)) freeze(child);
    Object.freeze(x);
  }
  return x;
}
export const GUARD = .06;
export const HEADROOM = 2.20;
const stations = SHIP_STATIONS.map(([x,r,z]) => recipeToShip([x,r*SHIP_RECIPE.deckFraction,z]));
const ends = {weather:[0,43], living:[0,33.5], hold:[2,36.6], lookout:[14.95,17.05]};
const heights: Record<string, number> = {weather:0,living:-2.45,hold:-4.90,lookout:8.76};
export const STEPS = freeze([
  {s:5.4,before:.36,after:.18}, {s:5.85,before:.18,after:0},
  {s:32,before:0,after:.18}, {s:32.45,before:.18,after:.36}
]);

// The netted walk takes over where the deck alone no longer carries a
// 1.50 m clear strip. The outer jibboom beyond s=43 is inaccessible.
const [x0,r0] = stations[7], [x1,r1] = stations[8];
const net = x0 + (.75+.13-r0)*(x1-x0)/(r1-r0);
export function halfWidth(surface: string,s: number) {
  if (surface === 'lookout') return 1.25;
  if (s >= net) return .75;
  const i = Math.max(1,stations.findIndex(([x])=>x>=s));
  const [a,p] = stations[i-1], [b,q] = stations[i];
  return p+(s-a)*(q-p)/(b-a)-.13-(surface === 'weather' ? 0 : surface === 'living' ? .05 : .20);
}
const cuts = [...stations.map(([s])=>s), net, ...Object.values(ends).flat(), ...STEPS.map(t=>t.s)]
  .map(x=>Number(x.toFixed(10))).sort((a,b)=>a-b);
export const DECKS = freeze(Object.fromEntries(Object.entries(ends).map(([id,[s0,s1]])=>{
  const sections = id==='lookout' ? [s0,s1] : [...new Set(cuts.filter(x=>x>=s0 && x<=s1))];
  const starboard = sections.map(s=>[s,-halfWidth(id,s)]);
  const polygon = [...starboard,...sections.reverse().map(s=>[s,halfWidth(id,s)])];
  const edges = polygon.map((from,i)=>({from,to:polygon[(i+1)%polygon.length]}));
  return [id,{id,h:heights[id],s0,s1,polygon,edges}];
})));

function flight(letter: string,upper: boolean,entrance: number,landing: number) {
  const id = letter+(upper?'-upper':'-lower');
  const [top,bottom] = upper ? ['weather','living'] : ['living','hold'];
  const [p0,p1] = upper ? [1.06,2.16] : [2.30,3.35];
  // s0 and s1 are ordered by descent. Tread boxes always have increasing limits.
  const [s0,s1] = upper ? [entrance,landing] : [landing,entrance];
  const rises = 13, rise = (heights[top]-heights[bottom])/rises;
  const going = Math.abs(s1-s0)/(rises-1), ds = Math.sign(s1-s0)*going;
  const treads = Array.from({length:rises-1},(_,i)=>{
    const a = s0+i*ds, b = a+ds;
    return {s0:Math.min(a,b),s1:Math.max(a,b),p0,p1,h:heights[top]-(i+1)*rise};
  });
  // The finished cut runs beyond the bottom step. A broad visitor still on
  // the rake can then approach the lower ceiling without clipping its edge.
  const cutEnd = s1 + Math.sign(ds)*.30;
  return {id,top,bottom,s0,s1,cutEnd,p0,p1,rises,rise,going,treads};
}
export const FLIGHTS = freeze(([['A',7.4,10.16],['B',30.4,27.64]] as const).flatMap(([id,a,b])=>
  [flight(id,true,a,b),flight(id,false,a,b)]));
/** The great cabin's carpet, which lies a little proud of the deck. Its fringe goes on beyond each end. */
export const CARPET = freeze({surface:'living',s0:1.52,s1:5.14,p0:-1.44,p1:1.44,h:-2.444,fringe:.085});
export function deckHeight(surface: string,s: number) {
  if (surface==='weather') return STEPS.find(step=>s<step.s)?.before ?? required(STEPS.at(-1), 'bow step').after;
  if (DECKS[surface]) return DECKS[surface].h;
  const f = FLIGHTS.find(f=>f.id===surface);
  if (!f) return NaN;
  const fraction = Math.min(1,Math.max(0,(s-f.s0)/(f.s1-f.s0)));
  return heights[f.top] - fraction*f.rises*f.rise;
}

// The rooms of each deck from stern to bow, each running up to `to`. Where a passage has a cabin on each
// side, the cabins start CABIN_SIDE metres either side of midships.
export const CABIN_SIDE = 2;
export interface RoomRun {room: string; to: number; port?: string; starboard?: string}
export const ROOM_RUNS: Readonly<Record<'weather' | 'living' | 'hold', readonly RoomRun[]>> = freeze({
  weather: [{room:'01',to:5.85}, {room:'02',to:32}, {room:'03',to:Infinity}],
  living: [{room:'05',to:6}, {room:'lobby-a',to:11.6}, {room:'corridor-a',to:17,port:'06',starboard:'07'},
    {room:'08',to:23}, {room:'corridor-b',to:26.2,port:'09',starboard:'10'}, {room:'lobby-b',to:Infinity}],
  hold: [{room:'11',to:12}, {room:'12',to:32.1}, {room:'13',to:Infinity}],
});

export function roomAt(surface: string,[s,p]: readonly number[]) {
  if (surface==='lookout') return '04';
  if (surface!=='weather' && surface!=='living' && surface!=='hold') return null;
  const runs = ROOM_RUNS[surface];
  const run = required(runs.find(r => s<r.to) ?? runs.at(-1), 'deck room');
  if (run.port && p>=CABIN_SIDE) return run.port;
  return run.starboard && p<=-CABIN_SIDE ? run.starboard : run.room;
}

export interface ShipBox {surface: string; id: string; kind: string; s0: number; s1: number; p0: number; p1: number; h: number; height: number}
export interface ObstacleOptions {travel?: string; centerS?: number; radius?: number}
export interface ShipObstacle extends ShipBox, ObstacleOptions {room: string | null}
export interface ShipOpening extends ShipBox {from: string; to: string}
const solids: ShipObstacle[] = [], links: ShipOpening[] = [];
function obstacle(surface: string,id: string,kind: string,s0: number,s1: number,p0: number,p1: number,height: number,extra: ObstacleOptions={}) {
  const s=(s0+s1)/2, p=(p0+p1)/2;
  solids.push({surface,id,room:roomAt(surface,[s,p]),kind,s0,s1,p0,p1,h:deckHeight(surface,s),height,...extra});
}
function opening(surface: string,id: string,kind: string,from: string,to: string,s0: number,s1: number,p0: number,p1: number,h: number,height: number) {
  links.push({surface,id,kind,from,to,s0,s1,p0,p1,h,height});
}
for (const f of FLIGHTS) {
  const [a,b] = f.s0<f.cutEnd ? [f.s0,f.cutEnd] : [f.cutEnd,f.s0];
  const middle = [(a+b)/2,(f.p0+f.p1)/2];
  opening(f.top,f.id,'stair',required(roomAt(f.top,middle), 'stair room'),required(roomAt(f.bottom,middle), 'stair room'),a,b,f.p0,f.p1,heights[f.top],0);
}
for (const [s,from,to] of [[5.85,'01','02'],[32,'02','03']] as const) {
  const w=halfWidth('weather',s);
  opening('weather','deck-'+s,'passage',from,to,s,s,-w,w,.18,20);
}
opening('weather','aloft','passage','02','04',14.95,17.05,-1.25,1.25,8.76,0);
opening('weather','mess-grating','grating','02','08',20.8,22.4,1.2,2.8,0,0);
opening('living','cargo-grating','grating','08','12',18,19.6,-3.45,-2.2,-2.45,0);
opening('hold','well','well','13','sky',34.32,35.68,-.68,.68,-4.90,0);
opening('living','stern','window','05','sky',0,0,-2.4,2.4,-1.67,1.28);
for (const [id,s,sign] of [['lamp',2.6,1],['chart-window',14.4,1],['study-window',14.4,-1],
  ['galley-window',24.6,1],['berth-window',24.6,-1]] as const) {
  const p=sign*halfWidth('living',s);
  opening('living',id,'window',required(roomAt('living',[s,p]), 'porthole room'),'sky',s-.6,s+.6,p,p,-1.55,1.08);
}

// Sliding doors retract into the flanking panels. Apertures below are
// *finished* widths with the leaves fully open. No swing reaches the landings.
for (const [surface,s,from,to] of [
  ['living',6,'05','lobby-a'],['living',11.6,'lobby-a','corridor-a'],
  ['living',17,'corridor-a','08'],['living',23,'08','corridor-b'],
  ['living',26.2,'corridor-b','lobby-b'],['hold',12,'11','12'],['hold',32.1,'12','13']
] as const) {
  const w=halfWidth(surface,s), id=surface+'-'+s;
  opening(surface,id,'door',from,to,s-.05,s+.05,-1.95,1.95,heights[surface],2.2);
  obstacle(surface,id+'-starboard','wall',s-.05,s+.05,-w,-1.95,2.45);
  if (s===23) {
    obstacle(surface,'hatch-sill','sill',22.95,23.05,2.42,3.76,.88);
    obstacle(surface,'hatch-aft','wall',22.95,23.05,1.95,2.42,2.45);
    obstacle(surface,'hatch-fore','wall',22.95,23.05,3.76,w,2.45);
    opening(surface,'serving','serving','08','09',22.95,23.05,2.42,3.76,-1.57,1.15);
  } else obstacle(surface,id+'-port','wall',s-.05,s+.05,1.95,w,2.45);
}
for (const [s0,s1,door,from,port,starboard] of [
  [11.65,16.95,14,'corridor-a','06','07'],[23.05,26.15,24.6,'corridor-b','09','10']
] as const) for (const [to,p0,p1] of [[port,1.95,2.05],[starboard,-2.05,-1.95]] as const) {
  obstacle('living',to+'-aft','wall',s0,door-.65,p0,p1,2.45);
  obstacle('living',to+'-fore','wall',door+.65,s1,p0,p1,2.45);
  opening('living',to+'-door','door',from,to,door-.65,door+.65,p0,p1,-2.45,2.2);
}

// Below decks the trunk continues upright. Above deck reserve its rake
// and hardware inside a conservative envelope through walking height.
for (const [i,m] of SHIP_MASTS.entries()) {
  const [centerS,radius] = recipeToShip([m.x0,m.r0,m.z0]);
  const r=radius+.10, label=['fore','main','mizzen'][i];
  for (const surface of ['weather','living','hold']) {
    const aft=surface==='weather' ? .20 : 0;
    obstacle(surface,surface+'-'+label,'mast',centerS-r-aft,centerS+r,-r,r,surface==='weather'?2.1:2.45,{centerS,radius});
  }
}
obstacle('weather','wheel','helm',3.0,3.55,-.72,.72,1.35);
obstacle('weather','stern-seat','bench',.48,1.05,-1.08,1.08,.52);
// Stow outboard of the 1.20 m starboard passage and aft of the knot walk.
// The chocks, contact shadow and unseen crew all follow the middle thwart.
export const LONGBOAT = freeze({s:11.125,p:-2.87,height:1.07});
obstacle('weather','longboat','boat',LONGBOAT.s-1.825,LONGBOAT.s+1.825,
  LONGBOAT.p-.78,LONGBOAT.p+.78,LONGBOAT.height);
obstacle('weather','windlass','windlass',34.25,35.05,-.05,1.27,1.02);
obstacle('weather','anchor','anchor',34.25,35.05,1.27,1.88,.63,{travel:'anchor'});

obstacle('living','window-seat','bench',.18,.85,-1.82,1.82,.52);
obstacle('living','writing-desk','desk',2.48,4.16,2.26,3.05,.87,{travel:'drawer'});
obstacle('living','bunk','berth',2.34,4.74,-2.98,-2.1,1.12);
obstacle('living','chart-table','table',12,13.14,2.32,3.85,.93,{travel:'drawer'});
obstacle('living','field-case','drawers',15.35,16.65,-3.97,-2.6,1.14,{travel:'drawer'});
obstacle('living','mess-table','table',20.26,22.34,1.23,2.12,.88,{travel:'drawer'});
obstacle('living','mess-seat','bench',20.45,21.95,2.57,2.98,.49);
obstacle('living','stove','stove',23.38,24.23,3.14,3.97,1.24);
obstacle('living','hammock','berth',23.4,25.8,-3.85,-3.18,1.39);
obstacle('living','bow-locker','locker',32.61,33.35,-2.25,2.25,1.95,{travel:'drawer'});

obstacle('hold','steering','locker',2.1,3.22,-1.8,1.8,1.42);
obstacle('hold','workbench','desk',5.25,7.1,-3.1,-2,.92,{travel:'drawer'});
obstacle('hold','sea-chest','crate',14.5,16.6,2,3.4,1.24,{travel:'drawer'});
// Leave an exit at the aft end for the narrow lane behind the screen.
obstacle('hold','aft-kegs','cask',12.32,13.90,3,3.95,1.43);
obstacle('hold','fore-kegs','cask',16.68,18.26,2.79,3.74,1.43);
obstacle('hold','barrels','cask',20.6,23.1,-3.5,-2.1,1.25);
obstacle('hold','reel','reel',33.4,34.15,1.26,1.86,1.36);
// The inboard .35 m of a drawer envelope is reserved even when closed.
// The windlass pays the chain vertically at an outboard hawse. The deck
// fitting remains blocked throughout, even with the flukes under water.
export function travelAt(o: ShipObstacle, amount: number) {
  const t = Math.max(0,Math.min(1,amount));
  if (o.travel==='anchor') {
    return {s0:o.s0,s1:o.s1,p0:3.45,p1:3.95,h:-.6-t*5,height:.60};
  }
  if (o.travel!=='drawer') return null;
  const box={s0:o.s0,s1:o.s1,p0:o.p0,p1:o.p1,h:o.h+o.height-.30,height:.20};
  if (o.id==='bow-locker') {
    box.s0+=.35*(1-t); box.s1=box.s0+.32;
  } else if (o.p0>0) {
    box.p0+=.35*(1-t); box.p1=box.p0+.32;
  } else {
    box.p1-=.35*(1-t); box.p0=box.p1-.32;
  }
  return box;
}
export const OBSTACLES = freeze(solids);
export const OPENINGS = freeze(links);

function pose(id: string,name: string,surface: string,s: number,p: number,yaw: number,pitch=0) {
  return {id,name,surface,position:[s,p],yaw,pitch};
}
export const DESTINATIONS = freeze([
  pose('01','Quarterdeck','weather',2.16,0,Math.PI/2,-.3),
  pose('02','Main deck','weather',18,-3.1,3.6,-.2),
  pose('03','Forecastle','weather',33.4,.2,Math.PI/2,-.34),
  // Face the actual quilt on the starboard side, under the reefed topsail.
  pose('04','Mainmast lookout','lookout',15.72,0,2.74,-.29),
  pose('05','Great cabin','living',1.64,0,-Math.PI/2,-.1),
  pose('06','Chart room','living',14,3,-Math.PI/2,-.45),
  pose('07','Naturalist’s study','living',14.4,-3.14,Math.PI/2,-.34),
  pose('08','Mess','living',21.28,.4,0,-.42),
  pose('09','Galley','living',25.1,3.25,-Math.PI/2,-.23),
  pose('10','Crew berths','living',24.6,-2.57,Math.PI,-.24),
  pose('11','Carpenter’s workshop','hold',6.3,-1.3,Math.PI,-.4),
  pose('12','Stores and cargo','hold',15.46,1.22,0,-.4),
  pose('13','Sounding well','hold',33.95,0,Math.PI/2,-.94)
]);
export const ACTIONS = freeze([
  {...DESTINATIONS[1],id:'knot',name:'Home pull'},
  pose('climb','Climb to lookout','weather',16.9,0,Math.PI/2,.72),
  // Clear all three sights past the mizzen at every trim mark.
  pose('descend','Descend','lookout',15.82,-.75,2.74,-.31),
  pose('wake','Stern bench','weather',1.66,0,-Math.PI/2,-.22),
  pose('trim','Pin rail','weather',20.7,-3.35,Math.PI),
  pose('bell','Watch bell','weather',35.78,1.15,0,-.1),
  pose('net','Bowsprit stop','weather',42.2,0,Math.PI/2,.1),
  pose('signal','Window lamp','living',1.64,1.87,-Math.PI/2,-.33),
  pose('log','Logbook','living',3.36,1.58,0,-.44),
  pose('serve','Serving hatch','living',23.71,2.62,-Math.PI/2,-.17),
  pose('leaf','Spare place','living',21.45,3.62,Math.PI,-.29),
  pose('tiller','Steering linkage','hold',3.94,0,-Math.PI/2,-.2),
  pose('lantern','Cargo hatch','hold',18.42,-2.64,0,1.02),
  pose('sound','Lead line','hold',33.78,.64,0,-.45)
]);
