// The game in progress: whose turn it is, both clocks, the opponent's reply and what is kept. It knows nothing of the page or the scene.
// Whoever owns it calls `frame` every frame, which runs the clocks and plays the reply. So it needs no timer, and nothing moves unseen.
import {DARK, LIGHT, moveText, type Board, type Kind, type Move, type Side, type Square} from '../../../shared/chess/board.ts';
import {give, startClock, tick, type Clock} from '../../../shared/chess/clock.ts';
import {boardOf, canTakeBack, lost, newGame, play, resign, runOut, takeBack, taken, type Game} from '../../../shared/chess/game.ts';
import {GENTLE_START, TERMS, explainPiece, explainRefusal, preyOf, termsIn, type Hint} from '../../../shared/chess/guide.ts';
import {canLookBack} from '../../../shared/chess/look-back.ts';
import {PIECE_NAMES, describeEnding, inNotation, inWords} from '../../../shared/chess/notation.ts';
import {OPPONENTS, type OpponentId} from '../../../shared/chess/opponents.ts';
import {NO_REASON} from '../../../shared/chess/reasons.ts';
import type {Kept, Setup} from '../../../shared/chess/record.ts';
import {WARN, type Warning} from '../../../shared/chess/warnings.ts';
import {Cancelled, pauseFor, type Engine} from './engine.ts';
import type {ChessMemory} from './memory.ts';
import {ChessReview, type Review} from './review.ts';
import {speech, type Saying} from './saying.ts';

/** In 'checking' a move has been chosen and is being looked over, and in 'warned' it waits for an answer. In 'review' a finished game is looked back at. */
export type Phase = 'setup' | 'yours' | 'checking' | 'warned' | 'promoting' | 'thinking' | 'over' | 'review';
/** Something that can be heard has happened. The last minute can be told from `kept` and `running`. */
export type ChessCue = 'move' | 'capture' | 'chirp' | 'bell';
/** A move as it is read out and as it is written down. */
export interface Told {readonly words: string; readonly notation: string}
export type Term = keyof typeof TERMS;
export type Question = 'hint' | 'threat' | {piece: Square} | {refused: readonly [Square, Square]} | {term: Term};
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
  /** The swallow couldn't answer, or look a move over, though nobody withdrew the question. The game goes on. */
  unanswered(error: unknown): void;
}

// The most a reply costs the computer, in ms, so that nobody wins by having a slow phone.
const LONGEST = 4000;
export const LAST_MINUTE = 60_000;
// How long whatever was read out last is given before the player hears that their last minute has begun, and how long that waits at most. In ms.
const READ = 3000, PATIENCE = 9000;
const FIRST: Setup = {opponent: 'boy', minutes: 0, warnings: false};
const ELSEWHERE = 'This game has gone on in another tab. Here is how it stands.', ANEW = 'A new game was begun in another tab. Here it is.', UNKEPT = 'This browser isn\'t keeping the game, so it lasts only for this visit.';
const AIMS = ['The aim', 'Who moves first', 'How to move', 'If you wonder'];
const UNCLEAR = {title: 'I can\'t tell', text: 'I can\'t see clearly just now. You can go on playing, or ask me again.'}, UNSEEN = 'I can\'t see clearly just now. The game is as you left it, and you can ask me again.';
const WORDS: Record<Term, string> = {check: 'Check', checkmate: 'Checkmate', stalemate: 'Stalemate', castling: 'Castling', 'en-passant': 'En passant', promotion: 'Promotion', pin: 'A pin'};
const UNDER_WAY: readonly Phase[] = ['yours', 'checking', 'warned', 'promoting', 'thinking'];

export const nameOfOpponent = (id: OpponentId) => OPPONENTS.find(one => one.id === id)?.name ?? '';
/** A move that is being looked over: how long it has waited, and what came of it, once something has. */
interface Trial {readonly move: Move; waited: number; found?: Warning | null}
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
  // When the player's last minute began, until that has been said, and when something was read out last.
  #minute: number | null = null; #read = -Infinity;
  #asked = 0; #reply: {move: Move; ready: number} | null = null;
  // The swallow: what it says, the steps still to come, and what it is thinking about. All of it goes when the board changes.
  #saying: Saying | null = null; #steps: readonly Saying[] = []; #wondering: 'hint' | 'threat' | null = null;
  #aside: {saying: Saying; steps: readonly Saying[]} | null = null;   // what it was in the middle of when asked why a move isn't allowed
  #refused: readonly [Square, Square] | null = null; #pointing = false; #terms: readonly Term[] | null = null;
  #trial: Trial | null = null; #warning: Warning | null = null;
  readonly #review: ChessReview;
  #notice: string | null = null; #unkept = false; #words: string[] = []; #stale = false; #closed = false;

  constructor(options: PlayOptions) {
    this.#options = options; const kept = options.memory.load();
    this.#review = new ChessReview({
      engine: options.engine, found: () => { options.cue('chirp'); this.#done(); },
      failed: error => { options.unanswered(error); this.#to('over'); this.#saying = speech(UNCLEAR.title, UNSEEN); this.#done(); }
    });
    if (kept) { this.#take(kept); if (kept.game.ending) this.#phase = 'over'; }
  }

  get phase() { return this.#phase; }
  /** The game with both clocks as they are now. In 'setup' it is the one waiting to be carried on, or one that never began. */
  get kept(): Kept | null { return this.#kept && {...this.#kept, left: this.#left()}; }
  /** Whose clock is running, or null if neither is. Once a reply has cost dark all it may, its clock stands still. */
  get running(): Side | null { const {side} = this.#clock; return side === DARK && this.#thought >= LONGEST ? null : side; }
  get selected() { return this.#selected; }
  /** What to offer for the next game: the last choices. */
  get suggested(): Setup { if (!this.#kept) return FIRST; const {opponent, minutes, warnings} = this.#kept; return {opponent, minutes, warnings}; }
  /** As it stands, or as it stood at the moment that is being looked back at, like all that is told of it here. A move puts another board in its place and leaves this one alone. */
  get board(): Board { return this.#review.stood?.board ?? this.#board; }
  get moves(): readonly Move[] { return this.#review.stood?.moves ?? this.#kept?.game.moves ?? []; }
  get told(): readonly Told[] { const {stood} = this.#review; return stood ? this.#told.slice(0, stood.moves.length) : this.#told; }
  /** The pieces each side has had taken. */
  get lost(): readonly [Kind[], Kind[]] { return this.#review.stood?.lost ?? this.#lost; }
  /** The pawn that is waiting to become something. */
  get promoting() { return this.#promoting; }
  /** Begun and not over. */
  get unfinished() { return this.moves.length > 0 && !this.#kept?.game.ending; }
  /** Kept, and can be carried on. That is so before the first move too, while there is still something to teach. */
  get waiting() { return this.#phase === 'setup' && (this.unfinished || !!this.#kept?.intro && !this.#kept.game.ending); }
  get canTakeBack() { return !!this.#kept && !this.#kept.minutes && (this.#under || this.#phase === 'over' || this.#phase === 'review') && canTakeBack(this.#kept.game); }
  /** Where a move comes from and goes to while it is being looked over. It hasn't been made yet. */
  get trying(): {readonly from: Square; readonly to: Square} | null { return this.#trial && {from: this.#trial.move.from, to: this.#trial.move.to}; }
  /** What the swallow has against the move just chosen, until that is answered. `saying` holds the same in words. */
  get warning() { return this.#warning; }
  /** One quiet line that isn't about the moves, until the next move. */
  get notice() { return this.#notice; }
  /** What the swallow says. It speaks only when it is asked, at the start of a gentle game, and before a serious mistake if that is wanted. */
  get saying(): Saying | null { return this.#review.saying ?? this.#saying; }
  /** How many more steps there are to what it is saying. */
  get unsaid() { return this.#steps.length; }
  /** Whether it is explaining a move that isn't allowed, and was in the middle of something else. */
  get interrupted() { return this.#aside !== null; }
  /** What it is thinking about. */
  get wondering() { return this.#wondering; }
  /** The last move tried, if it wasn't allowed, so that asking why can be offered. */
  get refused() { return this.#refused; }
  /** Whether the next piece tapped is the one to be asked about. */
  get pointing() { return this.#pointing; }
  /** The words that have come up in the game and can be explained, whatever is being looked back at. */
  get terms(): readonly Term[] { return this.#terms ??= termsIn(this.#board, this.#kept?.game.moves.at(-1) ?? null); }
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
    if (found) { if (!sameGame(found, this.#kept)) this.#tellOf(found, this.#kept); this.#take(found); }
    const {ending} = this.#kept.game;
    this.#say(ending ? describeEnding(this.#kept.game) : this.#board.turn === DARK ? `${this.#rival} is thinking.` : this.#board.inCheck() ? 'Check. Your move.' : 'Your move.');
    // Nobody knows whether it had been said that this minute had begun, if it only just had. To hear it twice is better than never.
    const left = this.#clock.left[LIGHT]; if (left <= LAST_MINUTE && left > LAST_MINUTE - PATIENCE) this.#minute = this.#options.now();
    this.#goOn(); this.#done();
  }
  /** Chooses a piece, or sends the chosen one there. One tapped while the computer thinks is chosen once it has moved. */
  tap(square: Square | null) {
    if (this.#late()) return;
    if (this.#phase === 'promoting') { this.#promoting = null; this.#to('yours'); this.#done(); return; }
    if (this.#phase === 'thinking' || this.#phase === 'checking') { this.#wanted = this.#mine(square) ? square : null; return; }
    if (this.#phase !== 'yours') return;
    if (this.#pointing) {
      if (square === null) { this.#pointing = false; this.#done(); } else if (this.#board.at(square)) void this.ask({piece: square});
      return;
    }
    const from = this.#selected; this.#refused = null; if (from !== null && square !== null && !this.#mine(square)) this.refuse(from, square);
    if (from !== null && square !== null && this.ways(from).some(({to}) => to === square)) { this.tryMove(from, square); return; }
    this.#selected = this.#mine(square) && square !== from ? square : null; this.#done();
  }
  /** Moves there if it is legal and nothing holds the clock, or there would be time to think for nothing. A pawn that has reached the far side asks what to become first. */
  tryMove(from: Square, to: Square) {
    if (this.#late() || this.#phase !== 'yours' || this.#holds.size) return;
    const [move, ...others] = this.ways(from).filter(way => way.to === to); if (!move) return;
    if (others.length) { this.#selected = null; this.#promoting = {from, to}; this.#to('promoting'); } else this.#send(move);
    this.#done();
  }
  promote(kind: Kind) {
    if (this.#late() || this.#phase !== 'promoting' || this.#holds.size) return;
    const pawn = this.#promoting, move = this.#board.moves().find(({from, to, promotion}) => from === pawn?.from && to === pawn.to && promotion === kind);
    if (move) { this.#send(move); this.#done(); }
  }
  /** Undoes the player's last move and any reply to it, or only the move that hasn't been made yet. */
  takeBack() {
    const kept = this.#kept; if (this.#closed || !kept || !this.canTakeBack) return;
    if (this.#withdraw()) return;
    this.#stop(); this.#notice = this.#wanted = null; const game = takeBack(kept.game), {length} = game.moves;
    if (this.#keep({...kept, game})) {
      this.#board = boardOf(game); this.#legal = this.#terms = null; this.#lost = [lost(game, LIGHT), lost(game, DARK)]; this.#told.length = this.#stood.length = length;
      this.#options.cue('move'); this.#say('Taken back. Your move.'); this.#goOn();
    }
    this.#done();
  }
  resign() {
    if (this.#late() || !this.#kept || !this.#under) return;
    this.#finish(resign(this.#kept.game, LIGHT)); this.#done();
  }

  // ——— Warnings ———

  /** Whether the swallow should speak up before a serious mistake. A warning that is already there still has to be answered. */
  setWarnings(on: boolean) {
    const kept = this.#kept; if (this.#closed || !kept || kept.warnings === on) return;
    this.#keep({...kept, warnings: on, left: this.#unspent()}); this.#done();
  }
  /** Takes the move back, which can also be done while it is still being looked over, or plays it all the same. */
  answerWarning(choice: 'back' | 'anyway') {
    if (this.#late()) return;
    if (choice === 'back') this.#withdraw();
    else { const move = this.#saying?.arrow; if (this.#phase === 'warned' && move && !this.#holds.size) { this.#make(move); this.#done(); } }
  }
  /** False if no move was waiting. */
  #withdraw(): boolean {
    if (this.#phase !== 'checking' && this.#phase !== 'warned') return false;
    this.#stop(); this.#wanted = null; this.#to('yours'); this.#say('Taken back. Your move.'); this.#done(); return true;
  }
  /** Makes the player's move, once it has been looked over if that is wanted. A move the swallow is showing needs no such look, nor does the only one, nor one that ends the game. */
  #send(move: Move) {
    const kept = this.#kept, shown = this.#saying?.arrow; if (!kept) return;
    if (!kept.warnings || shown && moveText(shown) === moveText(move) || this.#board.moves().length < 2 || play(kept.game, move).ending) { this.#make(move); return; }
    if (!this.#quieten()) return;
    const trial: Trial = {move, waited: 0}, asked = ++this.#asked; this.#trial = trial; this.#selected = this.#promoting = null; this.#to('checking');
    // The answer is only put down here, and one that comes too late with a trial nobody holds any more. `frame` acts on it, so that nothing happens while the game is held.
    this.#options.engine.warn(this.moves, move).then(found => { trial.found = found; }).catch((error: unknown) => {
      if (asked !== this.#asked || error instanceof Cancelled) return;
      this.#options.unanswered(error); trial.found = null;
    });
  }
  /** Goes on with the move that is being looked over, if there is an answer or it has waited long enough for one. */
  #settle() {
    const trial = this.#trial; if (!trial || this.#holds.size || trial.found === undefined && trial.waited < WARN.wait) return;
    const {move, found} = trial; if (!found) { this.#make(move); this.#stale = true; return; }
    const {title, text, at, squares, strikes} = found; this.#trial = this.#wanted = null; this.#warning = found; this.#to('warned');
    this.#saying = speech(title, text, {label: 'Watching over you', ring: at, squares: [...squares], at, arrow: move, attacks: strikes}); this.#options.cue('chirp'); this.#stale = true;
  }

  // ——— The swallow ———

  /** A hint or a threat has to be thought about, which can be done only while the opponent isn't thinking. The rest is answered at once. */
  async ask(what: Question) {
    if (this.#closed) return;
    this.#late(); const {engine, cue} = this.#options, isWord = typeof what === 'object' && 'term' in what;
    if (isWord ? !['yours', 'thinking', 'over'].includes(this.#phase) : this.#phase !== 'yours' || this.#holds.size > 0) return;
    if (typeof what === 'object' && 'refused' in what && this.#saying) {
      this.#aside ??= {saying: this.#saying, steps: this.#steps}; this.#steps = []; this.#refused = null; this.#saying = this.#explain(what); cue('chirp'); this.#done(); return;
    }
    if (what === this.#wondering || !this.#quieten()) return;
    if (typeof what === 'object') { this.#saying = this.#explain(what); cue('chirp'); this.#done(); return; }
    this.#wondering = what; const asked = ++this.#asked; this.#done();
    let steps: Saying[];
    try {
      if (what === 'hint') steps = this.#inSteps(await engine.hint(this.moves));
      else { const {text, squares: [ring = null, ...squares]} = await engine.threat(this.moves); steps = [speech('What dark is up to', text, {ring, squares, at: ring})]; }
    } catch (error) {
      if (asked === this.#asked && !(error instanceof Cancelled)) this.#options.unanswered(error);
      steps = [speech(UNCLEAR.title, UNCLEAR.text)];
    }
    if (asked !== this.#asked) return;
    this.#wondering = null; [this.#saying, ...this.#steps] = steps; cue('chirp'); this.#done();
  }
  /** On to the next step of a hint, or of the gentle start, which ends with its last. */
  nextStep() {
    if (this.#closed || !this.#saying) return;
    const [next, ...rest] = this.#steps;
    if (next) { this.#saying = next; this.#steps = rest; this.#done(); } else if (this.#saying.intro) this.hush();
  }
  /** Back to what it was saying before it was asked why a move isn't allowed. False if that wasn't so. */
  goBack(): boolean {
    const was = this.#aside; if (this.#closed || !was) return false;
    this.#aside = this.#refused = null; this.#saying = was.saying; this.#steps = was.steps; this.#done(); return true;
  }
  /** Plays the move that is drawn on the board. */
  playHint() {
    const move = this.#saying?.arrow; if (!move || this.#late() || this.#phase !== 'yours' || this.#holds.size) return;
    this.#send(move); this.#done();
  }
  /** Lets the next piece tapped, of either side, be the one asked about. */
  point() {
    if (this.#late() || this.#phase !== 'yours' || !this.#quieten()) return;
    this.#pointing = true; this.#selected = null; this.#done();
  }
  /** A move was tried that isn't allowed. Nothing is said about it unless somebody asks. */
  refuse(from: Square, to: Square) {
    if (this.#closed || this.#phase !== 'yours' || from === to || !this.#mine(from) || this.ways(from).some(way => way.to === to)) return;
    this.#refused = [from, to]; this.#done();
  }
  /** Ends whatever it is saying, thinking about or waiting to be shown. A warning has to be answered instead. */
  hush() { if (this.#phase === 'review') this.closeReview(); else if (!this.#closed && this.#phase !== 'checking' && this.#phase !== 'warned') { this.#quieten(); this.#done(); } }

  /** False if another tab turned out to have gone further, and its game is on the board now. */
  #quieten(): boolean {
    if (this.#wondering) { this.#asked++; this.#options.engine.cancel(); }
    this.#forget(); const kept = this.#kept; return !kept?.intro || this.#phase === 'setup' || this.#keep({...kept, intro: false, left: this.#left()});
  }
  #forget() { this.#trial = this.#warning = this.#saying = this.#aside = this.#wondering = this.#refused = null; this.#steps = []; this.#pointing = false; }
  #inSteps({nudge, look, move: {move, reason, caution, next, attacks}}: Hint): Saying[] {
    const text = moveText(move), piece = this.#board.at(move.from); if (!piece || !this.#board.moves().some(way => moveText(way) === text)) throw new RangeError(`light can't play ${text}`);
    return [
      speech('Something to look for', nudge, {step: 1, label: 'First, an idea'}),
      speech(`Your ${PIECE_NAMES[piece.kind]}`, look.text, {step: 2, label: 'Then, where to look', ring: move.from, squares: [...look.reach], at: move.from}),
      speech(`${inWords(this.#board, move).replace(/^Castles/, 'Castle')}.`, reason, {step: 3, label: 'Then the move, and why', ring: move.from, squares: [move.to], at: move.to, arrow: move, attacks, caution, next: reason === NO_REASON ? next : []})
    ];
  }
  #explain(what: Exclude<Question, string>): Saying {
    if ('term' in what) return speech(WORDS[what.term], TERMS[what.term]);
    if ('refused' in what) { const [from, to] = what.refused; return speech('Why it can\'t go there', explainRefusal(this.#board, from, to), {ring: from, squares: [to], at: from}); }
    const piece = this.#board.at(what.piece), title = piece ? `${piece.side === LIGHT ? 'Your' : 'Their'} ${PIECE_NAMES[piece.kind]}` : 'An empty square';
    return speech(title, explainPiece(this.#board, what.piece), {ring: what.piece, at: what.piece, squares: piece?.side === DARK ? preyOf(this.#board, what.piece) : this.ways(what.piece).map(({to}) => to)});
  }

  // ——— Looking back ———

  /** What is being looked back at, or null. */
  get review(): Review | null { return this.#review.state; }
  /** Whether the game has ended and there is enough of it to look back at. */
  get canLookBack() { return this.#phase === 'over' && !!this.#kept && canLookBack(this.#kept.game); }
  /** Looks the game over for the moves on which it turned, and shows the first. Resolves once there is something to show, or it was closed. */
  async lookBack() {
    const game = this.#kept?.game; if (this.#closed || !game || !this.canLookBack) return;
    this.#stop(); this.#to('review'); this.#review.hold(this.#holds.size > 0); const looking = this.#review.open(game); this.#done(); await looking;
  }
  reviewStep(by: 1 | -1) { if (this.#closed || this.#phase !== 'review') return; this.#review.step(by); this.#done(); }
  /** Back to the end of the game, whether or not it had found anything. */
  closeReview() { if (this.#closed || this.#phase !== 'review') return; this.#stop(); this.#to('over'); this.#done(); }

  // ——— What happens round it ———

  /** Stops the clocks and holds back every move, the reply too, until every reason has gone: 'hidden', 'page' or 'away'. */
  hold(reason: string, held: boolean) {
    if (this.#closed || held === this.#holds.has(reason)) return;
    this.#charge(); if (held) this.#holds.add(reason); else this.#holds.delete(reason);
    this.#review.hold(this.#holds.size > 0);
    // What the page says as a dialog closes is let finish too.
    if (!held && this.#minute !== null) this.#minute = this.#read = this.#options.now();
    this.#to(this.#phase); if (held && this.#under && this.#kept) this.#keep({...this.#kept, left: this.#unspent()});
    this.#done();
  }
  frame(now: number) {
    if (this.#closed) return;
    this.#charge(now); this.#settle();
    const reply = this.#reply; if (reply && !this.#holds.size && now >= reply.ready) { this.#make(reply.move); this.#stale = true; }
    if (this.#stale || this.#isDue(now)) this.#done(now);
  }
  /** Something else has been read out by the same voice, which is let finish. */
  spoken() { this.#read = this.#options.now(); }
  /** Another tab has written to the browser's storage. If it went further with the game, so does this one. */
  lookAgain() {
    if (this.#closed) return;
    const found = this.#options.memory.load(); if (!found) return;
    if (this.#kept && sameGame(found, this.#kept)) { if (this.#match(found, this.#kept)) this.#done(); return; }
    // Nothing is charged first. If that ended this tab's game, it would be saved over the one just read.
    this.#adopt(found); this.#done();
  }
  /** Saves the game and leaves it waiting. A finished one stays as it ended. */
  leave() {
    if (this.#closed) return;
    this.#charge(); this.#selected = this.#promoting = this.#wanted = null; if (this.#phase === 'review') this.closeReview(); if (!this.#under) this.#forget();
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

  /** Withdraws the question put to the opponent or to the swallow, any answer, and a move that hasn't been made yet. */
  #stop() { this.#asked++; this.#reply = null; this.#forget(); this.#review.close(); this.#options.engine.cancel(); }
  #to(phase: Phase) { this.#phase = phase; this.#clock = {...this.#clock, side: this.#side()}; }
  /** On to whoever has the move. `last` is the move just made, if it took something. */
  #goOn(last: Move | null = null) {
    const wanted = this.#wanted; this.#selected = this.#promoting = this.#wanted = null;
    if (this.#kept?.game.ending) this.#to('over');
    else if (this.#board.turn === DARK) { this.#think(last); this.#wanted = wanted; }   // tapped while the move was looked over
    else {
      this.#to('yours'); if (this.#mine(wanted)) this.#selected = wanted;
      if (this.#kept?.intro && !this.moves.length) [this.#saying, ...this.#steps] = GENTLE_START.map((text, i) => speech(AIMS[i], text, {intro: true, label: `New to chess, ${i + 1} of ${GENTLE_START.length}`}));
    }
  }
  #make(move: Move) {
    const kept = this.#kept, before = this.#board, prize = taken(before, move); if (!kept) return;
    const who = before.turn === DARK ? this.#rival : 'You', game = play(kept.game, move); this.#stop(); if (before.turn === LIGHT) this.#notice = null;
    if (!this.#keep({...kept, game, intro: false, left: this.#left()})) return;
    this.#record(move); this.#options.cue(prize ? 'capture' : 'move');
    this.#say(`${who}: ${this.#told[this.#told.length - 1].words.replace(/, checkmate$/, '')}${game.ending ? '.' : ''}`);
    if (game.ending) this.#ended(game);
    this.#goOn(prize ? move : null);
  }
  /** Ends the game some other way than by a move. */
  #finish(game: Game) {
    this.#stop(); if (!this.#kept || !this.#keep({...this.#kept, game, left: this.#left()})) return;
    this.#ended(game); this.#goOn(); this.#stale = true;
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
    const was = this.#clock, {side} = was; if (this.#trial && !this.#holds.size) this.#trial.waited += Math.max(0, now - was.at);
    let clock = tick(was, now);
    if (side === DARK) {
      // Never more than LONGEST, even for a moment: a game saved just then would keep the overcharge.
      const thought = this.#thought + was.left[DARK] - clock.left[DARK]; if (thought > LONGEST) clock = give(clock, DARK, thought - LONGEST);
      this.#thought = Math.min(LONGEST, thought);
    }
    this.#clock = clock; if (side === null || !this.#kept) return;
    const before = was.left[side], left = clock.left[side];
    if (Math.ceil(before / 1000) !== Math.ceil(left / 1000)) this.#stale = true;
    if (side === LIGHT && before > LAST_MINUTE && left <= LAST_MINUTE) this.#minute = this.#clock.at;
    if (left <= 0) this.#finish(runOut(this.#kept.game, side));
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
  /** The same game as another tab has left it: its settings, and the clocks of whichever has gone further. False if that changes nothing. */
  #match({warnings, intro, left}: Kept, kept: Kept): boolean {
    const {left: [light, dark]} = this.#clock, least: Clock['left'] = left ? [Math.min(light, left[0]), Math.min(dark, left[1])] : [light, dark];
    if (warnings === kept.warnings && intro === kept.intro && least[0] === light && least[1] === dark) return false;
    this.#kept = {...kept, warnings, intro}; this.#clock = {...this.#clock, left: least}; if (left) this.#had = Math.min(this.#had, left[1]);
    return true;
  }
  /** Another tab's game, in place of this one. It goes on by itself only where one was going on. */
  #adopt(found: Kept) {
    const under = this.#under, had = this.#kept; this.#stop(); this.#take(found);
    if (had) this.#tellOf(found, had);
    if (under || found.game.ending) this.#goOn(); else this.#to('setup');
  }
  /** Sets out a game as it was kept. */
  #take(kept: Kept) {
    this.#kept = kept; this.#board = boardOf(newGame()); this.#legal = this.#terms = null; this.#lost = [[], []]; this.#told = []; this.#stood = [];
    this.#selected = this.#promoting = this.#wanted = this.#minute = null; this.#clock = {left: kept.left ?? [Infinity, Infinity], side: null, at: this.#options.now()};
    for (const move of kept.game.moves) this.#record(move);
  }
  #record(move: Move) {
    const before = this.#board, prize = taken(before, move); if (prize) this.#lost[before.turn ? LIGHT : DARK].push(prize);
    this.#told.push({words: inWords(before, move), notation: inNotation(before, move)}); this.#stood.push(before.placement());
    const board = before.clone(); board.make(move); this.#board = board; this.#legal = this.#terms = null;
  }

  // ——— Saying so ———

  #say(text: string) { this.#words.push(text); }
  #tell(notice: string) { if (this.#notice !== notice) this.#say(notice); this.#notice = notice; }
  /** That another tab's game takes the place of this one. Each game has a seed of its own, drawn as it is begun. */
  #tellOf(found: Kept, had: Kept) { this.#tell(found.seed === had.seed ? ELSEWHERE : ANEW); }
  #isDue(now: number) { return this.#minute !== null && !this.#holds.size && (now >= this.#read + READ || now >= this.#minute + PATIENCE); }
  /** What was said on the way is read out together, or each would cut the last one short. */
  #done(frame: number | null = null) {
    // That the last minute has begun follows a move that is read out just now, and otherwise waits for a frame and for silence, and for any dialog to close.
    if (this.#minute !== null && !this.#under) this.#minute = null;
    if (this.#minute !== null && !this.#holds.size && (this.#words.length || frame !== null && this.#isDue(frame))) { this.#minute = null; const last = this.#words.pop(); this.#words.push(...last ? [/[.!?]$/.test(last) ? last : `${last}.`] : [], 'You have a minute left.'); }
    const words = this.#words.join(' '); this.#words = []; this.#stale = false; if (this.#closed) return;
    if (words) { this.spoken(); this.#options.announce(words); }
    this.#options.changed();
  }
}
