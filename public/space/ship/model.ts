import type {Mesh, Texture, Camera, Group} from 'three';
import type {ShipControls} from '../../../shared/ship-actions.ts';
import type {ShipPoint} from '../../../shared/ship-walk.ts';
import type {InteriorLight} from '../interior/model.ts';

export type Vector = readonly number[];
export type Path = readonly Vector[];
export type Paint = Vector | Path;
export type Trace = (t: number) => Vector;
export type Surface = (u: number, v: number) => Vector;
export type Point = (x: number, y: number, z: number) => Vector;

/** Geometry writers use ship metres, measured from the stern along the centreline. */
export interface ShipKit {
  use(room: string | null, finish?: string, surface?: string | null, part?: string): void;
  face(c: Paint, a: Vector, b: Vector, d: Vector, e?: Vector, uv?: Path): void;
  box(c: Vector, a: number, b: number, p: number, q: number, h: number, k: number): void;
  rod(c: Vector, a: Vector, b: Vector, radius: number, steps?: number, endRadius?: number, caps?: boolean): void;
  panel(name: string, c: Vector, points: Path, coords?: Path): void;
  curve(c: Vector, radius: number, segments: number, point: Trace, sides?: number): void;
}
interface BatchKey {room: string | null; finish: string; surface: string | null; part: string; key: string}
export interface RawBatch extends BatchKey {
  index: number[]; position: number[]; normal: number[]; color: number[]; uv: number[]; light: number[];
}
export interface DeckBatch extends BatchKey {
  index: Uint16Array | Uint32Array; position: Float32Array; normal: Float32Array; color: Float32Array;
  uv: Float32Array; light: Float32Array; bounds?: number[]; mask?: Uint8Array<ArrayBuffer>;
}
export interface DeckFrame {
  actions?: ShipControls; tier?: string; motionSeconds?: number; reducedMotion?: boolean;
  calendar?: {light?: number}; weather?: {cloud?: number}; pose?: ShipPoint; camera?: Camera;
  allVisible?: boolean; variant?: string;
}
export interface ShipArt {surfaces?: Texture; fittings?: Texture; papers?: Texture}
export interface DeckOptions {art?: ShipArt | null; buffers?: DeckBatch[] | null}
/** What a visitor has brought aboard: shown with the rooms it is in, and given up to flat colour with them. */
export interface DeckGuest {show(): void; fallBack(): void}
export interface InstallOptions {
  scene: Group; light: InteriorLight; map: Texture; masks: Texture; art?: ShipArt | null;
  batches: DeckBatch[]; reuse: boolean; dispose(): void;
}
export type Parts = readonly Mesh[];

export type Hull = (station: number, height: number) => number;
export type StudyPaint = number[] | ((p: number[]) => number[]) | null;
export type StudySurface = (u: number, v: number) => number[];
export type StudyFace = (surface: StudySurface, tint: StudyPaint, finish: string, options: import('../geometry.ts').SheetOptions) => import('three').BufferGeometry;
export type StudyRod = (points: Path, tint: StudyPaint, finish?: string, sides?: number) => import('three').BufferGeometry;
export type StudyPut = (geometry: import('three').BufferGeometry, tint: StudyPaint, finish?: string) => void;
export interface StudyOptions {art?: ShipArt | null; buffers?: ArrayBuffer | null}
