import type {RoomBounds} from './room.ts';
import type {LAKESIDE_INTERIOR} from './lakeside-interior.ts';

/** Cabin coordinates are metres across (a) and back from the front wall (d). */
export interface Rect {a: readonly number[]; d: readonly number[]}
export interface Obstacle extends Rect {floor: number; id?: string}
export interface Room extends RoomBounds {name: string}
export type Axis = 'a' | 'd';
export interface Opening {id: string; floor: number; rooms: string[]; line: Axis; at: number; span: number[]}

export interface FurnitureEntry {
  id: string;
  kind: string;
  room: string;
  at?: number[];
  size?: number[];
  turn?: number;
  wall?: Axis;
  line?: number;
  along?: number[];
  z?: number;
  on?: string;
}
export interface MountedEntry extends FurnitureEntry {wall: Axis; line: number; along: number[]; z: number}
export interface StandingEntry extends FurnitureEntry {at: number[]}

/** The plan before optional room contents have been assembled. */
export interface Furnishings {
  furniture?: readonly FurnitureEntry[] | null;
  rooms?: readonly RoomBounds[];
  obstacles?: readonly Obstacle[];
  breasts?: readonly Obstacle[];
  furnishLater?: readonly string[];
  furnishUpper?: readonly string[];
}
export type LaterDetails = 'stairRail' | 'spots';
export type InteriorPlan = Partial<Pick<typeof LAKESIDE_INTERIOR, LaterDetails>> &
  Omit<typeof LAKESIDE_INTERIOR, keyof Furnishings | LaterDetails> & Omit<Furnishings, "rooms"> & {
  rooms: Room[];
  obstacles: readonly Obstacle[];
};
export type CabinWindow = InteriorPlan['windows'][number];
