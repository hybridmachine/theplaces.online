import type * as THREE from 'three';
import type {Yard} from '../../shared/space.ts';
import type {Dressing} from '../../shared/lakeside-dressing.ts';
import type {InteriorPlan} from '../../shared/interior-plan.ts';
import type {Calendar, Weather, SCENES} from '../../shared/world.ts';
import type {createWindowViews} from './window-views.ts';
import {LAKESIDE_INTERIOR, SLICE_4C, SLICE_4D, SLICE_4E, SLICE_4F} from '../../shared/lakeside-interior.ts';
import {bareInterior, withoutRooms} from '../../shared/furniture.ts';
import {SKY_CAMERA} from '../../shared/celestial-projection.ts';
import {overcast} from './sky-dome.ts';

/** A context probe lets a non-WebGL host restore the last visit before choosing a fallback. */
export interface CanvasProbe {
  getContext(kind:'webgl2', options:WebGLContextAttributes): null;
}
export interface ViewOptions {
  space?: Yard;
  dressing?: Dressing;
  interior?: InteriorPlan | null;
  hideUnseen?: boolean;
  sky?: typeof SCENES[number]['sky'];
  onFailure?: () => void;
}

export interface IndoorFrame {
  flat?: boolean;
  camera?: THREE.PerspectiveCamera;
  mappedEye?: readonly number[] | null;
  target?: THREE.WebGLRenderTarget | null;
  portal?: number[][] | null;
  skylight?: ((eye: readonly number[], draw: () => boolean) => void) | null;
}

export type OverlayPass = (renderer: THREE.WebGLRenderer, eye: THREE.PerspectiveCamera) => void;
export interface WindowDraw {
  readonly prepared: ReturnType<typeof createWindowViews>['prepared'];
  draw(renderer: THREE.WebGLRenderer): boolean;
}
export interface Overlay extends WindowDraw {
  views: WindowDraw | null;
  overlay: OverlayPass;
  over: OverlayPass | null;
}

// The painterly pass at full or reduced filter resolution, or off (the scene drawn straight to the canvas).
export const PASS_SCALE = {full: 1, light: .6, off: null};
export const TIER_PASS: Record<string,string> = {full: 'full', light: 'light', plain: 'off'};
export const MAX_VERTICAL_FOV = 75;
export const FOG_DENSITY = .0009, LOOK_PER_PIXEL = .004;
// Distance from the stair's foot or top within which the opposite floor's furniture queue flushes (clears the entry spot 1.40 m from stairFoot).
export const STAIR_FLUSH_RADIUS = 1.0;
// Distance from the cabin's centre within which its realistic interior textures begin prefetching quietly in the background.
export const INTERIOR_PREFETCH_RADIUS = 7.5;
// The yard's light, day and night, mixed by calendar.light. Night stays dim and blue rather than black.
export const LIGHT = {day: {sky: '#dfe7ea', ground: '#7d7660', hemisphere: 1.7, sun: '#fff3dc', direct: 2.3},
  night: {sky: '#5d74a6', ground: '#262c3a', hemisphere: 1.1, moon: '#a9b8d6', direct: .7}};
// Full overcast takes this share from the sky's light, by day and night alike; cloud takes its own share from the sun or moon.
const OVERCAST_SHADE = .35, CLOUD_SHADE = .65;
export const clamp01 = (x: number) => Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0;
// For the scene description: above LAMP_SEEN of full a room's lamp counts as lit (the hall's night lamp burning low is), and below
// these the fire counts as out (by its level, not its flickering light) and its embers as cold.
export const LAMP_SEEN = .15, FIRE_SEEN = .05, EMBERS_SEEN = .1;
// The cabin interior is on by default; ?interior=0 leaves the door shut (mirroring ?space=0).
// With ?check, &bare=1 builds the view from the bare blueprint (no furniture), &furnish=first strips the queued rooms and
// &furnish=4b..4e strip later slices while keeping earlier queues, to compare captures; without ?check all are ignored.
// &bare=1 wins over &furnish=.
/** Resolve the cabin layout, including opt-in development fixtures. */
export function interiorSwitch(search = typeof location !== 'undefined' ? location.search : '') {
  const params = new URLSearchParams(search);
  if (params.get('interior') === '0') return null;
  if (!params.has('check')) return LAKESIDE_INTERIOR;
  if (params.get('bare') === '1') return bareInterior(LAKESIDE_INTERIOR);
  if (params.get('furnish') === 'first') return withoutRooms(LAKESIDE_INTERIOR, [...LAKESIDE_INTERIOR.furnishLater, ...(LAKESIDE_INTERIOR.furnishUpper ?? [])]);
  if (params.get('furnish') === '4b') return withoutRooms(LAKESIDE_INTERIOR, [...SLICE_4C, ...SLICE_4D, ...SLICE_4E, ...SLICE_4F], {keepQueue: true});
  if (params.get('furnish') === '4c') return withoutRooms(LAKESIDE_INTERIOR, [...SLICE_4D, ...SLICE_4E, ...SLICE_4F], {keepQueue: true});
  if (params.get('furnish') === '4d') return withoutRooms(LAKESIDE_INTERIOR, [...SLICE_4E, ...SLICE_4F], {keepQueue: true});
  if (params.get('furnish') === '4e') return withoutRooms(LAKESIDE_INTERIOR, SLICE_4F, {keepQueue: true});
  return LAKESIDE_INTERIOR;
}
// With ?check, &hide=0 draws every built room's furniture even when out of sight, to verify hiding changes no pixel; ignored without ?check.
export function hidingSwitch(search = typeof location !== 'undefined' ? location.search : '') {
  const params = new URLSearchParams(search);
  return !(params.has('check') && params.get('hide') === '0');
}
// ?puzzle=0 leaves the study desk an ordinary desk: no button and nothing asked for.
export const puzzleSwitch = (search = typeof location !== 'undefined' ? location.search : '') => new URLSearchParams(search).get('puzzle') !== '0';
// The captain's chess set is still being made, so it is aboard only with ?chess=1. It goes with the ship, which ?ship=0 turns off.
export function chessSwitch(search = typeof location !== 'undefined' ? location.search : '') {
  const params = new URLSearchParams(search);
  return params.get('chess') === '1' && params.get('ship') !== '0';
}
// With ?check, &mementoFail=load|model|draw|map has that part of the objects or the map fail, to see what is left; ignored without ?check.
export function mementoFault(search = typeof location !== 'undefined' ? location.search : '') {
  const params = new URLSearchParams(search);
  return params.has('check') ? params.get('mementoFail') : null;
}
// With ?check, &chessFail= has that part of the captain's chess set fail, each time the box is opened, to see what is left; ignored without ?check.
//   load: its style sheet can't be fetched          worker: the browser has no Worker
//   engine: whoever is asked first stops over it     engine-twice: so does everybody asked after that
//   search: whatever the swallow asks fails         scene: the island can't be finished
//   texture: none of its textures can be painted    context: the 3D view is lost as soon as dark has a move to think about
export function chessFault(search = typeof location !== 'undefined' ? location.search : '') {
  const params = new URLSearchParams(search);
  return params.has('check') ? params.get('chessFail') : null;
}
/** How long to wait, in ms, before asking again for a part whose request has failed this many times: 2, 4, 8 and 16 s, and then for ever. */
export const askAgainAfter = (failures: number) => failures > 4 ? Infinity : 1000 * 2 ** failures;
export const PHONE_CANVAS = 760;   // px: a canvas no wider than this the short way has a use for only half the desk's detail
// Something is kept here once a box has been opened. memory.js has the same name, but a new visitor does not load it.
export const PUZZLE_KEY = 'a-view:jigsaw:lakeside-cottage';
export const verticalFov = (aspect: number) => Math.min(MAX_VERTICAL_FOV, 2 * Math.atan(Math.tan(SKY_CAMERA.horizontalFov / 2) / aspect) * 180 / Math.PI);

export function arrivalForAspect(space: Yard, aspect: number) {
  const original = space.arrival;
  // Pan toward the door as the viewport narrows, without moving the landmarks.
  if (!Number.isFinite(aspect) || aspect <= 0 || aspect >= 1) return original;
  return {...original, yaw: original.yaw - .48 * (1 - aspect)};
}

// The light's strengths for a calendar and weather: blend (night 0 to day 1), the hemisphere's intensity, whether the sun
// (or else the moon) lights the yard, and the directional light's intensity before that body's own opacity and phase.
export function lightLevels(calendar: Pick<Calendar, 'light'>, weather: Pick<Weather,'cloud'>) {
  const blend = Math.max(0, Math.min(1, calendar.light)), sun = blend >= .5, {day, night} = LIGHT;
  const hemisphere = (night.hemisphere + (day.hemisphere - night.hemisphere) * blend) * (1 - OVERCAST_SHADE * overcast(weather));
  // Fade through the hand-over so the shadow side never jumps.
  const handover = Math.min(1, Math.abs(blend - .5) / .15);
  return {blend, sun, hemisphere, direct: (sun ? day.direct : night.direct) * (1 - weather.cloud * CLOUD_SHADE) * handover};
}
/** How much of the sun there is, from none at dusk or under full cloud to 1. */
export const sunshine = (calendar: Pick<Calendar, 'light'>, weather: Pick<Weather,'cloud'>) => Math.max(0, Math.min(1, 2 * calendar.light - 1)) * (1 - overcast(weather));
