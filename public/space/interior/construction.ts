import type {BufferGeometry, Material, Object3D, MeshBasicMaterial, MeshLambertMaterial, Sphere} from 'three';
import type {InteriorPlan} from '../../../shared/interior-plan.ts';
import type {CabinPane} from '../../../shared/window-views.ts';
import type {doorBoxes, seenFrom} from '../../../shared/sight.ts';
import type {Art, Colour, Face, FurnitureKit, InteriorLight, Lit, Recipes} from './model.ts';

export interface InteriorOptions {
  interior: InteriorPlan; art: Art; interiorArt?: Art | null; openings: readonly CabinPane[];
  recipes?: Recipes; sight?: typeof seenFrom; doors?: typeof doorBoxes;
}
export interface WallHole {x0: number; x1: number; z0: number; z1: number; door?: boolean}
export interface FloorHole {a0: number; a1: number; d0: number; d1: number}
export type Section = (a0: number, a1: number, d0: number, d1: number) => void;
export interface WallSurface {list: BufferGeometry[]; tile: number; colour: Colour; slot: string}
export type Surfaces = Record<string, MeshLambertMaterial | MeshBasicMaterial>;
export type Finish = NonNullable<Parameters<InteriorLight['material']>[0]>;
export type Planes = readonly (readonly number[])[];
export type Views = readonly {rect: readonly number[]}[];
export interface SetStats {rooms: string[]; vertices: number; meshes: number; ms: number}
export type Furniture = ReturnType<typeof import('./furniture.ts').buildFurniture>;

/** A room may own extra geometry which shares the cabin lighting and visibility. */
export interface Attachment extends Attaching {
  THREE: typeof import('three'); kit: FurnitureKit; face: Face; lit: Lit; dark: Colour; interior: InteriorPlan;
}
/** What every place with painted-in light gives for a thing that is put in it. */
export interface Attaching {
  material(options: Finish | string): Material;
  /** Adds what gives light of its own, all of it inside `sphere`: drawn over whatever is seen through the windows, which would else be
   * drawn over it. It comes, goes and is hidden with the thing. Its materials are the caller's own, and its renderOrder above the panes'. */
  over(object: Object3D, sphere: Sphere): void;
}
export type Attach = (context: Attachment) => Object3D;
