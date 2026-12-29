// The crossing between the Sky Room and the ship in the bottle: boarding, coming back, and taking up a saved visit. The captain's chess set is
// opened from here too, since it is reached only from aboard and none of its own files may be asked for before that.
import type {Object3D} from 'three';
import type {Calendar, Weather} from '../../shared/world.ts';
import type {ShipPose} from '../../shared/ship-walk.ts';
import type {ViewPose} from './place-memory.ts';
import type {SpaceView} from './space-view.ts';
import type {loadShip} from './ship/index.ts';
import * as THREE from '../assets/vendor/three-0.170.0.module.js';
import {plain as pose, shipHome} from './place-memory.ts';

export type Preview = NonNullable<Awaited<ReturnType<typeof loadShip>>>;
export interface ShipMetrics {
  import?: number;
  build?: number;
  maxSlice?: number;
  slices?: number;
  offscreenCompile?: number;
  displayCompile?: number;
  pipeline?: number;
  art?: number;
  decode?: number;
  worker?: number;
  archives?: Record<string, number>[];
  prepared?: number;
  templateBytes?: number;
  firstDraw?: number;
  ready?: number;
  started?: number;
  arrival?: number;
  update?: number;
}

/** Time and lighting passed from the cabin into the Celestial. */
export interface ShipFrame {
  tier: string;
  calendar: Calendar;
  weather: Weather;
  motionSeconds: number;
  realSeconds: number;
  study: string | null;
  stale: boolean;
  paused: boolean;
  motion: boolean;
  reducedMotion: boolean;
  variant: string;
  crossing?: number | null;
  /** Another eye than the visitor's, on the way to the chess box and back. */
  eye?: {display: ShipPose & {eyeHeight?: number}; zoom: number};
  timing?: ShipMetrics;
}

export interface BottleCheck {
  group: Object3D;
  key: string;
  hit: {distance: number; glass: boolean} | null;
  time: number;
}

export interface OpeningShip extends BottleCheck {
  stage: 'preparing' | 'shrinking';
  hit: NonNullable<BottleCheck['hit']>;
  start: number;
  saved: ViewPose | null;
  home: ViewPose;
  metrics: ShipMetrics;
  preview?: Preview;
  cancelDecks?: (() => void) | null;
  ready?: () => void;
  holdView?: boolean;
}

export interface ReturningShip {
  stage: 'returning';
  time: number;
  preview: Preview;
  holdView: boolean;
}

/** A ship passage starts after both the cabin and the yard are ready. */
export interface ShipHost extends SpaceView {
  canvas: HTMLCanvasElement;
  inside: NonNullable<SpaceView['inside']>;
  interior: NonNullable<SpaceView['interior']>;
  openings: NonNullable<SpaceView['openings']>;
  renderer: NonNullable<SpaceView['renderer']>;
  life: NonNullable<SpaceView['life']>;
  shipAllVisible?: boolean;
}

export function canHostShip(view: SpaceView): view is ShipHost {
  return 'getBoundingClientRect' in view.canvas && !!(view.inside && view.interior && view.openings && view.renderer && view.life);
}

export async function boardShip(view: SpaceView,saved: ViewPose | null) {
  if(view.aboard || !view.canPreviewShip || !canHostShip(view)) return;
  const check = view.bottleCheck;
  if(!check?.hit) return;
  view.resumeShip=null;
  view.clearMotion();
  view.shipError=false;
  const request: OpeningShip = {stage:'preparing',saved,home:pose(view.state),...check, hit: check.hit,
    start:performance.now(),metrics:{}};
  view.openingShip = request;
  try {
    const {loadShip}=await import('./ship/index.ts');
    request.metrics.import=performance.now()-request.start;
    if(request!==view.openingShip) return;
    const preview=await loadShip(THREE,view,request);
    if(request!==view.openingShip) { preview?.dispose();return; }
    if(!preview) { view.finishShip(); return; }
    request.preview=preview;
    await new Promise<void>(resolve=>{request.ready=resolve;});
  } catch(error) {
    if(request===view.openingShip) view.finishShip(error);
  }
}

// Back by the way they came, with the glass closing, or at once where there is nothing to show.
export function leaveShip(view: SpaceView,error?: unknown) {
  // A fade that is carrying them off the ship, or about it, is finished first.
  if(!view.aboard || !error && view.passage?.busy) return;
  view.closeChess();
  if(error || view.openingShip || !view.motion || !view.shipPreview || view.shipPreview.path.cut)
    return view.finishShip(error);
  view.clearMotion();
  // Away from the knot, keep this exact view until the glass closes.
  // Reversing the gangway camera here would jump through the cabin walls.
  view.openingShip={stage:'returning',time:performance.now(),preview:view.shipPreview,
    holdView:!view.shipPreview.atLanding()};
}

// Standing in the Sky Room again, with whatever was opened given back.
export function finishShip(view: SpaceView,error?: unknown) {
  const request=view.openingShip, preview=view.shipPreview ?? request?.preview;
  if(!request && !preview) return;
  view.closeChess();
  const home=view.state.place==='ship'?view.state.home:request?.stage !== 'returning' ? request?.home : undefined;
  if (request?.stage !== 'returning') request?.cancelDecks?.();
  view.openingShip=null;view.shipPreview=null;view.shipGlint=0;
  view.state=shipHome(view.walkPlan,home) ?? pose(view.arrival);
  view.clearMotion();
  if(preview) {
    view.shipControls=preview.controls.liveSettings;
    view.bottleGroup?.userData.celestial.setLamp(preview.controls.mooredLamp);
    view.tellMementos(visit=>visit.shelf('ship',null));   // before what they lie on goes
    preview.dispose();
  }
  if (request?.stage !== 'returning') request?.ready?.();
  view.bottleCheck=null;
  if(!view.failed && !view.disposed) view.flushPlace();
  if(error) {
    view.shipError=true;
    console.warn('The Celestial is unavailable.',error);
  }
}

// The ship, or the crossing to or from it, for one frame.
export function drawShip(view: SpaceView,frame: ShipFrame) {
  const request=view.openingShip;
  if(!request) return view.shipPreview?.draw(frame);
  const preview=request.preview;
  if(!preview) return;
  if(request.stage==='preparing') {
    const t=performance.now();
    preview.warm(frame);
    request.time=performance.now();
    request.metrics.firstDraw=request.time-t;
    request.metrics.ready=request.time-request.start;
    request.stage='shrinking';
    view.clearMotion();
  }
  const returning=request.stage==='returning';
  const progress=(!view.motion || preview.path.cut)?1:Math.min(1,(performance.now()-request.time)/(returning?660:960));
  const k=returning?1-progress:progress;
  view.shipGlint=Math.max(0,1-Math.abs(k-.5)*8)+.32*Math.max(0,1-Math.abs(k-.32)*16);
  if(returning && progress===1) { view.finishShip(); return; }
  if(k<.5) return preview.path.cabin(k*2);
  const ids=preview.draw({...frame,paused:true,crossing:k===1||request.holdView?null:k*2-1});
  if(!returning && progress===1) {
    view.shipPreview=preview;
    view.openingShip=null;
    view.state={place:'ship',...preview.pose,home:request.home};
    view.clearMotion();
    request.metrics.started=request.start;
    request.metrics.arrival=performance.now()-request.start;
    view.shipMetrics=request.metrics;
    request.ready?.();
    view.shipCue?.('rope');
  }
  return ids;
}

// For how long, in ms, to wait for each part of the chess set that is on its way. At 150 kbit/s all of them come in time. A slower connection may take
// a second press, for which whatever has come by then is kept.
export const LATEST = 30_000;
/** What is coming, or an error if it hasn't come by the latest, or as soon as nobody wants it any more. A request that is neither answered nor refused would otherwise be waited for for ever. */
export const inTime = <T>(coming: Promise<T>, what: string, signal?: AbortSignal) => new Promise<T>((resolve, reject) => {
  const closed = () => reject(new Error('The box was closed before it had opened.')), bell = setTimeout(() => reject(new Error(`${what} never came.`)), LATEST);
  if (signal?.aborted) closed(); else signal?.addEventListener('abort', closed, {once: true});
  coming.then(resolve, reject).finally(() => { clearTimeout(bell); signal?.removeEventListener('abort', closed); });
});
// The chess set is asked for when its box is pressed. Not in a fade, which may be taking the visitor somewhere else.
export async function openChess(view: SpaceView) {
  if (view.chessStage || view.passage?.busy || !view.shipPreview || view.openingShip || !canHostShip(view)) return;
  const request = view.openingChess = {};
  view.chessError = false; view.clearMotion();
  try {
    const [{ChessVisit}] = await inTime(Promise.all([view.loadChess(), view.readyChess?.()]), 'The way into the chess set');
    if (request !== view.openingChess) return;
    const chess = view.chess = new ChessVisit(view, {changed: () => {
      if (chess.stage === null && chess === view.chess) { view.chess = null; if (chess.failure) view.chessFailed(chess.failure, chess.reason); }
      view.shipChanged?.();
    }});
    view.openingChess = null;
    await chess.open();
  } catch (error) { if (request === view.openingChess) { view.openingChess = null; view.chessFailed(error); } }
}

// A saved visit waits for the cabin's rooms, or a clear view of the bottle if that comes first, and for a journey being made
// ready, which may never set out. A journey to the ship waits for its fade to end. The visitor asked for that one, so they
// are told if it can't be boarded.
export function resumeVisit(view: SpaceView) {
  if(view.resumeShip && view.shown && !view.passage?.busy && view.travel?.state !== 'preparing' && (!view.inside?.pending.length || view.canPreviewShip)) {
    const saved=view.resumeShip;
    view.resumeShip=null;
    view.bottleCheck=null;
    if(view.canPreviewShip) view.previewShip(saved);
    else if(view.travel?.state) view.shipError=true;
  }
}
