// What the swallow says, and what it can be asked, in the panel's own card. Its words are ordinary text in a region that a screen reader reads
// out by itself, so the focus never has to go to them. They take the place of what isn't needed while it speaks.
import {PIECE_NAMES} from '../../../shared/chess/notation.ts';
import type {TableElement} from '../jigsaw/dom.ts';
import type {PanelActions, Part} from './panel.ts';
import type {ChessPlay, Term} from './play.ts';
import type {Saying} from './saying.ts';

export interface SwallowTools {
  play: ChessPlay; actions: PanelActions;
  make(tag: string, props?: object, attributes?: Record<string, string>): Part;
  /** One that is `careful` takes no press that comes too soon after a press on another, nor does another too soon after one on it. */
  button(text: string, act: () => void, className?: string, careful?: boolean): Part;
  fill(node: TableElement, parts: (Part | false)[]): void;
  /** The list of questions has been opened or closed. */
  changed(): void;
}

// As many as there is room for on a phone beside the other questions.
const FEW_TERMS = 2;
const WHAT_IS: Record<Term, string> = {check: 'What is check?', checkmate: 'What is checkmate?', stalemate: 'What is stalemate?', castling: 'What is castling?', 'en-passant': 'What is en passant?', promotion: 'What is promotion?', pin: 'What is a pin?'};
const write = (node: TableElement, text: string) => { if (node.textContent !== text) node.textContent = text; };

export function swallowPanel({play, actions, make, button, fill, changed}: SwallowTools) {
  let listing = false, following: Saying | null = null;
  // The region is always in the page, or what is put in it might not be read out.
  const words = make('div', {className: 'chess-swallow'}, {role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true'});
  const label = make('p', {className: 'chess-eyebrow', id: 'swallow-label'}), title = make('h2', {id: 'swallow-title'}), text = make('p'), caution = make('p'), mind = make('span'), next = make('p'), then = make('span'), better = make('p'), instead = make('span');
  caution.append(make('b', {textContent: 'Keep in mind: '}), mind); next.append(make('b', {textContent: 'What might follow: '}), then); better.append(make('b', {textContent: 'I\'d have played: '}), instead);

  const pick = (act: () => void) => () => { listing = false; act(); };
  const ask = button('Ask the swallow', () => { play.hush(); listing = true; changed(); }, 'main'), why = button('Why can\'t it go there?', () => { listing = false; if (play.refused) void play.ask({refused: play.refused}); });
  // Which piece is named, as the words above it may be about another.
  const wrong = make('p', {className: 'chess-hint'});
  const hint = button('What should I play?', pick(() => void play.ask('hint'))), threat = button('What is dark up to?', pick(() => void play.ask('threat')));
  const piece = button('What does a piece do?', pick(() => { if (play.selected === null) play.point(); else void play.ask({piece: play.selected}); }));
  const terms = new Map<Term, Part>(), termsNow = () => play.terms.slice(0, FEW_TERMS).map(term => {
    const made = terms.get(term) ?? button(WHAT_IS[term], pick(() => void play.ask({term}))); terms.set(term, made); return made;
  });
  const onward = button('Show me where to look', () => play.nextStep(), 'main'), more = button('Ask something else', () => { play.hush(); listing = true; changed(); });
  const follow = button('Show the next few moves', () => { following = play.saying; changed(); });
  // The move is seen best from above, which is also where the next one is made.
  const playIt = button('Play it', () => { if (actions.dived === 'beside') actions.rise(); play.playHint(); }, 'main');
  const back = button('Take it back', () => play.answerWarning('back'), 'main', true), anyway = button('Play it anyway', () => { if (actions.dived === 'beside') actions.rise(); play.answerWarning('anyway'); }, '', true);
  // One button ends whatever this is, so that it keeps the focus while an answer comes.
  const done = button('Never mind', () => { listing = false; play.hush(); }), goBack = button('Go back', () => { play.goBack(); }, 'main');
  // The board is set out anew at each step, so whoever is down beside a piece is taken up first. Each is a button of its own: one that is
  // still held from the step before must not answer the next.
  const fromAbove = (act: () => void) => () => { if (actions.dived === 'beside') actions.rise(); act(); };
  const look = button('Look back', fromAbove(() => void play.lookBack()), 'main'), stop = button('Never mind', () => play.closeReview(), '', true), later = button('Next', fromAbove(() => play.reviewStep(1)), 'main', true), earlier = button('Previous', fromAbove(() => play.reviewStep(-1)), '', true), close = button('That\'s enough', fromAbove(() => play.closeReview()), '', true);
  const isLater = () => { const {review} = play; return !!review && review.at < review.points.length - 1; };

  const mayAsk = () => play.phase === 'yours' || play.phase === 'over' && play.terms.length > 0;
  /** The words, and the buttons under them. */
  const now = (): {say: Partial<Saying> & {title: string}; buttons: (Part | false)[]; enough: string} => {
    const {saying, review} = play;
    if (review?.looking) return {say: {title: 'Let me look…', text: 'I\'m going back over your game.'}, buttons: [stop], enough: ''};
    if (review && saying) { write(close, isLater() ? 'That\'s enough' : 'Thank you'); return {say: saying, buttons: [isLater() && later, review.at > 0 && earlier, close], enough: ''}; }
    if (play.wondering) return {say: {title: 'Let me look…', text: play.wondering === 'hint' ? 'I\'m looking for a move.' : 'I\'m looking at what dark could do.'}, buttons: [], enough: 'Never mind'};
    if (play.pointing) return {say: {title: 'Which piece?', text: 'Tap any piece, yours or theirs, and I\'ll tell you what it does.'}, buttons: [], enough: 'Never mind'};
    if (!saying) {
      const yours = play.phase === 'yours'; write(piece, play.selected === null ? 'What does a piece do?' : `What does this ${PIECE_NAMES[play.board.at(play.selected)?.kind ?? 1]} do?`);
      return {say: {title: 'What would you like to know?'}, buttons: [yours && hint, yours && threat, yours && piece, ...termsNow()], enough: 'Never mind'};
    }
    if (play.warning) return {say: saying, buttons: [back, anyway], enough: ''};
    if (saying.intro) { const last = !play.unsaid; write(onward, last ? 'Let\'s play' : 'Next'); return {say: saying, buttons: [onward], enough: last ? '' : 'Skip all this'}; }
    if (saying.step === 3) return {say: saying, buttons: [playIt, saying.next.length > 0 && following !== saying && follow], enough: 'I\'ll choose my own'};
    if (saying.step) { write(onward, saying.step === 1 ? 'Show me where to look' : 'Show me the move'); return {say: saying, buttons: [onward], enough: 'That\'s enough'}; }
    return play.interrupted ? {say: saying, buttons: [goBack], enough: ''} : {say: saying, buttons: [mayAsk() && more], enough: 'Thank you'};
  };

  // Offered beside whatever it is saying, but not while it thinks: the question it has in hand would be lost.
  const mayWonder = () => play.refused !== null && play.phase === 'yours' && !play.wondering;
  return {
    words, ask, why, look,
    /** That a move isn't allowed, to be written under its words. */
    get wrong(): Part | false {
      const piece = mayWonder() && play.refused ? play.board.at(play.refused[0]) : null; if (!piece) return false;
      write(wrong, `Your ${PIECE_NAMES[piece.kind]} can't go there.`); return wrong;
    },
    /** Where the focus goes when what had it is gone: never to the button that plays a move. */
    get first(): Part { return play.review?.looking ? stop : play.review ? isLater() ? later : close : play.warning ? back : play.interrupted ? goBack : play.saying?.intro ? onward : listing ? play.phase === 'yours' ? hint : termsNow()[0] ?? done : done; },
    /** Whether how much it speaks up may be changed here: beside a warning, and beside the list of questions. */
    get mayChange() { return play.phase === 'warned' || play.phase === 'yours' && listing && !play.saying && !play.wondering && !play.pointing; },
    /** Whether it has the card to itself. */
    get speaking() { if (!mayAsk()) listing = false; return listing || play.saying !== null || play.wondering !== null || play.pointing || play.review !== null; },
    /** Puts its words in, or takes them out. Returns the buttons to go with them. */
    update(speaking: boolean): (Part | false)[] {
      // At the end of a game it is what goes on from there that stands out.
      Object.assign(ask, {disabled: !mayAsk(), className: play.phase === 'over' ? '' : 'main'});
      if (!speaking) { fill(words, []); return []; }
      const {say, buttons, enough} = now(), told = following === play.saying && !!say.next?.length;
      write(label, say.label ?? 'The swallow'); write(title, say.title); write(text, say.text ?? ''); write(mind, say.caution ?? ''); write(instead, say.better ?? ''); write(then, say.next?.join(' ') ?? ''); if (enough) write(done, enough);
      fill(words, [label, title, !!say.text && text, !!say.better && better, !!say.caution && caution, told && next]);
      return [mayWonder() && why, ...buttons, !!enough && done];
    },
    /** Hushes it. False if there was nothing to hush. */
    back(): boolean {
      if (!this.speaking) return false;
      listing = false; if (!play.goBack()) play.hush(); return true;
    }
  };
}
