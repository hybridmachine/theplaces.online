import test from 'node:test';
import assert from 'node:assert/strict';
import type {Kept} from '../shared/chess/record.ts';
import {chessPanel} from '../public/space/chess/panel.ts';
import {required} from '../shared/guards.ts';
import {StubElement} from './jigsaw-page.ts';
import {browser, kept, table} from './chess-table.ts';

type Page = Omit<StubElement['ownerDocument'], 'createElement'> & {createElement(tag: string): PanelElement};
/** As in a browser, what is taken out of the page loses the focus, even to be put straight back, and so does what is disabled. What isn't in the page can't be scrolled. */
class PanelElement extends StubElement {
  declare ownerDocument: Page;
  #disabled = false; #scrolled = 0;
  #blur() { const {activeElement} = this.ownerDocument; if (activeElement && this.contains(activeElement)) this.ownerDocument.activeElement = null; }
  get disabled() { return this.#disabled; } set disabled(disabled: boolean) { this.#disabled = disabled; if (disabled) this.#blur(); }
  get #high() { const inPage = (node: StubElement): boolean => node.id === 'chess-panel' || !!node.parentNode && inPage(node.parentNode); return inPage(this) ? this.children.length * 27 : 0; }
  get scrollHeight() { return this.#high; } get scrollTop() { return this.#scrolled; } set scrollTop(top: number) { this.#scrolled = Math.max(0, Math.min(top, this.#high - 135)); }
  remove() { this.#blur(); this.#scrolled = 0; const from = this.parentNode?.children; from?.splice(from.indexOf(this), 1); Reflect.deleteProperty(this, 'parentNode'); }
  append(...nodes: StubElement[]) { for (const node of nodes) if (node instanceof PanelElement && node.parentNode) node.remove(); super.append(...nodes); }
  before(...nodes: StubElement[]) { for (const node of nodes) { if (node instanceof PanelElement && node.parentNode) node.remove(); const {children} = this.parentNode; node.parentNode = this.parentNode; children.splice(children.indexOf(this), 0, node); } }
  replaceChildren(...nodes: StubElement[]) { for (const child of [...this.children]) if (child instanceof PanelElement) child.remove(); super.replaceChildren(...nodes); }
}
/** Everything that is in the page, as text. */
const markup = (node: StubElement): string => [node.className ?? '', node.textContent ?? '', ...Object.values(node.attributes), ...node.children.map(markup)].join(' ');
function open(game?: Kept, replies = '') {
  const page: Page = Object.assign(new EventTarget(), {hidden: false, activeElement: null, createElement: (tag: string) => new PanelElement(tag, page), elementFromPoint: () => null, defaultView: Object.assign(new EventTarget(), {devicePixelRatio: 1})});
  const root = new PanelElement('section', page), surface = new PanelElement('div', page), acts: string[] = []; root.hidden = true; root.id = 'chess-panel';
  let dived: 'above' | 'choosing' | 'beside' = 'above', changed = false;
  const it = table({slow: true, replies, storage: browser(game), changed: () => panel.update()});
  const act = (name: string) => () => { acts.push(name); };
  const panel = chessPanel(root, it.play, {leave: act('leave'), dive: act('dive'), rise: act('rise'), whole: act('whole'), get changed() { return changed; }, board() { surface.focus(); acts.push('board'); }, get dived() { return dived; }});
  const walk = (node: StubElement): StubElement[] => [node, ...node.children.flatMap(walk)], all = (test: (node: StubElement) => boolean) => walk(root).filter(test);
  const buttons = () => all(node => node.tag === 'button').map(node => node.textContent).filter(name => name !== 'Moves so far');
  const find = (name: string) => required(all(node => node.tag === 'button' && node.textContent === name)[0], name);
  return {it, play: it.play, panel, root, page, surface, acts, all, buttons, find, press: (name: string, detail = 1) => find(name).click(detail), text: () => markup(root),
    title: () => all(node => node.tag === 'h2')[0]?.textContent, dive(to: typeof dived) { dived = to; panel.update(); }, turn(on: boolean) { changed = on; panel.update(); }};
}
const TIMED: Pick<Kept, 'minutes' | 'left'> = {minutes: 10, left: [600_000, 480_500]};
const PAWN = 'a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 g7g6', MATE = 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7';

test('each phase has its own buttons', async () => {
  const p = open(); assert.equal(p.root.hidden, false); assert.deepEqual(p.buttons(), ['Fold the box', 'Begin']);
  p.press('Begin'); assert.equal(p.play.phase, 'yours'); assert.deepEqual(p.buttons(), ['Dive', 'Fold the box', 'Take back', 'Lower your anchor', 'New game']); assert.equal(Reflect.get(p.find('Take back'), 'disabled'), true, 'there is nothing to take back yet');
  p.it.move('e2e4'); assert.equal(p.play.phase, 'thinking'); assert.deepEqual(p.buttons(), ['Dive', 'Fold the box', 'Take back', 'Lower your anchor', 'New game']); assert.equal(Reflect.get(p.find('Take back'), 'disabled'), false);
  p.dive('beside'); assert.deepEqual(p.buttons().slice(0, 2), ['Rise', 'Fold the box']); p.press('Rise'); p.dive('above'); p.press('Dive'); p.press('Fold the box'); assert.deepEqual(p.acts, ['rise', 'dive', 'leave']);

  const waiting = open(kept('e2e4 e7e5')); assert.deepEqual(waiting.buttons(), ['Fold the box', 'Carry on', 'New game']); waiting.press('Carry on'); assert.equal(waiting.play.phase, 'yours');
  const timed = open(kept('e2e4 e7e5', TIMED)); timed.press('Carry on'); assert.deepEqual(timed.buttons(), ['Dive', 'Fold the box', 'Lower your anchor', 'New game']);
  const pawn = open(kept(PAWN)); pawn.press('Carry on'); pawn.it.move('b7a8'); assert.deepEqual(pawn.buttons(), ['Fold the box', 'Queen', 'Rook', 'Bishop', 'Knight']); pawn.press('Knight'); assert.equal(pawn.play.told.at(-1)?.notation, 'bxa8=N');
  const over = open(kept(MATE)); assert.deepEqual(over.buttons(), ['Dive', 'Fold the box', 'Set up again', 'Take back']); over.press('Take back'); assert.equal(over.play.phase, 'yours');
  over.press('Lower your anchor'); over.press('Lower your anchor'); assert.deepEqual(over.buttons(), ['Dive', 'Fold the box', 'Set up again']); over.press('Set up again'); assert.deepEqual(over.buttons(), ['Dive', 'Fold the box', 'Begin', 'Not now']);
  for (const unbuilt of [/new to chess/, /Look back/, /swallow/, /warn/i, /score|rating|streak|wins?:/i]) assert.doesNotMatch(p.text() + over.text() + open().text(), unbuilt);
});

test('the whole board is offered only once the view has been changed', () => {
  const p = open(kept('e2e4 e7e5')); p.press('Carry on'); assert.deepEqual(p.buttons().slice(0, 2), ['Dive', 'Fold the box']); p.turn(true); assert.deepEqual(p.buttons().slice(0, 3), ['Dive', 'Whole board', 'Fold the box']);
  p.press('Whole board'); assert.deepEqual(p.acts, ['whole']); p.turn(false); assert.deepEqual(p.buttons().slice(0, 2), ['Dive', 'Fold the box']);
});

test('an untimed game never mentions time', async () => {
  const p = open(kept('e2e4 e7e5')), looks = [p.text()]; const look = () => looks.push(p.text());
  p.press('Carry on'); look(); p.press('Moves so far'); look(); p.it.move('d1h5'); look(); p.press('Lower your anchor'); look(); p.press('Play on'); p.press('New game'); look(); p.press('Keep it'); p.press('Lower your anchor'); p.press('Lower your anchor'); look();
  const pawn = open(kept(PAWN)); pawn.press('Carry on'); pawn.it.move('b7a8'); looks.push(pawn.text()); for (const look of looks) assert.doesNotMatch(look, /clock|\btime\b|\d:\d\d|minute/i);
  const t = open(kept('e2e4 e7e5', TIMED)); assert.doesNotMatch(t.text(), /\d:\d\d/, 'nor does a clock show before the game goes on'); t.press('Carry on'); assert.match(t.text(), /10:00/); assert.match(t.text(), /8:01/); await t.it.wait(2000); assert.match(t.text(), /9:58/);
});

test('a game is put away only when that is really meant', () => {
  const p = open(kept('e2e4 e7e5')); p.press('New game'); assert.equal(p.title(), 'Put this game away for good?'); assert.equal(p.page.activeElement, null);
  p.press('Keep it'); p.press('New game'); p.press('Put it away', 2); assert.equal(p.title(), 'Put this game away for good?', 'the second click of a double click'); p.press('Put it away'); assert.equal(p.title(), 'Set up a game'); assert.equal(p.play.moves.length, 2, 'and even now it is still there');
  p.press('Not now'); assert.equal(p.title(), 'Against the cook'); p.press('New game'); p.press('Put it away'); p.press('Begin'); assert.equal(p.play.moves.length, 0); assert.equal(p.play.phase, 'yours');
  p.press('New game'); assert.equal(p.title(), 'Set up a game', 'with no move made there is nothing to ask'); p.press('Not now'); assert.equal(p.title(), 'Your move');
  p.press('Lower your anchor'); assert.equal(p.title(), 'Lower your anchor?'); p.press('Play on'); assert.equal(p.play.phase, 'yours'); p.press('Lower your anchor'); p.press('Lower your anchor', 2); assert.equal(p.play.phase, 'yours'); p.press('Lower your anchor'); assert.equal(p.play.phase, 'over'); p.press('Set up again'); assert.equal(p.title(), 'Set up a game');
});

test('a double click presses one button, not the next one to stand there', () => {
  // Beside the board, Take back comes to where Queen was.
  const p = open(kept(PAWN)); p.press('Carry on'); p.it.move('b7a8'); p.press('Queen'); p.press('Take back', 2); assert.equal(p.play.told.at(-1)?.notation, 'bxa8=Q'); p.press('New game', 3); assert.equal(p.title(), 'The cook is thinking…');
  p.press('Take back'); assert.equal(p.play.phase, 'yours'); p.press('Take back', 2); assert.equal(p.play.moves.length, 6, 'though one button may be pressed quickly twice');
});

test('the last choices are offered again', () => {
  const p = open({...kept(MATE), opponent: 'captain'}); p.press('Set up again'); const chosen = () => p.all(node => Reflect.get(node, 'checked') === true).map(node => Reflect.get(node, 'value')); assert.deepEqual(chosen(), ['captain', '0']);
  const pick = (value: string) => { const input = required(p.all(node => Reflect.get(node, 'value') === value)[0], value); input.dispatchEvent(new Event('change')); }; pick('naturalist'); pick('30'); p.press('Begin'); assert.deepEqual(p.play.suggested, {opponent: 'naturalist', minutes: 30, warnings: false});
  assert.deepEqual(open().all(node => Reflect.get(node, 'checked') === true).map(node => Reflect.get(node, 'value')), ['boy', '0']);
});

test('back closes the topmost thing', () => {
  const p = open(kept('e2e4 e7e5')); assert.equal(p.panel.back(), false); p.press('Carry on'); assert.equal(p.panel.back(), false);
  p.press('Moves so far'); p.press('New game'); p.press('Put it away'); assert.equal(p.panel.back(), true); assert.equal(p.title(), 'Your move'); assert.match(p.text(), /chess-moves/); assert.equal(p.panel.back(), true); assert.doesNotMatch(p.text(), /chess-moves/); assert.equal(p.panel.back(), false);
  p.press('Lower your anchor'); assert.equal(p.panel.back(), true); assert.equal(p.play.phase, 'yours'); const pawn = open(kept(PAWN)); pawn.press('Carry on'); pawn.it.move('b7a8'); assert.equal(pawn.panel.back(), true); assert.equal(pawn.play.phase, 'yours'); assert.equal(pawn.panel.back(), false);
  assert.equal(open().panel.back(), false, 'with no game there is nothing behind the form');
});

test('a question is dropped once there is nothing left to ask', async () => {
  const p = open(kept('e2e4 e7e5', {minutes: 10, left: [1500, 600_000]})); p.press('Carry on'); p.press('Lower your anchor'); await p.it.wait(2000); assert.equal(p.title(), 'The game is over'); assert.match(p.text(), /Light ran out of time/);
});

test('the moves are told in words, with the notation beside them', async () => {
  const p = open(kept('e2e4 e7e5')); p.press('Carry on'); p.press('Moves so far'); const rows = () => p.all(node => node.tag === 'li').map(row => row.children.slice(2).map(({textContent}) => textContent)); assert.deepEqual(rows(), [['Pawn to e4', 'e4'], ['Pawn to e5', 'e5']]);
  const [first] = p.all(node => node.tag === 'li'); p.it.move('g1f3'); assert.deepEqual(rows()[2], ['Knight to f3', 'Nf3']); assert.equal(p.all(node => node.tag === 'li')[0], first); p.press('Take back'); assert.equal(rows().length, 2); p.press('Take back'); assert.equal(p.all(node => node.tag === 'li').length, 0);
});

test('what is going on is said', async () => {
  const p = open(kept('e2e4 e7e5'), 'd8h4'); p.press('Carry on'); assert.equal(p.title(), 'Your move'); assert.match(p.text(), /The cook: Pawn to e5/); p.it.tap('e4'); assert.match(p.text(), /That pawn can't move just now/); p.it.tap(null); p.dive('choosing'); assert.match(p.text(), /Tap a piece to dive/); p.dive('beside'); assert.match(p.text(), /Rise to play/); p.dive('above');
  p.it.move('f2f4'); assert.equal(p.title(), 'The cook is thinking…'); assert.match(p.text(), /You: Pawn to f4/); p.it.crew.answer(); await p.it.wait(4000); assert.equal(p.title(), 'Check'); assert.match(p.text(), /Your king is attacked/);
  p.it.play.resign(); assert.equal(p.title(), 'The game is over'); assert.match(p.text(), /Light resigned, so dark wins/);
});

test('the keyboard goes to a question and back to the board', () => {
  const p = open(kept(PAWN)); p.press('Carry on'); Object.assign(p.surface, {matches: () => true}); p.surface.focus(); p.it.move('b7a8'); assert.equal(p.page.activeElement, p.find('Queen'));
  // Enter is still down from choosing the square.
  const key = (repeat: boolean) => { const event = Object.assign(new Event('keydown', {cancelable: true}), {key: 'Enter', repeat}); p.find('Queen').dispatchEvent(event); return event.defaultPrevented; }; assert.equal(key(true), true); assert.equal(key(false), false);
  p.press('Rook', 0); assert.equal(p.page.activeElement, p.surface); assert.equal(p.play.told.at(-1)?.notation, 'bxa8=R');
  // A finger or a mouse isn't sent anywhere.
  const q = open(kept(PAWN)); q.press('Carry on'); Object.assign(q.surface, {matches: () => false}); q.surface.focus(); q.it.move('b7a8'); assert.equal(q.page.activeElement, q.surface);
  q.press('Queen'); q.find('Lower your anchor').focus(); q.press('Lower your anchor'); assert.equal(q.page.activeElement, q.find('Play on'), 'never on the button that can\'t be undone');
});

test('whoever uses the keys is never left nowhere', async () => {
  const at = (p: ReturnType<typeof open>) => p.page.activeElement === p.surface ? 'the board' : p.page.activeElement?.textContent, use = (p: ReturnType<typeof open>, name: string) => { p.find(name).focus(); p.press(name, 0); return at(p); };
  // What stays keeps the focus.
  const p = open(kept('e2e4 e7e5')); p.press('Carry on'); assert.equal(use(p, 'Moves so far'), 'Moves so far'); assert.equal(use(p, 'Moves so far'), 'Moves so far');
  const mated = open(kept(MATE)); assert.equal(use(mated, 'Take back'), 'Take back'); assert.equal(mated.play.phase, 'yours'); const folds = open(kept('e2e4 e7e5')); folds.press('Carry on'); folds.find('Fold the box').focus(); folds.play.leave(); assert.equal(folds.title(), 'Against the cook'); assert.equal(at(folds), 'Fold the box');
  const loses = open(kept('f2f3 e7e5'), 'd8h4'); loses.press('Carry on'); loses.it.move('g2g4'); loses.find('Take back').focus(); loses.it.crew.answer(); await loses.it.wait(4000); assert.equal(loses.play.phase, 'over'); assert.equal(at(loses), 'Take back');
  // What goes, or can't be pressed any more, gives it to the board, or to what comes next.
  assert.equal(use(p, 'Take back'), 'the board', 'no move is left'); assert.equal(Reflect.get(p.find('Moves so far'), 'disabled'), true);
  const list = open(kept('e2e4 e7e5')); list.press('Carry on'); list.press('Moves so far'); const [moves] = list.all(node => node.tag === 'ol'); moves.focus(); assert.equal(list.panel.back(), true); assert.equal(at(list), 'the board');
  const timed = open(kept('f2f3 e7e5', TIMED), 'd8h4'); timed.press('Carry on'); timed.it.move('g2g4'); timed.find('New game').focus(); timed.it.crew.answer(); await timed.it.wait(4000); assert.equal(timed.play.phase, 'over'); assert.equal(at(timed), 'Set up again');
  // Somebody at the board stays there.
  const q = open(kept('e2e4 e7e5')); q.press('Carry on'); q.surface.focus(); q.play.takeBack(); q.play.leave(); assert.equal(at(q), 'the board');
});

test('the list of moves opens at the latest', () => {
  const p = open(kept('e2e3 e7e5 d2d4 b8c6 d4e5 c6e5 f2f4 f8b4 c2c3 b4c3 b1c3 d7d6')); p.press('Carry on'); p.press('Moves so far'); const [list] = p.all(node => node.tag === 'ol'), foot = () => Reflect.get(list, 'scrollHeight') - 135;
  assert.ok(foot() > 0); assert.equal(Reflect.get(list, 'scrollTop'), foot()); p.it.move('f4e5'); assert.equal(Reflect.get(list, 'scrollTop'), foot(), 'and follows the game'); p.press('Moves so far'); p.press('Moves so far'); assert.equal(Reflect.get(list, 'scrollTop'), foot());
  Reflect.set(list, 'scrollTop', 0); p.panel.update(); assert.equal(Reflect.get(list, 'scrollTop'), 0, 'but stays where it has been put while nothing is played');
});

test('it leaves nothing behind', () => {
  const p = open(); p.panel.dispose(); assert.equal(p.root.hidden, true); assert.equal(p.root.children.length, 0);
});
