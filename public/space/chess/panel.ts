// What is written beside the board, and the buttons there. On the right of a wide window, at the foot of a narrow one, and never over a square:
// chess.css sets aside a room for the box, which `room` measures. What is said to a screen reader comes from `ChessPlay`, so nothing here is live
// but the swallow's words (swallow-panel.ts).
import {BISHOP, KNIGHT, LIGHT, QUEEN, ROOK, type Kind} from '../../../shared/chess/board.ts';
import {MINUTES, clockText} from '../../../shared/chess/clock.ts';
import {PIECE_NAMES, describeEnding} from '../../../shared/chess/notation.ts';
import {OPPONENTS} from '../../../shared/chess/opponents.ts';
import type {Setup} from '../../../shared/chess/record.ts';
import {bounds, type TableDocument, type TableElement} from '../jigsaw/dom.ts';
import {inPassing, nameOfOpponent, type ChessPlay} from './play.ts';
import {swallowPanel} from './swallow-panel.ts';

export interface PanelActions {
  leave(): void; dive(): void; rise(): void;
  /** Shows the whole board again, as at first. */
  whole(): void;
  /** Gives the keyboard back to the board. */
  board(): void;
  readonly dived: 'above' | 'choosing' | 'beside';
  /** Whether the view from above has been turned or brought closer. */
  readonly changed: boolean;
  /** Whether sandglasses stand by the box, which then takes a little more room. */
  readonly glasses?: boolean;
}
/** What can be put in beside another, and taken out alone. */
export interface Part extends TableElement {readonly disabled?: boolean; before(...nodes: (TableElement | Node | string)[]): void; remove(): void}
export type PanelRoot = Omit<TableElement, 'ownerDocument'> & {readonly ownerDocument: Omit<TableDocument, 'createElement'> & {createElement(tag: string): Part}};
type View = 'form' | 'waiting' | 'playing' | 'swallow' | 'promoting' | 'over' | 'putAway' | 'anchor';
/** What the panel has been asked for, over whatever the game is doing. */
type Asking = 'form' | 'putAway' | 'anchor' | null;

const write = (node: TableElement, text: string) => { if (node.textContent !== text) node.textContent = text; };
// The second tap of a double tap comes sooner than this, in ms.
const AGAIN = 350;
/** For somebody who has never played: the gentlest opponent, no hurry, and a word before a serious mistake. */
const NEWCOMER: Setup = {opponent: 'boy', minutes: 0, warnings: true};
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

export function chessPanel(root: PanelRoot, play: ChessPlay, actions: PanelActions) {
  const page = root.ownerDocument;
  const make = (tag: string, props: object = {}, attributes: Record<string, string> = {}) => {
    const node = Object.assign(page.createElement(tag), props); for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return node;
  };
  // The buttons change places as the game goes on, so the second click of a double click must not press whatever has come under it.
  let pressed: TableElement | null = null, since = -AGAIN, hasty = false;
  const button = (textContent: string, act: () => void, className = '', careful = false) => {
    const node = make('button', {type: 'button', textContent, className});
    node.addEventListener('click', event => {
      // Two quick taps of a finger are not always counted as one double tap. Where that would matter, the time between them is looked at as well:
      // for a careful button, and for whatever takes the place of one.
      if (pressed !== node && ('detail' in event && Number(event.detail) > 1 || (careful || hasty) && event.timeStamp - since < AGAIN)) return;
      pressed = node; since = event.timeStamp; hasty = careful; act();
    });
    // Enter held down on the board would otherwise press the button that has just taken the focus.
    node.addEventListener('keydown', event => { if ('repeat' in event && event.repeat && 'key' in event && (event.key === 'Enter' || event.key === ' ')) event.preventDefault(); });
    return node;
  };
  let asking: Asking = null, view: View | null = null, listing = false, warned = false, reviewed = false, choice: Setup = play.suggested;
  const ask = (next: Asking) => { asking = next; update(); };

  // ——— The parts ———

  const room = make('div', {className: 'chess-room'}, {'aria-hidden': 'true'});
  const yourTime = make('b'), theirTime = make('b'), yours = make('span'), theirs = make('span'), clocks = make('div', {className: 'chess-clocks'}, {role: 'group', 'aria-label': 'Clocks'});
  yours.append(make('span', {textContent: 'You '}), yourTime); theirs.append(make('span', {textContent: 'Dark '}), theirTime); clocks.append(yours, theirs);
  const dive = button('Dive', () => actions.dive()), rise = button('Rise', () => actions.rise()), whole = button('Whole board', () => actions.whole(), 'chess-whole'), fold = button('Fold the box', () => actions.leave()), pills = make('div', {className: 'chess-pills'});
  const eyebrow = make('p', {className: 'chess-eyebrow'}), title = make('h2', {id: 'chess-title'}), last = make('p'), hint = make('p', {className: 'chess-hint'}), notice = make('p', {className: 'chess-notice'});
  const said = make('div', {className: 'chess-said'}), buttons = make('div', {className: 'chess-buttons'}), card = make('div', {className: 'chess-card'}, {role: 'group', 'aria-labelledby': 'chess-title'});
  const list = make('ol', {className: 'chess-moves', tabIndex: 0}, {'aria-label': 'The moves so far'}), opener = button('Moves so far', () => { listing = !listing; update(); }, 'chess-opener');

  // The form. Radio buttons, so that the arrow keys and screen readers work as they do anywhere.
  type Radio = {input: TableElement & {checked?: boolean}; on(): boolean};
  const radios: Radio[] = [], volumes: Radio[] = [], tick = (inputs: readonly Radio[]) => { for (const {input, on} of inputs) input.checked = on(); };
  const group = <T extends string | number>(legend: string, name: string, options: readonly {value: T; text: string; small?: string}[], pick: (value: T) => void, on: (value: T) => boolean, into = radios) => {
    const set = make('fieldset', {className: `chess-${name}`}); set.append(make('legend', {textContent: legend}));
    for (const {value, text, small} of options) {
      const label = make('label'), words = make('span', {textContent: text}), input: TableElement & {checked?: boolean} = make('input', {type: 'radio', name: `chess-${name}`, value: String(value)});
      input.addEventListener('change', () => pick(value)); label.append(input, words); if (small) label.append(make('small', {textContent: small}));
      into.push({input, on: () => on(value)}); set.append(label);
    }
    return set;
  };
  // Asked in the form for the game to come, and beside the swallow's words for the one that is being played.
  const speakUp = (legend: string, name: string, pick: (on: boolean) => void, now: () => boolean, into = radios) =>
    group(legend, name, [{value: 'asked', text: 'Only when I ask'}, {value: 'warned', text: 'Also before a serious mistake'}], value => pick(value === 'warned'), value => now() === (value === 'warned'), into);
  const form = make('div', {className: 'chess-form'}), volume = make('div', {className: 'chess-form chess-volume'});
  volume.append(speakUp('How much should it speak up?', 'speak-now', on => play.setWarnings(on), () => !!play.kept?.warnings, volumes));
  form.append(
    group('Who will you play?', 'opponent', OPPONENTS.map(({id, name, label}) => ({value: id, text: name, small: label})), opponent => { choice = {...choice, opponent}; }, id => id === choice.opponent),
    group('How long does each side have?', 'minutes', MINUTES.map(minutes => ({value: minutes, text: minutes ? `${minutes} min` : 'No clock'})), minutes => { choice = {...choice, minutes}; }, minutes => minutes === choice.minutes),
    speakUp('How much should the swallow speak up?', 'speak', warnings => { choice = {...choice, warnings}; }, () => choice.warnings)
  );

  const begin = button('Begin', () => { asking = null; play.begin(choice); update(); }, 'main'), newcomer = button('I\'m new to chess', () => { asking = null; play.begin(NEWCOMER, {gentle: true}); update(); }), notNow = button('Not now', () => ask(null));
  const carryOn = button('Carry on', () => play.carryOn(), 'main'), fresh = button('New game', () => ask(play.unfinished ? 'putAway' : 'form')), again = button('Set up again', () => ask('form'), 'main');
  const takeBack = button('Take back', () => play.takeBack()), anchor = button('Lower your anchor', () => ask('anchor'));
  const keep = button('Keep it', () => ask(null), 'main'), putAway = button('Put it away', () => ask('form'));
  const playOn = button('Play on', () => ask(null), 'main'), lower = button('Lower your anchor', () => { asking = null; play.resign(); update(); });
  const kinds: readonly Kind[] = [QUEEN, ROOK, BISHOP, KNIGHT], become = kinds.map(kind => button(capital(PIECE_NAMES[kind]), () => play.promote(kind)));

  // ——— What is shown ———

  const shown = new Map<TableElement, readonly Part[]>();
  /**
   * Puts these in, and nothing else. What isn't shown isn't in the page at all. What stays is never touched, or a browser would take the focus
   * from it. Where two lists have them in another order, all are put in again but the one with the focus.
   */
  const fill = (node: TableElement, parts: (Part | false)[]) => {
    const next = parts.filter(part => part !== false), old = shown.get(node) ?? [], shared = old.filter(part => next.includes(part)), isInOrder = next.filter(part => shared.includes(part)).every((part, i) => part === shared[i]);
    const was = isInOrder ? shared : shared.filter(part => part.contains(page.activeElement)); shown.set(node, next);
    for (const part of old) if (!was.includes(part)) part.remove();
    let after: Part | null = null;
    for (const part of [...next].reverse()) { if (!was.includes(part)) { if (after) after.before(part); else node.append(part); } after = part; }
  };
  const current = (): View => {
    const {phase} = play, under = phase === 'yours' || phase === 'checking' || phase === 'thinking', {unfinished} = play;
    // It waits for an answer, so nothing else may stand in front of it.
    if (phase === 'warned' || phase === 'review') { asking = null; return 'swallow'; }
    if (phase === 'promoting' || asking === 'anchor' && !under || asking === 'putAway' && !unfinished) asking = null;
    if (asking) return asking;
    if (swallow.speaking && (under || phase === 'over')) return 'swallow';
    return phase === 'promoting' ? 'promoting' : phase === 'over' ? 'over' : phase !== 'setup' ? 'playing' : play.waiting ? 'waiting' : 'form';
  };
  const swallow = swallowPanel({play, actions, make, button, fill, changed: () => update()});
  const headings = (rival: string): Record<View, [eyebrow: string, title: string]> => {
    const against = `Against ${inPassing(rival)}`, check = play.board.inCheck();
    return {
      form: ['The captain\'s chess set', 'Set up a game'], waiting: ['Your game is waiting', against], promoting: [against, 'What will your pawn become?'], over: [against, 'The game is over'],
      playing: [against, play.phase === 'thinking' ? `${rival} is thinking…` : check ? 'Check' : 'Your move'], swallow: ['', ''], putAway: [against, 'Put this game away for good?'], anchor: [against, 'Lower your anchor?']
    };
  };
  const lines = (rival: string): [last: string, hint: string] => {
    const {kept, told, moves, selected, phase} = play, latest = told.at(-1), piece = selected === null ? null : play.board.at(selected);
    const lately = latest ? `${moves.length % 2 ? 'You' : rival}: ${latest.words}` : 'You play the light pieces. Tap one, or drag it.';
    if (view === 'form') return ['You play the light pieces, and move first.', ''];
    if (view === 'putAway') return ['A new game takes its place.', ''];
    if (view === 'anchor') return ['That gives up the game, and can\'t be taken back.', ''];
    if (view === 'promoting' || view === 'swallow') return ['', ''];
    if (view === 'over') return [kept?.game.ending ? describeEnding(kept.game) : '', actions.dived === 'choosing' ? DIVING : ''];
    return [lately, actions.dived === 'choosing' ? DIVING : phase === 'yours' && actions.dived === 'beside' ? 'Rise to play.'
      : phase === 'yours' && play.refused ? 'It can\'t go there.' : phase === 'yours' && play.board.inCheck() && !piece ? 'Your king is attacked.' : piece && !play.ways(selected).length ? `That ${PIECE_NAMES[piece.kind]} can't move just now.` : ''];
  };
  const rows: {row: TableElement; words: string}[] = [];
  /** True if there was anything new to tell. */
  const tellMoves = () => {
    const {told} = play; let same = 0; while (same < rows.length && same < told.length && rows[same].words === told[same].words) same++;
    if (same === rows.length && same === told.length) return false;
    rows.length = same;
    for (const [i, {words, notation}] of told.entries()) if (i >= same) {
      const row = make('li', {className: i % 2 ? 'dark' : 'light'}), who = make('span', {className: 'chess-who'}); who.append(make('span', {className: 'sr-only', textContent: i % 2 ? 'Dark: ' : 'You: '}));
      row.append(make('span', {className: 'chess-number', textContent: i % 2 ? '' : `${i / 2 + 1}.`}), who, make('span', {textContent: words}), make('span', {className: 'chess-notation', textContent: notation}));
      rows.push({row, words});
    }
    list.replaceChildren(...rows.map(({row}) => row)); return true;
  };

  function update() {
    const active = page.activeElement, inside = active !== null && root.contains(active), {kept, phase} = play, was = view; view = current();
    if (view === 'form' && was !== 'form') { choice = play.suggested; tick(radios); }
    tick(volumes);
    const rival = kept ? nameOfOpponent(kept.opponent) : '', [over, heading] = headings(rival)[view], [lately, tip] = lines(rival), {left = null} = kept ?? {}, playing = view === 'playing', ended = view === 'over';
    write(eyebrow, over); write(title, heading); write(last, lately); write(hint, tip); write(notice, play.notice ?? '');
    card.className = `chess-card ${view}${playing && phase === 'yours' && play.board.inCheck() ? ' check' : phase === 'warned' || phase === 'review' ? ` ${phase}` : view === 'swallow' && swallow.mayChange ? ' asking' : ''}`;
    if (left) { write(yourTime, clockText(left[LIGHT])); write(theirTime, clockText(left[1])); yours.className = phase === 'yours' || phase === 'promoting' || phase === 'warned' ? 'running' : ''; theirs.className = phase === 'thinking' ? 'running' : ''; }
    room.className = `chess-room${actions.glasses ? ' timed' : ''}`; const {dived} = actions, mayDive = dived !== 'beside' && phase !== 'setup' && phase !== 'promoting';
    dive.setAttribute('aria-pressed', String(dived === 'choosing'));
    const history = playing || ended, speaking = view === 'swallow', answers = swallow.update(speaking), listed = root.contains(list), news = history && listing && tellMoves();
    Object.assign(opener, {disabled: !play.told.length});
    opener.setAttribute('aria-expanded', String(listing));
    Object.assign(takeBack, {disabled: !play.canTakeBack});
    fill(pills, [left !== null && phase !== 'setup' && clocks, mayDive && dive, dived === 'beside' && rise, actions.changed && whole, fold]);
    fill(said, [eyebrow, title, last, !!tip && hint, play.notice !== null && notice]);
    fill(buttons, view === 'form' ? [begin, newcomer, (phase !== 'setup' || play.waiting) && notNow] : view === 'waiting' ? [carryOn, fresh] : view === 'putAway' ? [keep, putAway] : view === 'anchor' ? [playOn, lower]
      : view === 'promoting' ? become : speaking ? answers : ended ? [play.canLookBack && swallow.look, again, play.canTakeBack && takeBack, play.terms.length > 0 && swallow.ask]
      : [play.refused !== null && phase === 'yours' && swallow.why, swallow.ask, kept?.minutes === 0 && takeBack, anchor, fresh]);
    card.setAttribute('aria-labelledby', phase === 'warned' || phase === 'review' ? 'swallow-label' : speaking ? 'swallow-title' : 'chess-title');   // the focus goes in with the words, which are to be read once
    fill(card, [swallow.words, speaking && swallow.wrong, !speaking && said, view === 'form' && form, history && opener, history && listing && play.told.length > 0 && list, buttons, speaking && swallow.mayChange && volume]);
    // Whoever is using the keyboard is taken to the question, and afterwards back to the board. What they were on may have gone, or be of no use now.
    const asked = view === 'promoting' && was !== 'promoting' && active?.matches?.(':focus-visible'), warns = phase === 'warned', answered = warned && !warns, stopped = warns && !warned, wasBack = reviewed && phase === 'over'; warned = warns; reviewed = phase === 'review';
    if (asked || stopped || answered && view === 'playing' || inside && active && (!root.contains(active) || 'disabled' in active && active.disabled)) {
      if (view === 'playing') actions.board(); else (speaking ? swallow.first : wasBack ? swallow.look : view === 'form' ? radios.find(({on}) => on())?.input : shown.get(buttons)?.[0])?.focus({preventScroll: true});
    }
    // It can be scrolled only once it is in the page.
    if ((news || !listed) && root.contains(list) && 'scrollTop' in list && 'scrollHeight' in list) Object.assign(list, {scrollTop: list.scrollHeight});
  }

  root.replaceChildren(room, pills, card); root.hidden = false; update();
  return {
    update,
    /** Closes whatever is topmost here. False if nothing was open. */
    back(): boolean {
      if (play.phase === 'promoting') play.tap(null);
      else if (play.phase === 'checking' || play.phase === 'warned') play.answerWarning('back');
      else if (asking) ask(null);
      else if (swallow.back()) update();
      else if (listing && play.told.length && (view === 'playing' || view === 'over')) { listing = false; update(); }
      else return false;
      return true;
    },
    /** Where the box may be drawn, in CSS px of the page. */
    room: () => bounds(room),
    /** What of the picture is written over. Those that aren't in the page now have no size. */
    covers: () => [card, clocks, dive, rise, whole, fold].map(bounds),
    dispose() { root.replaceChildren(); root.hidden = true; }
  };
}
const DIVING = 'Tap a piece to dive down beside it.';
