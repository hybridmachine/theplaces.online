// The board as it is played at: the hand, the panel, the marks and the camera, put together once for the ship and for the study page. Whoever
// owns the renderer says when to draw, and what `leave` means.
import type {PerspectiveCamera, WebGLRenderer} from 'three';
import {slotOf} from '../../../shared/lakeside-chess.ts';
import type {Eye} from './camera.ts';
import {ChessHand, type HandElement, type Playable} from './hand.ts';
import type {Placed} from './motion.ts';
import {chessPanel} from './panel.ts';
import type {createPieces} from './pieces.ts';
import type {ChessPlay} from './play.ts';
import type {createIsland, Marks} from './scene.ts';
import type {Swallow} from './swallow.ts';
import type {BoardView} from './view.ts';

type Three = typeof import('three');
export interface Room {left: number; top: number; right: number; bottom: number}
/**
 * A view on the way in or out. `framed` is how far the picture has settled into the room left beside what is written, and `risen` how far the
 * pieces have come up out of the velvet. Both are 1 while the game is played.
 */
export type Shot = Eye & {framed?: number; risen?: number};

/** Sets the camera so that `eye` sees its picture in the room, and the rest of the window sees what lies beyond it. */
export function lookThrough(camera: PerspectiveCamera, {position, target, fov, framed = 1}: Shot, room: Room, width: number, height: number) {
  const left = room.left * framed, top = room.top * framed, wide = Math.max(1, width + (room.right - width) * framed - left), high = Math.max(1, height + (room.bottom - height) * framed - top);
  camera.position.set(...position); camera.lookAt(...target); camera.fov = fov; camera.aspect = wide / high;
  camera.setViewOffset(wide, high, -left, -top, width, height);
}

const SPREAD = .55, ARC = .9, UNSEEN = .02;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t)), ease = (t: number) => t * t * (3 - 2 * t);
/** The same pieces on their way out of the velvet, from nothing at 0 to where they stand at 1. The nearest to the hinge set out first. */
export function rising(pieces: readonly Placed[], risen: number): readonly Placed[] {
  if (risen >= 1) return pieces;
  // Those that are lost lie in slots of their own already.
  const used = [0, 1].map(side => pieces.filter(piece => piece.side === side && piece.id >= 64).length);
  return pieces.flatMap(piece => {
    const lying = piece.id >= 64, slot = lying ? 0 : used[piece.side]++, k = ease(clamp01((risen - (lying ? 0 : (7 - (slot & 7)) / 7 * SPREAD)) / (1 - SPREAD)));
    if (k < UNSEEN) return [];
    if (lying) return [{...piece, size: k}];
    const from = slotOf(piece.side, slot & 15), at = piece.at.map((to, i) => from[i] + (to - from[i]) * k);
    return [{...piece, at: [at[0], at[1], at[2]], lift: piece.lift * k + ARC * Math.sin(Math.PI * k), size: k}];
  });
}

export interface TableOptions {
  play: ChessPlay; view: BoardView; surface: HandElement & {focus(options?: FocusOptions): void}; panel: Parameters<typeof chessPanel>[0];
  island: ReturnType<typeof createIsland>; pieces: ReturnType<typeof createPieces>;
  /** Without one, the swallow's words still work. */
  swallow?: Swallow | null;
  now(): number; say(text: string): void;
  /** The box is to be folded. */
  leave(): void;
  /** Stands in for the game, to look at a position. */
  shown?: Playable;
  marks?(own: Marks): Marks;
  room?(): Room | null;
  changed?(): void;
}

export function chessTable(THREE: Three, {play, view, surface, panel: root, island, pieces, swallow = null, now, say, leave, shown = play, marks = own => own, room = () => null, changed = () => {}}: TableOptions) {
  const camera = new THREE.PerspectiveCamera(42, 1, .05, 600), toBoard = () => surface.focus({preventScroll: true});
  let width = 1, height = 1, within: Room = {left: 0, top: 0, right: 1, bottom: 1};
  /** What the swallow speaks of. An empty square has a small mark, since a piece would hide it. */
  const spoken = (): Partial<Marks> => {
    const {saying, board} = play; if (!saying) return {};
    // In a look back, the marks of the last move are those of the move that was made from here.
    const {ring, squares, made} = saying; return {...made && {last: [made.from, made.to]}, told: [...ring === null ? [] : [ring], ...squares.filter(at => board.at(at))], reach: squares.filter(at => !board.at(at))};
  };
  const refresh = () => { island.mark(marks({...hand.marks(), ...spoken()})); panel.update(); changed(); };
  /** Whatever is open goes first, then a piece is let go of, and then a dive is over. False if there was nothing to step back from. */
  const back = () => panel.back() || hand.back();
  const hand: ChessHand = new ChessHand(surface, {play: shown, view, meets: pieces.meets, now, changed: refresh, speak: say, escape: () => { if (!back()) leave(); }});
  const panel = chessPanel(root, play, {
    leave, dive() { hand.dive(); toBoard(); }, rise() { hand.rise(); toBoard(); }, whole() { view.whole(now()); refresh(); }, board: toBoard,
    get dived() { return hand.dived; }, get changed() { return !view.diving && view.changed; }
  });
  return {
    hand, back, refresh, focus: toBoard,
    /** The game has changed. */
    follow() { hand.follow(); refresh(); },
    /** Fits the box beside or above what is written, so that nothing covers a square. */
    fit(wide: number, high: number) {
      width = wide; height = high; within = room() ?? panel.room();
      view.resize(width, height, now(), {left: within.left, top: within.top, right: width - within.right, bottom: height - within.bottom});
    },
    draw(renderer: Pick<WebGLRenderer, 'render'>, seconds: number, shot?: Shot) {
      const time = now(); play.frame(time); const eye = shot ?? view.eye(time);
      lookThrough(camera, eye, within, width, height);
      pieces.place(rising(hand.frame(time), shot?.risen ?? 1)); island.update(seconds);
      swallow?.frame(play.saying, {eye, now: time, seconds, reduced: view.reduced, risen: shot?.risen ?? 1, stands: at => play.board.at(at) !== null});
      renderer.render(island.scene, camera);
    },
    camera,
    dispose() { hand.dispose(); panel.dispose(); }
  };
}
