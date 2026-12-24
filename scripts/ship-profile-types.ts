import type {Object3D} from 'three';
import type {ShipPose} from '../shared/ship-walk.ts';

export interface DrawCount {
  calls: number;
  triangles: number;
}
interface Pass extends DrawCount {
  pass: string;
}
interface Upload {
  calls: number;
  ms: number;
  max: number;
}

/** Installed only on the page used for timing a Celestial visit. */
export interface Probe {
  pending: Set<number>;
  cues: string[];
  targets: number;
  uploads?: Record<'texture' | 'buffer', Upload> | null;
  passes?: Pass[] | null;
  inspect?: ((scene: Object3D, pass: string) => void) | null;
  submit?: number;
  complete?: number | null;
  disposed: number;
}

export interface ViewFrame extends DrawCount {
  live: string[];
  sky: boolean;
  passes: Pass[];
}
export interface WalkFrame extends ViewFrame {
  elapsed: number;
  pose: ShipPose;
}
export interface TimedFrame {
  frame: WalkFrame;
  entered: number;
  exited: number;
  renderMs: number;
}

export interface Inventory {
  hardware: {gpu: string | null; dpr: number; buffer: number[]; tier: string};
  frames: (ViewFrame & {name: string})[];
  textures: {name: string; width: number; height: number; bytes: number}[];
  geometryBytes: number;
  textureBytes: number;
  templateBytes: number;
  target: {width: number; height: number; bytes: number};
}
