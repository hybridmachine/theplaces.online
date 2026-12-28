// The game in progress: whose turn it is, both clocks, the opponent's reply and what is kept. It knows nothing of the page or the scene.
// Whoever owns it calls `frame` every frame, which runs the clocks and plays the reply. So it needs no timer, and nothing moves unseen.
import {DARK, LIGHT, moveText, type Board, type Kind, type Move, type Side, type Square} from '../../../shared/chess/board.ts';
import {give, startClock, tick, type Clock} from '../../../shared/chess/clock.ts';
import {boardOf, canTakeBack, lost, newGame, play, resign, runOut, takeBack, taken, type Game} from '../../../shared/chess/game.ts';
import {describeEnding, inNotation, inWords} from '../../../shared/chess/notation.ts';
import {OPPONENTS, type OpponentId} from '../../../shared/chess/opponents.ts';
import type {Kept, Setup} from '../../../shared/chess/record.ts';
import {Cancelled, pauseFor, type Engine} from './engine.ts';
import type {ChessMemory} from './memory.ts';

/** 'checking', 'warned' and 'review' are for the swallow and the look back, which are still to come. */
export type Phase = 'setup' | 'yours' | 'checking' | 'warned' | 'promoting' | 'thinking' | 'over' | 'review';
export type ChessCue = 'move' | 'capture' | 'chirp' | 'bell' | 'sand' | 'open' | 'fold';
/** A move as it is read out and as it is written down. */
export interface Told {readonly words: string; readonly notation: string}
export interface PlayOptions {
  engine: Engine; memory: ChessMemory;
  /** Steadily rising, in ms. */
  now(): number;
  /** From 0 up to 1. */
  random(): number;
  /** Something that can be seen has changed. */
  changed(): void;
  /** To be read out, once each. */
  announce(text: string): void;
  cue(name: ChessCue): void;
  /** The opponent can't go on. The game is saved, and has been left. */
  failed(error: unknown): void;
}

// The most a reply costs the computer, in ms, so that nobody wins by having a slow phone.
const LONGEST = 4000, LAST_MINUTE = 60_000;
const FIRST: Setup = {opponent: 'boy', minutes: 0, warnings: false};
const ELSEWHERE = 'This game has gone on in another tab. Here is how it stands.', UNKEPT = 'This browser isn\'t keeping the game, so it lasts only for this visit.';
const UNDER_WAY: readonly Phase[] = ['yours', 'checking', 'warned', 'promoting', 'thinking'];

export const nameOfOpponent = (id: OpponentId) => OPPONENTS.find(one => one.id === id)?.name ?? '';
/** For the middle of a sentence. */
export const inPassing = (name: string) => name.slice(0, 1).toLowerCase() + name.slice(1);
const sameGame = (a: Kept, b: Kept) => a.opponent === b.opponent && a.minutes === b.minutes && a.seed === b.seed && a.game.moves.length === b.game.moves.length
  && a.game.moves.every((move, i) => moveText(move) === moveText(b.game.moves[i])) && a.game.ending?.kind === b.game.ending?.kind && a.game.ending?.winner === b.game.ending?.winner;

export class ChessPlay {
  readonly #options: PlayOptions;
  #phase: Phase = 'setup';
  #kept: Kept | null = null;
  // Worked out from the moves once, as they are made: replaying a long game is too slow to do every frame.
  #board: Board = boardOf(newGame()); #legal: readonly Move[] | null = null;
  #lost: [Kind[], Kind[]] = [[], []]; #told: Told[] = []; #stood: string[] = [];
  #clock: Clock = startClock(0, 0); #thought = 0; #had = 0;   // how much of LONGEST this reply has used, and what dark had before it
  readonly #holds = new Set<string>();
  #selected: Square | null = null; #wanted: Square | null = null; #promoting: {from: Square; to: Square} | null = null;
  #asked = 0; #reply: {move: Move; ready: number} | null = null;
  #notice: string | null = null; #unkept = false; #words: string[] = []; #stale = false; #closed = false;

  constructor(options: PlayOptions) {
    this.#options = options; const kept = options.memory.load();
    if (kept) { this.#take(kept); if (kept.game.ending) this.#phase = 'over'; }
  }

  get phase() { return this.#phase; }
  /** The game with both clocks as they are now. In 'setup' it is the one waiting to be carried on, or one that never began. */
  get kept(): Kept | null { return this.#kept && {...this.#kept, left: this.#left()}; }
  get selected() { return this.#selected; }
  /** What to offer for the next game: the last choices. */
  get suggested(): Setup { if (!this.#kept) return FIRST; const {opponent, minutes, warnings} = this.#kept; return {opponent, minutes, warnings}; }
  /** As it stands. A move puts another board in its place and leaves this one alone. */
  get board(): Board { return this.#board; }
  get moves(): readonly Move[] { return this.#kept?.game.moves ?? []; }
  get told(): readonly Told[] { return this.#told; }
  /** The pieces each side has had taken. */
  get lost(): readonly [Kind[], Kind[]] { return this.#lost; }
  /** The pawn that is waiting to become something. */
  get promoting() { return this.#promoting; }
  /** Begun and not over. */
  get unfinished() { return this.moves.length > 0 && !this.#kept?.game.ending; }
  get canTakeBack() { return !!this.#kept && !this.#kept.minutes && (this.#under || this.#phase === 'over') && canTakeBack(this.#kept.game); }
  /** One quiet line that isn't about the moves, until the next move. */
  get notice() { return this.#notice; }
  /** Where the piece on this square may go, while it is the player's move. */
  ways(from: Square | null): readonly Move[] {
    if (from === null || this.#phase !== 'yours') return [];
    return (this.#legal ??= this.#board.moves()).filter(move => move.from === from);
  }

  // ——— What the player does ———

  begin(setup: Setup, {gentle = false}: {gentle?: boolean} = {}) {
    if (this.#closed) return;
    this.#stop(); this.#notice = null;
    const each = setup.minutes * 60_000, next: Kept = {...setup, game: newGame(), left: each ? [each, each] : null, seed: Math.floor(this.#options.random() * 2 ** 32), intro: gentle};
    if (this.#keep(next)) { this.#take(next); this.#say(`You play light against ${inPassing(this.#rival)}. Your move.`); this.#goOn(); }
    this.#done();
  }
  /** Takes up the game that is waiting. */
  carryOn() {
    if (this.#closed || this.#phase !== 'setup' || !this.#kept) return;
    this.#charge(); const found = this.#options.memory.load();
    if (found) { if (!sameGame(found, this.#kept)) this.#tell(ELSEWHERE); this.#take(found); }
    const {ending} = this.#kept.game;
    this.#say(ending ? describeEnding(this.#kept.game) : this.#board.turn === DARK ? `${this.#rival} is thinking.` : this.#board.inCheck() ? 'Check. Your move.' : 'Your move.');
    this.#goOn(); this.#done();
  }
  /** Chooses a piece, or sends the chosen one there. One tapped while the computer thinks is chosen once it has moved. */
  tap(square: Square | null) {
    if (this.#late()) return;
    if (this.#phase === 'promoting') { this.#promoting = null; this.#to('yours'); this.#done(); return; }
    if (this.#phase === 'thinking') { this.#wanted = this.#mine(square) ? square : null; return; }
    if (this.#phase !== 'yours') return;
    const from = this.#selected;
    if (from !== null && square !== null && this.ways(from).some(({to}) => to === square)) { this.tryMove(from, square); return; }
    this.#selected = this.#mine(square) && square !== from ? square : null; this.#done();
  }
  /** Moves there if it is legal and nothing holds the clock, or there would be time to think for nothing. A pawn that has reached the far side asks what to become first. */
  tryMove(from: Square, to: Square) {
    if (this.#late() || this.#phase !== 'yours' || this.#holds.size) return;
    const [move, ...others] = this.ways(from).filter(way => way.to === to); if (!move) return;
    if (others.length) { this.#selected = null; this.#promoting = {from, to}; this.#to('promoting'); } else this.#make(move);
    this.#done();
  }
  promote(kind: Kind) {
    if (this.#late() || this.#phase !== 'promoting' || this.#holds.size) return;
    const pawn = this.#promoting, move = this.#board.moves().find(({from, to, promotion}) => from === pawn?.from && to === pawn.to && promotion === kind);
    if (move) { this.#make(move); this.#done(); }
  }
  /** Undoes the player's last move and any reply to it. */
  takeBack() {
    const kept = this.#kept; if (this.#closed || !kept || !this.canTakeBack) return;
    this.#stop(); this.#notice = this.#wanted = null; const game = takeBack(kept.game), {length} = game.moves;
    if (this.#keep({...kept, game})) {
      this.#board = boardOf(game); this.#legal = null; this.#lost = [lost(game, LIGHT), lost(game, DARK)]; this.#told.length = this.#stood.length = length;
      this.#say('Taken back. Your move.'); this.#goOn();
    }
    this.#done();
  }
  resign() {
    if (this.#late() || !this.#kept || !this.#under) return;
    this.#finish(resign(this.#kept.game, LIGHT)); this.#done();
  }

  // ——— What happens round it ———

  /** Stops the clocks and holds back every move, the reply too, until every reason has gone: 'hidden', 'page' or 'away'. */
  hold(reason: string, held: boolean) {
    if (this.#closed || held === this.#holds.has(reason)) return;
    this.#charge(); if (held) this.#holds.add(reason); else this.#holds.delete(reason);
    this.#to(this.#phase); if (held && this.#under && this.#kept) this.#keep({...this.#kept, left: this.#unspent()});
    this.#done();
  }
  frame(now: number) {
    if (this.#closed) return;
    this.#charge(now);
    const reply = this.#reply; if (reply && !this.#holds.size && now >= reply.ready) { this.#make(reply.move); this.#stale = true; }
    if (this.#stale) this.#done();
  }
  /** Another tab has written to the browser's storage. If it went further with the game, so does this one. */
  lookAgain() {
    if (this.#closed) return;
    const found = this.#options.memory.load(); if (!found || this.#kept && sameGame(found, this.#kept)) return;
    // Nothing is charged first. If that ended this tab's game, it would be saved over the one just read.
    this.#adopt(found); this.#done();
  }
  /** Saves the game and leaves it waiting. A finished one stays as it ended. */
  leave() {
    if (this.#closed) return;
    this.#charge(); this.#selected = this.#promoting = this.#wanted = null;
    if (this.#under && this.#kept) { const left = this.#unspent(); this.#stop(); this.#to('setup'); if (left) this.#clock = {...this.#clock, left}; this.#keep({...this.#kept, left}); }
    this.#done();
  }
  /** Saves the game and ends the engine with it. */
  dispose() {
    if (this.#closed) return;
    this.#charge(); if (this.#under && this.#kept) this.#options.memory.save({...this.#kept, left: this.#unspent()});
    this.#closed = true; this.#stop(); this.#options.engine.dispose();
  }

  // ——— Turns ———

  get #under() { return UNDER_WAY.includes(this.#phase); }
  get #rival() { return this.#kept ? nameOfOpponent(this.#kept.opponent) : ''; }
  #mine(square: Square | null) { return square !== null && this.#board.at(square)?.side === LIGHT; }
  /** Whether it is too late to do anything: the game is over, perhaps because the clock has just run out. */
  #late() {
    if (this.#closed) return true;
    const was = this.#kept; this.#charge(); if (this.#kept !== was) { this.#done(); return true; }
    return !!was?.game.ending;
  }

  /** Withdraws the question put to the opponent, and any answer. */
  #stop() { this.#asked++; this.#reply = null; this.#options.engine.cancel(); }
  #to(phase: Phase) { this.#phase = phase; this.#clock = {...this.#clock, side: this.#side()}; }
  /** On to whoever has the move. `last` is the move just made, if it took something. */
  #goOn(last: Move | null = null) {
    const wanted = this.#wanted; this.#selected = this.#promoting = this.#wanted = null;
    if (this.#kept?.game.ending) this.#to('over');
    else if (this.#board.turn === DARK) this.#think(last);
    else { this.#to('yours'); if (this.#mine(wanted)) this.#selected = wanted; }
  }
  #make(move: Move) {
    const kept = this.#kept, before = this.#board, prize = taken(before, move); if (!kept) return;
    const who = before.turn === DARK ? this.#rival : 'You', game = play(kept.game, move); this.#stop(); if (before.turn === LIGHT) this.#notice = null;
    if (!this.#keep({...kept, game, left: this.#left()})) return;
    this.#record(move); this.#options.cue(prize ? 'capture' : 'move');
    this.#say(`${who}: ${this.#told[this.#told.length - 1].words.replace(/, checkmate$/, '')}${game.ending ? '.' : ''}`);
    if (game.ending) this.#ended(game);
    this.#goOn(prize ? move : null);
  }
  /** Ends the game some other way than by a move. */
  #finish(game: Game) {
    this.#stop(); if (!this.#kept || !this.#keep({...this.#kept, game, left: this.#left()})) return;
    this.#ended(game); this.#goOn();
  }
  #ended(game: Game) { this.#options.cue('bell'); this.#say(describeEnding(game)); }
  #think(last: Move | null) {
    const kept = this.#kept, board = this.#board, since = this.#options.now(); if (!kept) return;
    this.#thought = 0; this.#had = this.#clock.left[DARK]; this.#to('thinking'); const asked = ++this.#asked;
    this.#options.engine.chooseMove(board.fen(), kept.opponent, kept.seed, [...this.#stood]).then(move => {
      if (asked !== this.#asked) return;
      const text = moveText(move); if (!board.moves().some(way => moveText(way) === text)) throw new RangeError(`the opponent can't play ${text}`);
      this.#reply = {move, ready: since + pauseFor(board, last, move, this.#options.random())};
    }).catch((error: unknown) => {
      if (asked !== this.#asked || error instanceof Cancelled) return;
      this.leave(); this.#options.failed(error);
    });
  }

  // ——— The clocks ———

  #left(): [number, number] | null { const [light, dark] = this.#clock.left; return this.#kept?.minutes ? [light, dark] : null; }
  /** What to keep of the clocks in the middle of a turn. A reply that is given up is begun again from the start, so it has cost nothing yet. */
  #unspent(): [number, number] | null { const left = this.#left(); return left && this.#phase === 'thinking' ? [left[LIGHT], this.#had] : left; }
  #side(): Side | null {
    if (!this.#kept?.minutes || this.#holds.size) return null;
    return this.#phase === 'thinking' ? DARK : this.#phase === 'yours' || this.#phase === 'promoting' || this.#phase === 'warned' ? LIGHT : null;
  }
  /** Charges whoever is to move, and ends the game if that was the last of their time. */
  #charge(now = this.#options.now()) {
    const was = this.#clock, {side} = was; let clock = tick(was, Math.max(now, was.at));
    if (side === DARK) {
      // Never more than LONGEST, even for a moment: a game saved just then would keep the overcharge.
      const thought = this.#thought + was.left[DARK] - clock.left[DARK]; if (thought > LONGEST) clock = give(clock, DARK, thought - LONGEST);
      this.#thought = Math.min(LONGEST, thought);
    }
    this.#clock = clock; if (side === null || !this.#kept) return;
    const before = was.left[side], left = clock.left[side];
    if (Math.ceil(before / 1000) !== Math.ceil(left / 1000)) this.#stale = true;
    if (left <= 0) this.#finish(runOut(this.#kept.game, side)); else if (before > LAST_MINUTE && left <= LAST_MINUTE) this.#options.cue('sand');
  }

  // ——— What is kept ———

  /** Saves `next` and goes on with it. False if another tab has gone further: its game is then taken up instead. */
  #keep(next: Kept): boolean {
    const {memory} = this.#options, saved = memory.save(next);
    if (saved === 'newer') { const found = memory.load(); if (found) { this.#adopt(found); return false; } }
    // One failed read isn't that: the next move may well be kept.
    if (saved === 'unavailable' && !this.#unkept && (!memory.available || memory.locked)) { this.#unkept = true; this.#tell(UNKEPT); }
    this.#kept = next; return true;
  }
  /** Another tab's game, in place of this one. It goes on by itself only where one was going on. */
  #adopt(found: Kept) {
    const under = this.#under, had = this.#kept; this.#stop(); this.#take(found);
    if (had) this.#tell(ELSEWHERE);
    if (under || found.game.ending) this.#goOn(); else this.#to('setup');
  }
  /** Sets out a game as it was kept. */
  #take(kept: Kept) {
    this.#kept = kept; this.#board = boardOf(newGame()); this.#legal = null; this.#lost = [[], []]; this.#told = []; this.#stood = [];
    this.#selected = this.#promoting = this.#wanted = null; this.#clock = {left: kept.left ?? [Infinity, Infinity], side: null, at: this.#options.now()};
    for (const move of kept.game.moves) this.#record(move);
  }
  #record(move: Move) {
    const before = this.#board, prize = taken(before, move); if (prize) this.#lost[before.turn ? LIGHT : DARK].push(prize);
    this.#told.push({words: inWords(before, move), notation: inNotation(before, move)}); this.#stood.push(before.placement());
    const board = before.clone(); board.make(move); this.#board = board; this.#legal = null;
  }

  // ——— Saying so ———

  #say(text: string) { this.#words.push(text); }
  #tell(notice: string) { if (this.#notice !== notice) this.#say(notice); this.#notice = notice; }
  /** What was said on the way is read out together, or each would cut the last one short. */
  #done() {
    const words = this.#words.join(' '); this.#words = []; this.#stale = false; if (this.#closed) return;
    if (words) this.#options.announce(words);
    this.#options.changed();
  }
}
