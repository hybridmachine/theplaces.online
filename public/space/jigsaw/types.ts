import type {JigsawMemory} from './memory.ts';
import type {TableRoot} from './dom.ts';
import type {PaintCut} from './table-paint.ts';
import type {outlines} from './table-draw.ts';

import type {PuzzleState, PuzzleView, cutEdges} from '../../../shared/jigsaw.ts';

export interface Puzzle {
  id: string;
  title: string;
  seed: number;
  ready?: boolean;
  wall?: readonly number[];
}

export interface TableScreen {width: number; height: number}
export interface TablePicture extends TableScreen {src?: string}
export type PictureLoader = (url: string, how?: {fetchPriority?: string}) => Promise<TablePicture>;
export type Cut = ReturnType<typeof cutEdges>;
export type BoxState = 'finished' | 'started' | 'closed' | 'ahead';

export interface Revision {
  state: PuzzleState;
  view?: PuzzleView | null;
  done?: number | null;
}

export interface TableLight {
  tint: readonly number[];
  wash: number;
  desk: readonly number[];
}

export interface PieceMove {
  pivot: number[];
  dx: number;
  dy: number;
  angle: number;
}

export interface Glide {
  moves: Map<number, PieceMove>;
  landing: Set<number>;
  from: number;
  since: number;
  time: number;
  even?: boolean;
}

export interface TableDrawing {
  state: PuzzleState | null;
  view: PuzzleView;
  screen: TableScreen;
  held?: {index: number; lift: number} | null;
  chosen?: {index: number; hidden: boolean} | null;
  glide?: Pick<Glide, 'moves' | 'landing'> & {left: number; lift: number} | null;
  soft?: number;
}


export type PuzzleCue = 'tip' | 'join' | 'rest' | 'finish';
export interface TableOptions {
  root: TableRoot;
  memory: JigsawMemory;
  puzzles: readonly Puzzle[];
  loadImage?: PictureLoader;
  cue?(name: PuzzleCue): void;
  onLeave?(why?: Error): void;
  onHang?(id: string): void;
  reducedMotion?: boolean;
}
export interface OpenPuzzle extends Revision {
  puzzle: Puzzle;
  image: TablePicture;
  cut: PaintCut;
  shapes: ReturnType<typeof outlines>;
  rev?: number;
}
export type HeldPiece = {index: number; moved: boolean; since: number} & (
  {keys: true; pointer?: never} |
  {keys?: false; press: number[]; pointer: number[]; grab?: number[]}
);
