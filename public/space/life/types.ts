import type * as THREE from 'three';
import type {Calendar, Weather} from '../../../shared/world.ts';
import type {WorldState} from '../../../shared/world-state.ts';
import type {SceneOptions} from '../scene/types.ts';

/** Review pages can supply individual conditions without running the world clock. */
export interface LifeFixture {
  bird?: {state: WorldState['bird']; now: number};
  cottagePose?: {main: number; second: number; open: number};
  coincidence?: {state: unknown; now: number};
  surface?: import('../../../shared/surface-weather.ts').Surface | null;
  gardenDay?: number;
  lamps?: number[];
  hearth?: {fire: number; embers: number};
}

export type LifeLayout = ReturnType<typeof import('../../../shared/lakeside-life.ts').lifeLayout>;

export interface LifeContext extends SceneOptions {
  layout: LifeLayout;
  scene: THREE.Scene;
  yard: Pick<ReturnType<typeof import('../scene/index.ts').buildScene>,
    'setCottage' | 'sky' | 'setPathLights' | 'setRipple' | 'setWet'>;
}

export interface LifeSample {
  snapshot: {world: Partial<Omit<WorldState, 'cottage' | 'coincidences' | 'version' | 'nest'>> & {
    epoch: number;
    nest?: Partial<WorldState['nest']>;
    cottage?: unknown;
    coincidences?: unknown;
  }};
  now: number;
  study?: string | null;
  motion: boolean;
  fixture?: LifeFixture | null;
}

export interface LifeInput extends LifeSample {
  conditions: {calendar: Calendar; weather: Weather};
  motionSeconds: number;
  realSeconds: number;
  camera: THREE.Camera;
  rainAt?: THREE.Vector3 | null;
}

export type LifeFrame = ReturnType<typeof import('./index.ts').lifeFrame>;

export interface Presenter {
  update(frame: LifeFrame): boolean | void;
  aim?(camera: THREE.Camera): void;
  dispose(options?: {final?: boolean}): void;
}
