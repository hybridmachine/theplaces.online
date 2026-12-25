import type * as THREE from 'three';

export type Vector = readonly number[];

export type {OakRoom} from '../../shared/oak-rooms.ts';

/** Lighting and motion values shared by animated oak furnishings. */
export interface OakFrame {
  motionSeconds: number;
  wind: number;
  rain: number;
  calendar: { light: number; hour?: number };
  weather: { cloud: number; rain?: number } | null;
}

export type OakUpdate<Frame = OakFrame> = (mesh: THREE.Mesh, frame: Frame) => void;

/** Geometry builders supplied by the current room's lighting and material batch. */
export interface OakKit<Frame = OakFrame> {
  THREE: typeof THREE;
  bare?: boolean;
  lit(g: THREE.BufferGeometry, colour: Vector | null, name?: string): void;
  rod(points: readonly Vector[], colour?: Vector, name?: string, sides?: number): void;
  box(x: number, y: number, z: number, w: number, d: number, h: number, colour?: Vector, name?: string, index?: THREE.BufferAttribute | null): void;
  animated?(g: THREE.BufferGeometry, colour: Vector | null, name: string, pivot: Vector, update: OakUpdate<Frame>): THREE.Mesh | void;
}

export interface OakTools extends OakKit {
  face(origin: Vector, u: Vector, v: Vector, outward: Vector, colour: Vector, name?: string): void;
  beam(u: number, z: number, width: number, height: number, tint?: Vector, inset?: number, depth?: number): void;
  newel(x: number, y: number, z: number): boolean;
}