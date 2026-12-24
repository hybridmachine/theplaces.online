import type {Browser, Page} from 'playwright';
import type {ShipState} from '../shared/ship-actions.ts';
import type {Pose} from '../shared/walker.ts';

/** Settings shared by the independent Celestial browser checks. */
export interface ShipCheck {
  browser: Browser;
  base: string;
  directory: string;
  shipBaselinePose: Pose;
  waitRender(page: Page): Promise<void>;
}

export interface Station {
  page: Page;
  phone: boolean;
  at(s: number, p: number, yaw: number, pitch: number, surface?: string): Promise<void>;
  stand(id: string): Promise<void>;
  press(action: string): Promise<void>;
  settled(key: keyof ShipState, value: string | number): Promise<unknown>;
  shot(name: string, seconds?: number): Promise<void>;
  entrance(id: string, a: number[], b: number[]): Promise<void>;
  light(study: string | null): Promise<void>;
  trim(mark: number, angle: number): Promise<void>;
  read(): Promise<ShipState>;
  waitRender: ShipCheck['waitRender'];
}

export interface RecoveryRow {
  name: string;
  flags: string;
  tier: string;
  reduced: boolean;
  failed?: string[];
  failure?: string;
  errors: string[];
  expected: string[];
  ok: boolean;
  detail: string[];
  blocked: string[];
  shaders?: {errors: number; cabin: boolean; decks: boolean; rig: boolean};
  disposed?: boolean;
  restored?: {pose: Pose; mode: string};
  state?: {place?: string; position: number[]; oak: boolean; canBoard: boolean; aboard: boolean};
  after?: {moving: boolean; aspect: number; styles: number};
  cancel?: {cancelled: boolean; aboard: boolean; target: boolean; template: boolean};
  archives?: Record<string,number>[];
  direct?: boolean;
  reply?: string | null;
  skipped?: readonly string[];
}
export interface RecoveryOptions {
  flags?: string;
  tier?: string;
  reduced?: boolean;
  record?: (Pose & {version: number}) | null;
  inject?: (page: Page, row: RecoveryRow) => Promise<unknown>;
}

export interface FramePass {
  tier: string;
  width: number;
  height: number;
  errors: string[];
  frames: ReviewFrame[];
}
interface Difference {changed: number}
export interface ReviewFrame {
  name: string;
  model: number;
  pose: Pose;
  controls?: number;
  drawn?: number;
  comparedWith?: string;
  crossing?: number;
  visibility?: Difference | null;
  change?: Difference | null;
  repeats?: Difference[];
}
export interface FrameReport {
  browser: string;
  passes: Record<string, FramePass>;
  limits: {frame: string; strafe: number; metres: number}[];
  drawn: unknown[];
  controls: unknown[];
}
