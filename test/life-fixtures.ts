import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import type {LifeContext, LifeFrame} from '../public/space/life/types.ts';
import {lifeLayout} from '../shared/lakeside-life.ts';
import {LAKESIDE_SPACE} from '../shared/lakeside-space.ts';
import {LAKESIDE_DRESSING} from '../shared/lakeside-dressing.ts';
import {calendar, weather} from '../shared/world.ts';
import {stubArt} from './stub-art.ts';

type ContextFields = Partial<Omit<LifeContext, 'yard'>> & {yard?: Partial<LifeContext['yard']>};
type FrameFields = Partial<Omit<LifeFrame, 'calendar' | 'weather' | 'snapshot'>> & {
  calendar?: Partial<LifeFrame['calendar']>;
  weather?: Partial<LifeFrame['weather']>;
  snapshot?: {world: Partial<LifeFrame['snapshot']['world']>};
};

/** Use the real lakeside plan, with only the observed yard operations replaced. */
export function lifeContext({yard, ...fields}: ContextFields = {}): LifeContext {
  return {
    layout: lifeLayout(), scene: new THREE.Scene(), space: LAKESIDE_SPACE, dressing: LAKESIDE_DRESSING, art: stubArt(),
    yard: {
      sky: {zenith: [.83, .83, .75], horizon: [.83, .83, .75]},
      setWet() {}, setRipple() {}, setCottage() {}, setPathLights() {},
      ...yard,
    },
    ...fields,
  };
}

/** Supply normal clock and camera inputs without inventing any world occupants. */
export function presenterFrame(fields: FrameFields = {}): LifeFrame {
  const epoch = fields.epoch ?? fields.snapshot?.world.epoch ?? 0;
  const now = fields.now ?? 0;
  return {
    now, epoch, motion: true, motionSeconds: 0, realSeconds: 0, camera: new THREE.PerspectiveCamera(),
    study: null, fixture: null, rainAt: null, ...fields,
    snapshot: {world: {epoch, ...fields.snapshot?.world}},
    calendar: {...calendar(epoch, now), ...fields.calendar},
    weather: {...weather(epoch, now), ...fields.weather},
  };
}
