import type {Object3D} from 'three';
import type {Calendar, Weather} from '../../shared/world.ts';
import type {ShipPose} from '../../shared/ship-walk.ts';
import type {ViewPose} from './place-memory.ts';
import type {SpaceView} from './space-view.ts';
import type {loadShip} from './ship/index.ts';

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