import {hasKey} from '../../../shared/guards.ts';
import type {ShipKit, DeckFrame, Parts} from './model.ts';
// Staged still lifes. Each group fits one conservative watch volume,
// independent of lighting, materials or room visibility.
import {LONGBOAT} from '../../../shared/ship-plan.ts';
const tau=2*Math.PI, sin=Math.sin, cos=Math.cos;
const orange=[1.64,.314,.014], pith=[1.51,.91,.28], cream=[1.19,.981,.705];
const brass=[1.02,.48,.09], blue=[.023,.19,.372], ink=[.028,.046,.09], red=[.71,.074,.024];
const oil=[.87,.39,.045], shade=[.356,.132,.023], seam=[1.31,.73,.149];

export function watchFittings({use,box,rod,face,curve}: ShipKit) {
  // A sparse shaft of illuminated dust below the open cargo grating.
  use('12','paint',null,'watch-dust');
  for(let i=0;i<45;i++){
    const s=18.8+.62*sin(i*73.2),p=-2.82+.49*sin(i*2.44),h=-4.59+1.91*(i+.5)/45;
    const r=.004+.002*sin(i*73);
    face([2.5,1.95,.98],[s-r,p-r,h],[s+r,p+r,h],[s,p,h+r*2]);
  }

  // A long strip of rind hangs from a brass hook in front of the skillets.
  use('09','paint',null,'watch-peel');
  rod(brass,[23.2,4.043,-.43],[23.2,3.81,-.43],.013,8);
  rod(brass,[23.2,3.81,-.43],[23.2,3.81,-.398],.013,8);
  const rind=(a: number,v: number)=>[23.2+(.093+.026*v)*sin(a),3.857+.02*v+.034*sin(3*a),-.757+(.309+.028*v)*cos(a)];
  for(let i=0;i<36;i++){
    const a=i*tau/36,b=(i+1)*tau/36;
    for(const [u,v,c] of [[0,.76,orange],[.76,1,pith]] as const) face(c,rind(a,u),rind(b,u),rind(b,v),rind(a,v));
  }

  // Two sounding slips clipped to a cord beside the chronometer.
  use('06','paint',null,'watch-soundings');
  for(const y of [3.329,3.885]) rod(brass,[11.719,y,-.891],[12.087,y,-.891],.012);
  rod(ink,[12.075,3.329,-.891],[12.075,3.885,-.891],.006);
  for(const [y,i] of [[3.466,0],[3.737,1]]) {
    const z=-.936-i*.015;
    box(cream,12.063,12.073,y-.112,y+.112,z-.24,z);
    box(brass,12.055,12.087,y-.016,y+.016,z-.031,-.876);
    for(let j=0;j<6;j++) {
      const at=(k: number)=>[12.077,y-.088+.029*k,z-.1-.035*sin(k*1.6+i)];
      rod(blue,at(j),at(j+1),.004,4);
      box(ink,12.073,12.078,y-.09+.03*j,y-.08+.03*j,z-.209,z-.178-.012*(j%2));
    }
    rod(red,[12.074,y+.061,z-.038],[12.079,y+.061,z-.038],.014,8);
  }

  // The sheath and its brass keeper pin the existing sailmaker's patch
  // to the longboat thwart. Keep the whole length inside the boat.
  use('02','paint',null,'watch-secured');
  const patch=(s: number,p: number)=>[LONGBOAT.s+s,LONGBOAT.p+p,LONGBOAT.height-.22+.042];
  rod(shade,patch(-.132,-.411),patch(.052,-.183),.042,8,.058);
  rod(brass,patch(.052,-.183),patch(.069,-.162),.06,8);
  rod(ink,patch(.069,-.162),patch(.141,-.073),.028,8,.033);
  rod(brass,patch(.141,-.073),patch(.155,-.056),.034,8,.027);

  // A folded oilskin against the starboard bulkhead at landing B.
  // The whole hem and pan fit within the wall's 25 cm walking margin.
  use('lobby-b','paint',null,'watch-rain');
  rod(brass,[26.25,-2.91,-.48],[26.417,-2.91,-.48],.024);
  const coat=(u: number,v: number)=>[26.34+.03*sin(6*u+v)+.042*v,-2.91+u*(.304+.116*v),
    -.547-.216*Math.abs(u)-v*(1.23-.169*Math.abs(u))+.013*cos(13*u)];
  for(let i=0;i<16;i++){
    const u=i/8-1,v=(i+1)/8-1;
    for(const [a,b,c] of [[0,.15,shade],[.15,.19,seam],[.19,.94,i%4?oil:shade],[.94,1,oil]] as const)
      face(c,coat(u,a),coat(v,a),coat(v,b),coat(u,b));
  }
  for(const side of [-1,1]) {
    rod(oil,coat(.79*side,.09),[26.36,-2.91+.48*side,-1.475],.085,7,.054);
    rod(seam,[26.36,-2.91+.48*side,-1.475],[26.36,-2.91+.48*side,-1.529],.056,7);
    rod(oil,[26.36,-2.91,-.467],[26.364,-2.91+.182*side,-.671],.042,7,.091);
  }
  for(let i=0;i<5;i++) rod(brass,[26.342,-2.91,-.829-.162*i],[26.452,-2.91,-.829-.162*i],.019);
  rod(cream,[26.368,-2.92,-2.45],[26.368,-2.92,-2.372],.088,20,.111);
  rod(blue,[26.368,-2.92,-2.372],[26.368,-2.92,-2.354],.115,20);
  rod([.158,.515,.596],[26.368,-2.92,-2.354],[26.368,-2.92,-2.348],.098,20);
  use('lobby-b','paint',null,'watch-drip');
  rod([.48,1.07,1.21],[26.39,-2.95,-1.79],[26.39,-2.95,-1.829],.003,6,.012);

  use('07','paint',null,'watch-halo');
  const sun=(a: number,r: number)=>[16.199,-3.694+r*cos(a),-1.067+r*1.47*sin(a)];
  curve(brass,.004,24,t=>sun(t*tau,.052));
  for(let i=0;i<11;i++) rod(orange,sun(i*tau/11,.056),sun(i*tau/11,.074),.0035,4);

  // The returned saucer balances on the rim of the near blue cup.
  use('09','paint',null,'watch-tray');
  const dish=(a: number,r: number,h: number)=>[23.55+r*cos(a),3.267+r*sin(a),-1.443+h];
  rod(cream,dish(0,0,0),dish(0,0,.014),.052,18,.075);
  curve(brass,.003,20,t=>dish(t*tau,.072,.014));
  const sweet=(t: number)=>dish(t*8,.046-.03*t,.026+.012*t);
  curve(orange,.011,28,sweet);
  for(let i=0;i<10;i++) {
    const [s,p,h]=sweet(i/10);
    rod(cream,[s,p,h+.008],[s,p,h+.014],.004,4);
  }
}

export function updateWatchFittings(meshes: Parts,{actions={},motionSeconds=0,reducedMotion = undefined,calendar = undefined}: DeckFrame={}) {
  for(const mesh of meshes) {
    const id: string=mesh.userData.shipPart.slice(6);
    if(id==='drip') {
      mesh.userData.hidden=!actions.watch?.rain;
      const t=reducedMotion ? .64 : motionSeconds%1.8;
      mesh.position.y=-.515*Math.min(1,t*t);
      mesh.userData.hidden||=t>1;
      continue;
    }
    if(id==='dust') {
      const t=reducedMotion?0:motionSeconds;
      mesh.position.set(.047*sin(.53*t),.083*sin(.32*t),.026*cos(.57*t));
      mesh.userData.hidden=(calendar?.light??1)<.26;
      continue;
    }
    const visible=id==='tray'?actions.returned:id==='halo'?
      actions.watch?.halo && !(actions.specimen==='water' && actions.specimenBack):(actions.watch && hasKey(actions.watch,id) && actions.watch[id]);
    mesh.userData.hidden=!visible;
  }
}
