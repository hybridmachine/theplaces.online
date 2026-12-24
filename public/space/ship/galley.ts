import type {ShipKit, DeckFrame, Parts} from './model.ts';
import {required} from '../../../shared/guards.ts';
// One tea service, carried across the serving sill between rooms 09 and 08.
import {OBSTACLES,OPENINGS} from '../../../shared/ship-plan.ts';

const stove=required(OBSTACLES.find(o=>o.id==='stove'), 'stove'), hatch=required(OPENINGS.find(o=>o.id==='serving'), 'serving');
const hearth=hatch.h, trayS=stove.s0+.17, port=hatch.p1-.31, travel=trayS-(hatch.s0-.02);
const kettleS=stove.s1-.268, kettleH=hearth+.218, lipS=-.254, lipH=.127;
const tau=Math.PI*2;
const navy=[.016,.066,.169],iron=[.035,.049,.065],coal=[.012,.013,.018],steel=[.235,.26,.29];
const clay=[.315,.053,.024],oak=[.433,.153,.042],wood=[.192,.059,.026],copper=[.57,.114,.021];
const brass=[.466,.155,.029],gold=[.83,.369,.071],cream=[.73,.591,.399],linen=[.8,.59,.29];
const mint=[.15,.43,.082],peel=[.86,.147,.007];
export const teaTarget={surface:'living',at:[23.77,port,-1.30],half:[.5,.34,.34],reach:1.9};
export const teaView=[23.84,2.36,-.76,-.096,-.385];
export const serveView=[23.86,2.795,-.975,-.79,-.45];

// A continuous turned profile. The lip rolls into the inner wall so one
// can really look into the pot, even before pouring.
function turn(face: ShipKit['face'],c: readonly number[],x: number,y: number,z: number,profile: readonly (readonly number[])[],n=16) {
  const point=([r,h]: readonly number[],a: number)=>[x+r*Math.cos(a),y+r*Math.sin(a),z+h];
  for(let j=1;j<profile.length;j++) {
    const a=profile[j-1],b=profile[j];
    for(let i=0;i<n;i++) {
      const u=tau*i/n,v=tau*(i+1)/n;
      if(!a[0]) face(c,[x,y,z+a[1]],point(b,v),point(b,u));
      else if(!b[0]) face(c,point(a,u),point(a,v),[x,y,z+b[1]]);
      else face(c,point(a,u),point(a,v),point(b,v),point(b,u));
    }
  }
}

function range({use,box,rod,face}: ShipKit) {
  const {s0:a,s1:b,p0:p,p1:q,h}=stove;
  use('09','paint',null,'detail');
  // Brick courses run round the corner. Recess the mortar behind them.
  box(wood,a+.025,b-.025,p+.025,q-.025,h,hearth-.061);
  for(let i=0;i<8;i++) {
    const z=h+i*.102;
    for(let j=0;j<5;j++){
      const x=a+j*.216-(i%2)*.108,y=p+.04+j*.21-((i+1)%2)*.105;
      const c=[clay,[.222,.048,.019],[.391,.098,.037]][(j+2*i)%3];
      if(x<b-.01) box(c,Math.max(a,x),Math.min(b,x+.205),p,p+.04,z,z+.092);
      if(y<q-.01) box(c,b-.041,b,Math.max(p+.041,y),Math.min(q,y+.199),z,z+.092);
    }
  }
  // A riveted firebox and a row of coal-lit vents.
  box(steel,23.54,24.084,3.119,3.17,-2.349,-1.738);
  box(iron,23.569,24.056,3.097,3.128,-2.313,-1.764);
  for(const s of [23.594,24.03]) for(const z of [-2.275,-1.803])
    rod(brass,[s,3.097,z],[s,3.087,z],.014,7,.008,false);
  for(let j=0;j<7;j++){
    const s=23.653+j*.049;
    box([3.2,.426,.046],s,s+.02,3.092,3.101,-2.219,-2.153);
  }
  rod(steel,[23.7,3.08,-1.881],[23.928,3.08,-1.881],.021);
  for(const s of [23.7,23.928])rod(brass,[s,3.066,-1.881],[s,3.097,-1.881],.027);
  box(iron,a,b,p,q,hearth-.061,hearth);
  box(brass,a+.02,b-.02,p-.009,p,hearth-.048,hearth-.038);
  // Two short runners bridge the gap from counter to hatch. The tray
  // glides on the brass caps and stops on the sill, clear of the aisle.
  for(const side of [-1,1]){
    const y=port+side*.179;
    box(wood,hatch.s1+.09,a,y-.027,y+.027,hearth-.062,hearth-.011);
    box(brass,hatch.s1+.09,a,y-.029,y+.029,hearth-.011,hearth);
  }
  const x=kettleS;
  rod([3.6,.651,.027],[x,port,hearth],[x,port,hearth+.034],.133,18,.142);
  turn(face,iron,x,port,hearth,[[.167,0],[.167,.019],[.157,.023],[.147,.023],[.147,.005]]);
  turn(face,coal,x,port,hearth,[[.153,.034],[.16,.064],[.119,.064],[.119,.034]],20);
  // The cook lashes the stockpot to the after rail, even at anchor.
  const potS=23.69,potP=3.826;
  turn(face,copper,potS,potP,hearth,[[.105,0],[.121,.032],[.119,.168],[.13,.181],[.13,.19],[.11,.19]]);
  turn(face,iron,potS,potP,hearth,[[.119,.19],[.114,.201],[.037,.236],[0,.236]]);
  rod(brass,[potS,potP,hearth+.236],[potS,potP,hearth+.268],.019,9,.027);
  for(const sign of [-1,1]){
    const s=potS+sign*.154;
    rod(brass,[s,potP,hearth],[s,potP,hearth+.105],.017,7,.023);
    for(const y of [-.04,.04])
      rod(linen,[s,potP,hearth+.082],[potS,potP+y,hearth+.236],.009,5);
  }
}

function utensils({use,face,box,rod,panel,curve}: ShipKit) {
  use('09','metal',null,'detail');
  // Copper skillets hang by their handles beneath the oak rail.
  box(wood,23.115,23.93,4.044,4.128,-.489,-.399);
  for(const s of [23.16,23.886]){
    box(oak,s-.029,s+.029,4.128,4.234,-.526,-.34);
    rod(gold,[s,4.044,-.445],[s,4.018,-.445],.019);
  }
  for(const [s,r,z] of [[23.321,.171,-.914],[23.665,.14,-.797]]){
    rod(brass,[s,4.05,-.44],[s,3.994,-.44],.017,7,.025);
    rod(copper,[s,4.012,-.427],[s,4.012,z+r*.8],.02,7,.029);
    rod(copper,[s,4.039,z],[s,3.978,z],r*.86,18,r);
    rod(gold,[s,3.978,z],[s,3.968,z],r,18,r*.91);
    rod(copper,[s,3.968,z],[s,3.964,z],r*.87,18);
    rod(brass,[s,3.964,z],[s,3.96,z],r*.61,18,r*.56);
  }
  use('09','paint',null,'detail');
  for(let j=0;j<3;j++){
    const s=23.802+.054*j;
    rod(linen,[s,4.063,-.4],[s,3.986,-.583],.006,5);
    for(let k=0;k<5;k++){
      const x=s+.041*Math.cos(k*2.51),p=3.982-.044*Math.sin(k*2.51),z=-.78-.066*Math.cos(4*k+j);
      rod(mint,[s,3.986,-.552],[x,p,z],.004,4);
      for(const side of [-1,1]){
        face(j===1?[.38,.196,.38]:k%2?mint:[.082,.232,.052],[x,p,z+.113],
          [x+side*.026,p-.013,z+.092],[x+side*.042,p-.024,z-.018],[x,p,z+.052]);
      }
    }
    rod(oak,[s,3.987,-.557],[s,3.985,-.585],.013,6,.016);
  }
  // One peeled fruit and the same curl named on the cook's chart scrap.
  turn(face,peel,24.069,3.221,hearth,[[.019,0],[.062,.032],[.07,.071],[.049,.115],[.013,.128],[0,.126]],12);
  const curl=(t: number,v: number)=>[24.037-.348*t,3.189+.027*Math.sin(t*14)+v*.027,
    hearth+.042+.042*Math.cos(t*14)+.008*v];
  for(let i=0;i<26;i++) {
    const u=i/26,v=(i+1)/26;
    face(i%12<6?peel:linen,curl(u,0),curl(v,0),curl(v,1),curl(u,1));
  }
  for(const side of [-1,1]) face(mint,[24.058,3.221,hearth+.13],[24.085,3.219+side*.019,hearth+.151],
    [24.144,3.235,hearth+.165]);
  // A chart scrap held by two nails on the opposite side of the range.
  box(wood,25.421,26.036,3.986,4.12,-1.53,-.617);
  use('09','papers',null,'detail');
  panel('map',linen,[[25.488,3.98,-1.451],[25.961,3.98,-1.432],[25.97,3.98,-.707],[25.492,3.98,-.716]]);
  use('09','paint',null,'detail');
  for(const x of [25.517,25.933]) rod(brass,[x,3.986,-.75],[x,3.956,-.75],.02,8,.016);
  rod(brass,[25.64,3.983,-.92],[25.64,3.939,-.92],.013);
  rod(brass,[25.865,3.983,-.947],[25.865,3.921,-.947],.013);
  const sprig=(x: number,z: number)=>[25.62+x,3.946,z];
  rod(mint,sprig(0,-1.22),sprig(.027,-.89),.006);
  for(let j=0;j<6;j++){
    const u=.004*j,v=-1.184+.043*j,d=j%2?-1:1;
    face(mint,sprig(u,v),sprig(u+d*.013,v+.045),sprig(u+d*.082,v+.063),sprig(u+d*.047,v+.008));
  }
  curve(peel,.012,24,t=>[25.84+.066*Math.cos(14*t),3.946+.018*Math.sin(14*t),-1.18+t*.285],6);
}

function service({use,rod,face,curve}: ShipKit) {
  use('09','paint',null,'galleyTray');
  const x=trayS,y=port,z=hearth+.033;
  // Shallow tray. Only the vertical edges run down to the bearing plane.
  const points=[[-.135,-.245],[.135,-.245],[.135,.245],[-.135,.245]];
  const at=(i: number,h: number)=>[x+points[i][0],y+points[i][1],h];
  face(oak,at(0,z),at(1,z),at(2,z),at(3,z));
  for(let i=0;i<4;i++){
    const j=(i+1)%4;
    face(wood,at(i,hearth),at(j,hearth),at(j,z),at(i,z));
  }
  curve(brass,.008,4,t=>at((t*4)%4,z),6);
  for(const sign of [-1,1]){
    const p=y+sign*.183;
    turn(face,navy,x,p,z,[[.039,0],[.046,.008],[.052,.087]],12);
    turn(face,cream,x,p,z,[[.052,.087],[.054,.094],[.046,.094],[.047,.088]],12);
    turn(face,navy,x,p,z,[[.047,.088],[.043,.012],[0,.012]],12);
    curve(navy,.009,7,t=>[x+.044+.037*Math.sin(Math.PI*t),p,z+.053+.027*Math.cos(Math.PI*t)],6);
  }
  // The broad mouth leaves the colour change visible at a standing eye.
  turn(face,cream,x,y,z,[[.073,0],[.1,.037]],32);
  turn(face,cream,x,y,z,[[.105,.125],[.088,.181],[.087,.187]],32);
  turn(face,navy,x,y,z,[[.087,.187],[.091,.197],[.086,.204],[.077,.204]],32);
  turn(face,cream,x,y,z,[[.077,.204],[.077,.052],[0,.052]],32);
  // Fit each cobalt star into the glaze. The eight points and the
  // surrounding porcelain tile the belly without a second decal layer.
  for(let j=0;j<8;j++){
    const a=j*tau/8;
    const point=(u: number,v: number)=>{
      const r=.1025+.0025*v;
      return [x+r*Math.cos(a+u*tau/16),y+r*Math.sin(a+u*tau/16),z+.081+.044*v];
    };
    const border=(i: number)=>{
      const c=Math.cos(i*tau/16),s=Math.sin(i*tau/16),k=Math.max(Math.abs(c),Math.abs(s));
      return point(Math.round(2*c/k)/2,Math.round(2*s/k)/2);
    };
    const tip=(i: number)=>point(Math.cos(i*tau/16)*(i%2?.16:.81),Math.sin(i*tau/16)*(i%2?.16:.81));
    for(let i=0;i<16;i++){
      face(navy,point(0,0),tip(i),tip(i+1));
      face(cream,tip(i),border(i),border(i+1),tip(i+1));
    }
  }
  rod(cream,[x-.09,y,z+.075],[x-.149,y,z+.116],.038,10,.022,false);
  rod(cream,[x-.149,y,z+.116],[x-.183,y,z+.174],.022,10,.018,false);
  rod(navy,[x-.183,y,z+.174],[x-.186,y,z+.18],.019,10,.016);
  curve(cream,.016,10,t=>[x+.093+.07*Math.sin(Math.PI*t),y,z+.103+.062*Math.cos(Math.PI*t)],6);
  use('09','paint',null,'galleyTea');
  turn(face,peel,x,y,hearth,[[.077,0],[.047,0],[.022,0],[0,0]],24);
}

function kettle({use,face,rod,curve}: ShipKit) {
  const x=kettleS,y=port,z=kettleH;
  use('09','metal',null,'galleyKettle');
  turn(face,iron,x,y,z,[[0,-.154],[.123,-.154],[.152,-.121],[.161,-.032],[.151,.047],[.107,.086],
    [.085,.102],[.097,.117],[.055,.141],[0,.147]],20);
  turn(face,copper,x,y,z,[[.151,-.119],[.158,-.111],[.159,-.096],[.155,-.09]],20);
  turn(face,brass,x,y,z,[[.086,.098],[.101,.107],[.1,.116],[.094,.118]],20);
  rod(wood,[x,y,z+.141],[x,y,z+.18],.021,8,.036);
  for(const sign of [-1,1])
    rod(brass,[x,y+sign*.14,z+.016],[x,y+sign*.184,z+.016],.028,10,.022);
  curve(iron,.013,14,t=>[x,y+.17*Math.cos(t*Math.PI),z+.016+.293*Math.sin(t*Math.PI)],6);
  curve(wood,.022,5,t=>[x,y+.17*Math.cos((.33+.34*t)*Math.PI),z+.016+.293*Math.sin((.33+.34*t)*Math.PI)],6);
  rod(iron,[x-.114,y,z-.07],[x-.207,y,z+.015],.061,12,.039,false);
  rod(iron,[x-.207,y,z+.015],[x+lipS,y,z+lipH],.039,12,.024,false);
  rod(brass,[x+lipS+.006,y,z+lipH-.014],[x+lipS,y,z+lipH],.027,12,.03,false);
  use('09','paint',null,'galleyFlow');
  rod([.74,1.24,1.56],[trayS,y,0],[trayS,y,1],.009,8,.015,false);
  use('09','paint',null,'galleySteam');
  for(let i=0;i<3;i++){
    const wisp=(t: number,sign: number)=>{
      const radius=t*.042+.01;
      return [radius*Math.cos(i*2.1+t*8)+sign*.005*(1-t),radius*Math.sin(i*2.1+t*8),(.273+i*.046)*t];
    };
    for(let j=0;j<12;j++){
      const a=j/12,b=(j+1)/12;
      face([.65,.61,.53],wisp(a,-1),wisp(a,1),wisp(b,1),j===11?undefined:wisp(b,-1));
    }
  }
}

export function galleyRoom(kit: ShipKit) {
  range(kit);
  utensils(kit);
  service(kit);
  kettle(kit);
}

export function updateGalley(meshes: Parts,{actions={},motionSeconds=0,reducedMotion=false}: DeckFrame={}) {
  const {pour=0,tray=0,brew='orange'}=actions;
  const t=Math.min(1,Math.min(pour,1-pour)*4);
  const lift=t*t*(3-2*t), angle=lift*.82, cos=Math.cos(angle), sin=Math.sin(angle);
  // Tip around the spout. The stream stays above the open pot throughout
  // the pour, and the kettle settles back onto its own trivet on cancel.
  const x=kettleS+lipS+(trayS-kettleS-lipS)*lift, z=kettleH+lipH+.116*lift;
  const fill=Math.min(1,Math.max(0,(pour-.25)*2)),level=hearth+.095+fill*.117;
  for(const m of meshes) {
    switch(m.userData.shipPart) {
      case 'galleyTray': m.position.x=-travel*tray; break;
      case 'galleyTea': {
        m.position.set(-travel*tray,level-hearth,0);
        m.userData.hidden=fill===0;
        if(m.userData.fill===fill && m.userData.brew===brew) break;
        m.userData.brew=brew; m.userData.fill=fill;
        const {position,color}=m.geometry.attributes;
        const tea=brew==='mint'?mint:peel;
        for(let i=0;i<position.count;i++){
          const d=Math.hypot(position.getX(i)-trayS,position.getZ(i)+port);
          const tint=Math.max(0,Math.min(1,fill*2-d*12));
          color.setXYZ(i,.53+(tea[0]-.53)*tint,.78+(tea[1]-.78)*tint,.77+(tea[2]-.77)*tint);
        }
        color.needsUpdate=true;
        break;
      }
      case 'galleyKettle':
        m.rotation.z=angle;
        m.position.set(x-(kettleS+lipS)*cos+(kettleH+lipH)*sin,z-(kettleS+lipS)*sin-(kettleH+lipH)*cos,0);
        break;
      case 'galleyFlow':
        m.userData.hidden=fill===0 || fill===1;
        m.scale.y=z-level;
        m.position.y=level;
        break;
      case 'galleySteam': {
        const phase=reducedMotion?0:motionSeconds*1.84;
        m.scale.y=1+.13*Math.sin(phase);
        m.position.set(x, z, -port);
        m.rotation.z=.124*Math.sin(phase*.53);
        m.rotation.y=.82*Math.cos(phase);
        break;
      }
    }
  }
}
