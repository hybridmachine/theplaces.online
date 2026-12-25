import type {BufferGeometry, Texture} from 'three';
import type {FurnitureEntry, InteriorPlan} from '../../../shared/interior-plan.ts';
import type {LightField} from '../../../shared/interior-light.ts';
import type {createKit} from './furniture-kit.ts';
import type {COLOURS} from './furniture-materials.ts';

/** A point in the piece's local frame mapped to cabin metres. */
export type Placement = ((...xyz: number[]) => number[]) & {room?: string};
export type Colour = (point: number[]) => number[];
export type ColourOf = (point: number[], row: number) => number[];
export type Tint = (base: readonly number[], seed: number, depth?: number) => Colour;
export type Paint = Colour | readonly number[];
export type Patch = (s: number, t: number) => number[];
export type Lit = (mesh: BufferGeometry, room?: string) => BufferGeometry;
export type Place = (p: number[]) => number[];
export type FloorOf = (z: number) => number;
export interface FaceOptions {
  place?: Place; floorOf?: FloorOf; tile?: number; uvOffset?: number[];
  uvAt?: ((p: number[]) => number[]) | null; swapUv?: boolean;
  cols?: number; rows?: number; weigh?: LightField['weigh'];
}
export type Face = (patch: Patch, across: number, up: number, outward: readonly number[], colour: Colour, options?: FaceOptions) => BufferGeometry;
export interface KitOptions {face?: Face; lit: Lit}
export interface ShapeOptions {
  tile?: number; tuck?: string[]; skip?: string[]; swapUv?: boolean;
  seed?: number; broken?: number; hollow?: number; cuts?: {cols?: number; rows?: number};
}
export interface CushionOptions {
  seed?: number; tile?: number; bulge?: number; sag?: number; skip?: string[]; taper?: number; cuts?: number;
}
export interface PolygonTools {
  tri(a: number[], b: number[], c: number[], colour: Paint, hint?: number[] | null): void;
  poly(points: readonly (readonly number[])[], triangles: readonly (readonly number[])[], colour: Paint | Paint[], options?: {nHint?: readonly number[] | null; uvs?: readonly (readonly number[])[] | null}): void;
  tube(points: readonly (readonly number[])[], radii: readonly number[] | number, colour: Paint, options?: {sides?: number; capStart?: boolean; capEnd?: boolean}): void;
}

export interface Placed extends FurnitureEntry {
  at: number[]; turn: number; lift: number; index?: number; count?: number;
  parent?: Support;
}
export type Support = Placed | {kind: 'mantel'; deep: number};
export type FurnitureKit = ReturnType<typeof createKit>;
export type Meshes = Record<string, BufferGeometry[]>;
export type Pigment = keyof typeof COLOURS;
export type Shade = (k?: number, spread?: number, times?: number) => Colour;
export type Palette = Record<Pigment, Shade> & {
  seed: number; random(k: number): number; shade: Shade;
  colour(rgb: readonly number[], k?: number, spread?: number): Colour;
  surface(name: string, k?: number, spread?: number, times?: number): Colour;
};
export interface RecipeContext {interior: InteriorPlan; treads: number; plain: FurnitureKit}
export type Recipe = (kit: FurnitureKit, entry: Placed, palette: Palette, scene: RecipeContext) => Meshes;
export type Recipes = Record<string, Recipe>;
export interface Art {surfaces: Record<string, Texture | null>}

export type Materials = Record<string, import('three').Material>;
export type InteriorLight = ReturnType<typeof import('./light.ts').createInteriorLight>;
export type SphereVisitor = (sphere: import('three').Sphere) => void;
export interface SurfaceMaterials {
  interior: InteriorPlan; light: InteriorLight | null; materials: Materials;
  tints: {plaster: Colour; boards: Colour; wood?: Colour; iron?: Colour};
}
export interface FireplaceOptions extends SurfaceMaterials {
  art: Art; interiorArt?: Art | null; face: Face; tint: Tint;
  upperWall?: {tile: number; colour: Colour; material: import('three').Material; flatKey: string} | null;
}
export interface FittingOptions extends SurfaceMaterials {field: LightField}


export interface TrimOptions {
  interior: InteriorPlan; face: Face; colour: Colour; tile: number;
  into(room?: import('../../../shared/interior-plan.ts').Room | null): Place;
  roomOf(id?: string): import('../../../shared/interior-plan.ts').Room | undefined;
  skipIds?: Iterable<string>; treads?: number;
}
export interface StringerOptions {
  interior: InteriorPlan; face: Face; colour: Colour; treadColour: Colour; tile: number; treads?: number; floorOf: FloorOf;
}

export interface FurnitureOptions {
  interior: InteriorPlan; art: Art; interiorArt?: Art | null;
  light: InteriorLight | null; flat?: Materials | null; face: Face; lit: Lit; tint: Tint;
  materials: Materials; treads: number; recipes?: Recipes; only?: ReadonlySet<string> | null; name?: string;
  weightsAt?(point: number[], normal: number[], roomId: string): ReturnType<LightField['weigh']>;
}
export interface MeshRange {mesh: string; first: number; count: number}
export interface MiniaturePart extends MeshRange {knot: number[]}
