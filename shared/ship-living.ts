import type {ShipState, ShipEvent} from './ship-actions.ts';
// Private work at the five stations below decks. Angles are clockwise degrees
// on the paper. Nothing here reads the wall clock or mutates the shared world.
export const SHEETS=['coast','depth','night'];
export const SAMPLES=['thread','gilt','water'];
export const TUNE=[0,4,7,9,7,2]; // semitones above C5, shared by strip and comb
export const BEAT=.38;
export const livingModes=['trace','lens','mess','tea','rest'];

export function livingState(chart: unknown) {
  return {
    chart:typeof chart === 'string' && SHEETS.includes(chart)?chart:'coast',chartAngle:30,chartLift:false,chartDetail:false,
    specimen:'gilt',specimenLamp:false,specimenZoom:false,specimenBack:false,flat:false,
    leaf:0,leafOpen:false,cup:false,drawer:0,drawerOpen:false,music:-1,
    watch:{peel:false,soundings:false,rain:false,halo:false,secured:false},returned:false,heard:'',
    brew:'orange',pour:0,pouring:false,tray:0,serving:false,filled:false,
    still:true,restReduced:false
  };
}

export const noteIndex=(s: Pick<ShipState, 'music'>)=>s.music<0?-1:Math.floor(s.music/BEAT);

export function livingDescription(s: ShipState) {
  if(s.mode==='trace') {
    if(s.chartLift) return 'Tracing lifted. The two brass pins are bare.';
    if(s.chartAngle) return Math.abs(s.chartAngle)+'° '+(s.chartAngle>0?'clockwise':'counterclockwise')+' · Match the rings to the pins.';
    return {coast:'The ridges follow the folds of the quilt.',depth:'The soundings circle the Great Brass Eye.',night:'One mark lies beyond the glass.'}[s.chart];
  }
  if(s.mode==='lens') return {
    gilt:s.specimenLamp?'A stroke of blue sea on the gilt.':'A flake of gilt in the nautilus.',
    thread:'The red strand has the twist of the home rope.',
    water:'Tiny swimmers glow at dusk in this drop of bottle water.'
  }[s.specimen];
  if(s.mode==='mess') {
    if(s.music>=0) return 'The music box · '+(noteIndex(s)+1)+' of 6';
    if(s.filled) return 'Tea in the eighth cup.';
    if(s.cup) return 'The blue cup fits the old ring.';
    return s.leafOpen?'A ring in the wood marks the eighth place.':'Seven settings and a blue cup on its hook.';
  }
  if(s.mode==='tea') {
    if(s.returned) return 'The tray is back. Someone left a sugared peel on the saucer.';
    if(s.tray===1) return s.filled?'Served. The eighth cup is full.':'Served through the hatch for seven.';
    if(s.serving) return 'Sliding the tray through the hatch…';
    if(s.pouring) return 'The water takes on colour…';
    if(s.pour===1) return s.brew==='mint'?'Mint tea is ready.':'Orange peel tea is ready.';
    return 'A chart scrap says “One sprig or a single curl.”';
  }
  if(s.mode==='rest') return s.still?'The hammock hangs still.':'The canvas sways beneath the Little Moon.';
  return '';
}

export function advanceLiving(s: ShipState,dt: number,reduced: boolean) {
  let next=s;
  if(s.mode==='rest' && s.restReduced!==reduced)
    next={...next,restReduced:reduced,still:reduced||s.still};
  for(const [key,target,speed] of [['leaf',+s.leafOpen,1.7],['drawer',+s.drawerOpen,2.8],
    ['pour',s.pouring?1:s.pour,.55],['tray',s.serving?1:s.tray,.88]] as const) {
    if(s[key]===target) continue;
    const delta=target-s[key];
    next={...next,[key]:reduced||Math.abs(delta)<=speed*dt?target:s[key]+Math.sign(delta)*speed*dt};
  }
  if(next.pouring && next.pour===1) next={...next,pouring:false};
  if(next.serving && next.tray===1) next={...next,serving:false,filled:next.cup};
  if(s.music>=0 && dt>0) {
    const time=s.music+dt;
    next={...next,music:time>=BEAT*TUNE.length?-1:time};
  }
  return next;
}

export function livingAction(s: ShipState,{type,index=-1,angle}: ShipEvent,reduced: boolean) {
  if(s.mode==='walking' && livingModes.includes(type))
    return {...s,mode:type,yaw:0,pitch:0,view:'',still:type!=='rest'||reduced,restReduced:reduced};
  if(!livingModes.includes(s.mode)) return s;
  if(type==='back') {
    // A half-poured pot can be retried. A tray already pushed through the
    // hatch finishes its one passage, even after the visitor steps away.
    return {...s,mode:'walking',yaw:0,pitch:0,view:'',chartDetail:false,flat:false,
      specimenZoom:false,specimenBack:false,still:true,pouring:false,pour:s.pouring?0:s.pour};
  }
  if(s.mode==='trace') {
    if(type==='sheet' && Number.isInteger(index) && SHEETS[index]) return {...s,chart:SHEETS[index],chartLift:false,chartAngle:30};
    if(type==='lift') return {...s,chartLift:!s.chartLift};
    if(type==='detail') return {...s,chartDetail:!s.chartDetail};
    if(s.chartLift) return s;
    if(type==='turn' && [0,1].includes(index)) angle=s.chartAngle+(index?5:-5);
    else if(type!=='rotate'||angle === undefined || !Number.isFinite(angle)) return s;
    const wrapped=Math.round(angle)%360;
    const degrees=wrapped>180?wrapped-360:wrapped< -180?wrapped+360:wrapped;
    return {...s,chartAngle:Math.abs(degrees)<=2?0:degrees};
  }
  if(s.mode==='lens') {
    if(type==='sample' && Number.isInteger(index) && SAMPLES[index]) return {...s,specimen:SAMPLES[index],specimenBack:false};
    if(type==='mirror') return {...s,specimenLamp:!s.specimenLamp};
    if(type==='enlarge') return {...s,specimenZoom:!s.specimenZoom,yaw:0,pitch:0};
    if(type==='card') return {...s,specimenBack:!s.specimenBack};
    if(type==='flat') return {...s,flat:!s.flat};
  }
  if(s.mode==='mess') {
    if(type==='leaf' && !s.cup && !s.drawerOpen && !s.drawer) return {...s,leafOpen:!s.leafOpen};
    if(type==='cup' && s.leaf===1 && s.leafOpen && !s.serving) return {...s,cup:!s.cup,filled:false};
    if(type==='drawer' && s.leaf===1 && s.leafOpen && s.music<0) return {...s,drawerOpen:!s.drawerOpen,yaw:0,pitch:0};
    if(type==='wind' && s.drawer===1 && s.drawerOpen && s.music<0) return {...s,music:0};
  }
  if(s.mode==='tea' && !s.serving) {
    if(type==='refill' && (s.returned||s.tray===1||s.pour>0)) return {...s,returned:false,pouring:false,pour:0,tray:0,filled:false,yaw:0,pitch:0};
    if(s.returned) return s;
    if((type==='mint'||type==='orange') && !s.pouring && !s.pour) return {...s,brew:type};
    if(type==='pour' && !s.pouring && !s.pour) return {...s,pouring:true};
    if(type==='serve' && s.pour===1 && !s.tray) return {...s,serving:true,yaw:0,pitch:0};
  }
  if(s.mode==='rest' && type==='still' && !reduced) return {...s,still:!s.still};
  return s;
}
