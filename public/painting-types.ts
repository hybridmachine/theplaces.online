import type {Calendar, Weather, SCENES} from '../shared/world.ts';
import type {Surface} from '../shared/surface-weather.ts';
import type {celestialPose} from '../shared/sky.ts';

export type FullScene = typeof SCENES[number];
export type Scene = Omit<FullScene, 'foliage'|'cottageLife'> & Partial<Pick<FullScene, 'foliage'|'cottageLife'>>;
export type UniformValue = number | number[] | Float32Array<ArrayBuffer>;
export type Locations = Map<string, WebGLUniformLocation | null>;

export interface LayerFrame {
  calendar: Pick<Calendar,'light' | 'elevation'>;
  weather: Pick<Weather,'cloud' | 'rain'>;
  crop: number[];
  offset: number[];
  diagnostics?: boolean;
}
export interface WindFrame extends LayerFrame {
  motionSeconds: number;
  windOverride?: number | null;
  rest?: boolean;
  only?: string[] | null;
}
export interface SurfaceFrame extends LayerFrame {
  motionSeconds: number;
  surface: Surface | null;
}
export type CottagePose = NonNullable<ReturnType<typeof import('../shared/cottage.ts').sampleCottage>>;
export interface CottageFrame extends LayerFrame {pose: CottagePose | null}
export interface SkyFrame extends Partial<Pick<LayerFrame, 'crop' | 'offset'>> {
  calendar: Calendar;
  weather: Weather;
  realSeconds: number;
  motionSeconds?: number;
  celestialTime?: number;
  camera?: Scene['sky']['camera'];
  moon?: Parameters<typeof celestialPose>[1];
  debug?: number;
  visibleLayers?: number[];
  effects?: number;
  synthetic?: boolean;
  uniforms?: Record<string, UniformValue>;
  ripple?: ReturnType<typeof import('../shared/coincidences.ts').sampleCoincidence>;
}

export interface Preview {
  conditions?: {calendar: Calendar; weather: Weather};
  realSeconds?: number;
  motionSeconds?: number;
  celestialTime?: number;
  camera?: SkyFrame['camera'];
  moon?: SkyFrame['moon'];
  debug?: number;
  visibleLayers?: number[];
  bird?: {state: unknown; now: number} | null;
  coincidence?: {state: unknown; now: number} | null;
  cottagePose?: CottagePose | null;
  surface?: Surface | null;
  foliageWind?: number | null;
  foliageRest?: boolean;
  foliageOnly?: string[] | null;
}
