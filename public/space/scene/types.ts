import type {Dressing} from '../../../shared/lakeside-dressing.ts';
import type {Yard} from '../../../shared/space.ts';
import type {SpaceArt} from '../art-loader.ts';

export interface SceneOptions {
  space: Yard;
  dressing: Dressing;
  art: SpaceArt;
}

export type CloudUniforms = Record<string, {value: unknown}>;
export interface SkyColours {
  zenith: readonly number[];
  horizon: readonly number[];
}

export interface Ripple {
  center: readonly number[];
  radius: number;
  age: number;
  variation: number;
}

export interface Reed {
  x: number;
  y: number;
  scale: number;
}
