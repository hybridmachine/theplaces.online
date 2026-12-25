import type {ShipKit, DeckFrame, Parts} from './model.ts';
import {required} from '../../../shared/guards.ts';
// The eighth place folds into the existing mess table envelope. Geometry
// uses ship coordinates [station, port, height] until the kit batches it.
import {OBSTACLES} from '../../../shared/ship-plan.ts';
import {TUNE,BEAT,noteIndex} from '../../../shared/ship-living.ts';

const table=required(OBSTACLES.find(o=>o.id==='mess-table'), 'mess-table'), seat=required(OBSTACLES.find(o=>o.id==='mess-seat'), 'mess-seat');
const {s0:a,s1:b,p0:p,p1:q,h}=table, top=h+table.height;
const mid=(a+b)/2, place=mid+.24, cupP=p+.149, pivot=p+.313, axis=top-.045;
const left=place-.23,right=place+.23, hook=[place+.486,p+.137,top-.277];
const midPort=(p+q)/2;
const tau=Math.PI*2;
const oak=[.47,.194,.062],honey=[.73,.417,.18],walnut=[.194,.055,.017],dark=[.064,.023,.011];
const brass=[.74,.37,.052],gold=[1,.61,.124],ivory=[.97,.844,.61],cream=[.92,.69,.39];
const pewter=[.34,.39,.385],rim=[.68,.714,.658],ink=[.012,.024,.05],blue=[.024,.144,.53];
const red=[.62,.052,.018],teal=[.045,.24,.23];
export const messTarget={surface:'living',at:[mid,(p+q)/2,top],half:[(b-a)/2+.01,(q-p)/2+.005,.44],reach:2.2};
export const messView=[place,.56,-1.06,0,-.66];
export const musicView=[place,.82,-1.694,0,-.24];

// A lathe leaves the bowls and mugs open. The return path comes down
// inside the rim and closes across the inner foot.
function turned({face}: ShipKit,x: number,y: number,z: number,profile: readonly (readonly [number, number, (readonly number[])?])[],n=12) {
  for(let i=1;i<profile.length;i++) {
    const [r,u]=profile[i-1], [t,v,paint]=profile[i];
    const c=required(paint, 'turned surface colour');
    const point=(j: number,r: number,z0: number)=>[x+r*Math.cos(j*tau/n),y+r*Math.sin(j*tau/n),z+z0];
    for(let j=0;j<n;j++) {
      const A=point(j,r,u), B=point(j+1,r,u), C=point(j+1,t,v), D=point(j,t,v);
      if(!t) face(c,A,B,C);
      else if(!r) face(c,A,C,D);
      else face(c,A,B,C,D);
    }
  }
}

function mug(kit: ShipKit,x: number,y: number,spare=false) {
  const body=spare?blue:pewter, trim=spare?gold:rim;
  // A recessed foot leaves just the outer lip in contact with the table,
  // with a finished underside when the blue cup hangs from its hook.
  turned(kit,x,y,top,[[0,.004],[.044,.004,body],[.052,0,body],[.058,.012,body],[.064,.124,body],
    [.066,.136,trim],[.056,.136,trim],[.05,.012,body],[0,.012,body]]);
  const at=(i: number)=>[x+.057+.065*Math.sin(Math.PI*i/8),y,top+.07+.043*Math.cos(Math.PI*i/8)];
  kit.curve(body,.009,8,t=>at(t*8));
}

function settings(kit: ShipKit) {
  const {use,rod,face}=kit;
  use('08','paint',null,'detail');
  for(const row of [p+.18,q-.18]) for(let i=0;i<4;i++) {
    if(i===2 && row<midPort) continue;
    const x=place+.502*(i-2);
    turned(kit,x-.101,row,top,[[.07,0],[.108,.031,cream],[.143,.082,ivory],
      [.135,.082,teal],[.098,.034,ivory],[.065,.012,cream],[0,.012,cream]],14);
    mug(kit,x+.122,row);
    // The handles rest beside each place, never through the bowl.
    const v=row+(row<midPort?.112:-.112);
    rod(pewter,[x+.059,v,top+.006],[x+.193,v,top+.006],.006,5,.004);
    rod(rim,[x+.206,v,top+.006],[x+.206,v,top+.011],.024,8);
  }
  // Bread on a narrow board between the rows. Alternate the scored crust.
  kit.box(walnut,mid-.69,mid-.21,midPort-.105,midPort+.105,top,top+.026);
  for(let i=0;i<4;i++) {
    const x=mid-.63+i*.122;
    turned(kit,x,midPort,top+.026,[[.043,0],[.06,.032,oak],[.044,.079,honey],[0,.095,cream]],9);
  }
  // A chased brass jug between the rows and a curled handle.
  const jug=mid+.018;
  turned(kit,jug,midPort,top,[[.069,0],[.083,.037,brass],[.088,.054,gold],
    [.082,.135,brass],[.05,.19,brass],[.048,.231,brass],[.063,.245,gold],
    [.056,.245,gold],[.043,.216,walnut],[0,.196,dark]],16);
  const handle=(i: number)=>[jug+.055+.069*Math.sin(i*Math.PI/9),midPort,top+.147+.072*Math.cos(i*Math.PI/9)];
  kit.curve(gold,.011,9,t=>handle(t*9),6);
  // Blue enamel outside, white inside. The cup moves between its hook
  // and the dark ring in the leaf without duplicating the handle.
  use('08','paint',null,'mess-cup');
  mug(kit,place,cupP,true);
  for(const [brew,c] of [['mint',[.32,.43,.085]],['orange',[.78,.205,.018]]] as const) {
    use('08','paint',null,'mess-'+brew);
    const at=(i: number)=>[place+.054*Math.cos(i*tau/12),cupP+.054*Math.sin(i*tau/12),top+.105];
    for(let i=0;i<12;i++) face(c,[place,cupP,top+.105],at(i),at(i+1));
  }
}

function furniture({use,rod,box,face}: ShipKit) {
  use('08','boards',null,'detail');
  // Three separate parts around the leaf mortise. The last plank of the
  // drop leaf clears the front edge even in the middle of its arc.
  for(const [lo,hi,start] of [[a,left-.004,p],[left-.004,right+.004,pivot+.016],[right+.004,b,p]])
    box(honey,lo,hi,start,q,axis,top);
  for(const x of [a+.098,b-.098]) {
    for(const y of [p+.123,q-.123]) {
      rod(walnut,[x,y,h],[x,y,axis],.051,8,.078);
      rod(oak,[x,y,h+.11],[x,y,h+.21],.073,8,.075);
    }
    box(walnut,x-.036,x+.036,p+.123,q-.123,h+.159,h+.228);
  }
  box(walnut,a+.09,b-.09,q-.099,q-.052,axis-.124,axis);
  use('08');
  for(const [lo,hi] of [[a+.04,left-.017],[right+.017,b-.04]])
    box(oak,lo,hi,p+.014,p+.067,axis-.133,axis);

  // A hinged panel and a broken stain the size of the enamel cup's foot.
  use('08','boards',null,'mess-leaf');
  box(honey,left,right,p+.012,pivot-.016,axis,top);
  for(let i=0;i<32;i++) {
    const mark=(j: number,r: number)=>[place+r*Math.cos(j*tau/32),cupP+r*Math.sin(j*tau/32),top+.002];
    if(i!==11 && i!==26) face(i%7?walnut:oak,mark(i,.064),mark(i,.075),mark(i+1,.075),mark(i+1,.064));
  }
  use('08','paint',null,'detail');
  for(const x of [left+.055,right-.055]) {
    rod(brass,[x-.045,pivot,axis],[x+.045,pivot,axis],.018,8);
    rod(gold,[x-.049,pivot,axis],[x+.049,pivot,axis],.01,8);
    box(brass,x-.03,x+.03,pivot,pivot+.094,axis-.009,axis);
  }
  // A forward-projecting peg from a small rail below the tabletop.
  const [x,y,z]=hook;
  box(walnut,x-.029,x+.029,y+.05,y+.084,z-.02,axis);
  rod(brass,[x,y+.05,z],[x,y-.027,z],.011,7);
  rod(gold,[x,y-.027,z],[x,y-.027,z+.032],.012,7);

  const {s0:u,s1:v,p0:r,p1:t}=seat, level=seat.h+seat.height;
  use('08','boards',null,'detail');
  box(oak,u,v,r,t,level-.063,level);
  box(walnut,u+.071,v-.071,(r+t)/2-.031,(r+t)/2+.031,h+.098,h+.186);
  for(const end of [u+.103,v-.103]) box(walnut,end-.041,end+.041,r+.03,t-.03,h,level-.063);
  use('08','paint',null,'detail');
  for(let i=0;i<24;i++) {
    const x=u+.161+i*.051,y=t-.107+.015*Math.sin(1.85*i);
    rod(i%5?walnut:honey,[x,y,level+.001],[x+.013,y-.054,level+.001],.0025,4,.001);
  }
  // The steward's cloth falls over the outboard edge of the bench.
  const cloth=(i: number,j: number)=>{
    const x=u+.19+i*.021, fold=.008*Math.cos(i*1.41);
    return [x,j<2?r+.09+j*(t-r-.09):t+.022+fold,j<2?level+.013+fold:level-.276+.016*Math.cos(i*.45)];
  };
  for(let i=0;i<14;i++) for(let j=0;j<2;j++) {
    const stripe=[1,3,10,12].includes(i);
    face(stripe?red:ivory,cloth(i,j),cloth(i+1,j),cloth(i+1,j+1),cloth(i,j+1));
  }
}

function colours({box,rod,face}: ShipKit) {
  // At the far side of the mast the scar breaks into splinters. Fit the
  // charred edge to the flat between the 30° and 50° arrises of the trunk.
  const {centerS,radius}=required(OBSTACLES.find(o=>o.id==='living-main'), 'living-main');
  if (centerS === undefined || radius === undefined) throw new Error('Missing main mast dimensions');
    const c=Math.cos(tau/9),s=Math.sin(tau/9),r=radius*Math.cos(tau/36);
  const scar=(x: number,z: number,depth: number)=>[centerS+(r+depth)*c-x*s,(r+depth)*s+x*c,h+z];
  const split=[[-.085,.406,.001],[-.014,.732,.014],[-.057,.919,.018],
    [.052,1.128,.026],[-.027,1.17,.022],[.048,1.413,.021],[-.01,1.45,.016],[.083,2.06,.001]];
  for(let i=1;i<split.length;i++) {
    const [x,z,w]=split[i-1],[u,v,t]=split[i];
    for(const sign of [-1,1]) face(sign>0?dark:walnut,
      scar(x,z,.017),scar(x+sign*w,z,0),scar(u+sign*t,v,0),scar(u,v,.017));
  }
  // A pair of stitched pennants hangs between the port frames.
  for(const [x,field] of [[20.98,blue],[21.53,red]] as const) {
    for(const side of [-1,1])
      rod(brass,[x+side*.235,4.181,-.552],[x+side*.235,4.306,-.552],.016,6);
    rod(gold,[x-.255,4.176,-.552],[x+.255,4.176,-.552],.022,8);
    const stitch=(i: number,j: number)=>[x+i*.05,4.176-.025*j+.009*j*Math.sin(i*2),
      -.552-j*(.992-.069*Math.abs(i))];
    for(let i=-4;i<4;i++) {
      for(const [start,end,c] of [[0,.89,field],[.89,.93,gold],[.93,1,field]] as const)
        face(c,stitch(i,start),stitch(i,end),stitch(i+1,end),stitch(i+1,start));
    }
    const ray=(i: number)=>[x+.143*Math.cos(i*tau/16)*(i%2?.28:1),4.147,
      -.929+.143*Math.sin(i*tau/16)*(i%2?.28:1)];
    for(let i=0;i<16;i++) face(i%2?ivory:gold,[x,4.147,-.929],ray(i),ray(i+1));
  }
  // The caged lamp clears the checkerboard cut and hangs over the table.
  const lamp=(z: number)=>[a+.174,midPort,z];
  rod(brass,lamp(-.362),lamp(-.099),.013,6);
  rod(gold,lamp(-.42),lamp(-.35),.133,9,.048);
  rod([4,1.842,.421],lamp(-.608),lamp(-.42),.079,9,.085);
  rod(brass,lamp(-.649),lamp(-.608),.082,9,.132);
  for(let i=0;i<6;i++) {
    const cage=(h: number)=>[a+.174+.106*Math.cos(tau*i/6),midPort+.106*Math.sin(tau*i/6),h];
    rod(brass,cage(-.608),cage(-.42),.009,5);
  }
  // Spare wooden spoons on the rack beside the mast.
  box(walnut,19.18,20.33,4.189,4.314,-.77,-.644);
  for(let i=0;i<6;i++) {
    const x=19.303+i*.18;
    rod(brass,[x,4.13,-.704],[x,4.189,-.704],.017,7);
    rod(oak,[x,4.154,-.67],[x+.024,4.154,-1.053],.021,7,.012);
    rod(honey,[x+.024,4.154,-1.015],[x+.026,4.154,-1.151],.043,8,.026);
  }
}

// Six lanes across a paper roll. Each punched opening has its own pitch
// from the same score as the sound. Brass fingers follow the playing note.
const boxZ=top-.221, boxP=p+.35, step=.032, roll=place-.036;
const crank=place+.156, throwRadius=.038;
function musicBox({use,box,rod,face}: ShipKit) {
  use('08','paint',null,'detail');
  for(const x of [left+.012,right-.012])
    box(walnut,x-.012,x+.012,boxP-.007,q-.106,boxZ-.127,axis);
  use('08','paint',null,'mess-drawer');
  box(walnut,place-.202,place+.202,boxP+.05,boxP+.374,boxZ-.11,boxZ+.109);
  box(oak,place-.206,place+.206,boxP+.036,boxP+.05,boxZ-.114,boxZ+.113);
  box(ink,roll-.145,roll+.145,boxP+.03,boxP+.036,boxZ-.078,boxZ+.081);
  for(const side of [-1,1]) {
    const x=roll+side*.128;
    rod(brass,[x,boxP+.015,boxZ-.084],[x,boxP+.015,boxZ+.084],.012,10);
    const z=boxZ+side*.095;
    rod(gold,[roll-.15,boxP+.028,z],[roll+.15,boxP+.028,z],.008,6);
  }
  rod(brass,[crank,boxP+.036,boxZ],[crank,boxP+.018,boxZ],.029,12);
  use('08','paint',null,'mess-crank');
  rod(gold,[crank,boxP+.012,boxZ],[crank,boxP+.012,boxZ+throwRadius],.007,6);
  rod(dark,[crank,boxP+.012,boxZ+throwRadius],[crank,boxP+.002,boxZ+throwRadius],.011,8);

  use('08','paint',null,'mess-roll');
  for(const [i,note] of TUNE.entries()) {
    const x=roll+step*(i-(TUNE.length-1)/2);
    // Centre each punched octagon in a narrow band. Spanning the full
    // strip from an off-centre hole folds triangles back across the paper.
    const offset=.009*(note-4);
    const edge=(side: number,z: number)=>[x+step*.5*side,boxP+.02,boxZ+z];
    for(const sign of [-1,1]) {
      const z=offset+sign*.014, end=sign*.068;
      face(ivory,edge(-sign,z),edge(sign,z),edge(sign,end),edge(-sign,end));
    }
    const point=(j: number,hole: boolean)=>{
      const u=Math.cos(j*tau/8),v=Math.sin(j*tau/8);
      if(hole) return [x+.009*u,boxP+.02,boxZ+offset+.009*v];
      const norm=Math.max(Math.abs(u),Math.abs(v));
      return [x+step*.5*u/norm,boxP+.02,boxZ+offset+.014*v/norm];
    };
    for(let j=0;j<8;j++) face(ivory,point(j,false),point(j+1,false),point(j+1,true),point(j,true));
  }
  use('08','paint',null,'mess-fingers');
  for(const side of [-1,1]) {
    const tip=(u: number,v: number)=>[roll+u,boxP+.008,boxZ+side*v];
    face(gold,tip(-.014,.094),tip(.014,.094),tip(0,.059));
  }
}

export function messRoom(kit: ShipKit) {
  furniture(kit);
  settings(kit);
  musicBox(kit);
  kit.use('08','paint',null,'detail');
  colours(kit);
}

export function updateMess(meshes: Parts,{actions={},reducedMotion=false}: DeckFrame={}) {
  const {leaf=0,cup=false,filled=false,brew='orange',drawer=0,music=-1}=actions;
  const index=noteIndex({music}),playing=index>=0 && index<TUNE.length;
  const beat=playing?(reducedMotion?index:music/BEAT):0;
  const shift=.018-.036*beat/TUNE.length;
  for(const mesh of meshes) {
    const {shipPart:id}=mesh.userData;
    if(id==='mess-leaf') {
      const theta=(1-leaf)*Math.PI/2, c=Math.cos(theta), r=Math.sin(theta);
      mesh.rotation.x=theta;
      mesh.position.set(0,axis*(1-c)-pivot*r,-pivot*(1-c)-axis*r);
    } else if(id==='mess-cup') {
      mesh.rotation.z=cup?0:Math.PI/2;
      if(cup) mesh.position.set(0,0,0);
      else mesh.position.set(hook[0]+top+.07,hook[2]-place-.102,cupP-hook[1]);
    } else if(id==='mess-orange'||id==='mess-mint') {
      mesh.userData.hidden=!cup||!filled||id!=='mess-'+brew;
    } else if(id==='mess-drawer') {
      mesh.position.z=.35*drawer;
    } else if(id==='mess-roll') {
      mesh.position.set(shift,0,.35*drawer);
    } else if(id==='mess-fingers') {
      mesh.userData.hidden=!playing;
      mesh.position.set(shift+step*(index-(TUNE.length-1)/2),0,.35*drawer);
    } else if(id==='mess-crank') {
      const theta=beat*tau/3, c=Math.cos(theta),r=Math.sin(theta);
      mesh.rotation.z=theta;
      mesh.position.set(crank*(1-c)+boxZ*r,boxZ*(1-c)-crank*r,.35*drawer);
    }
  }
}
