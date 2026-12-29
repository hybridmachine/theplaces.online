import test from 'node:test';
import assert from 'node:assert/strict';
import {moveText, nameOf, square, type Square} from '../shared/chess/board.ts';
import {GENTLE_START, TERMS, explainPiece, explainRefusal} from '../shared/chess/guide.ts';
import {NO_REASON} from '../shared/chess/reasons.ts';
import {required} from '../shared/guards.ts';
import {markup, open} from './chess-page.ts';
import {browser, kept, settled, stored, table} from './chess-table.ts';

type Table = ReturnType<typeof table>;
const setUp = (moves = '', over: Partial<Parameters<typeof table>[0]> & {minutes?: 0 | 10} = {}) => {
  const {minutes = 0, ...rest} = over, it = table({storage: browser(kept(moves, minutes ? {minutes, left: [600_000, 600_000]} : {})), slow: true, ...rest});
  it.play.carryOn(); it.said.length = 0; return it;
};
const spoken = ({play}: Table) => play.saying;
const saying = ({play}: Pick<Table, 'play'>) => required(play.saying, 'something said');
const hinted = async (it: Table) => { void it.play.ask('hint'); await it.crew.tell(); return saying(it); };
const names = (squares: readonly Square[]) => squares.map(nameOf).join(' ');

test('a hint comes in three steps', async () => {
  const it = setUp('e2e4 e7e5 g1f3 b8c6'), {play, crew} = it; assert.equal(play.saying, null);
  void play.ask('hint'); assert.equal(play.wondering, 'hint'); assert.equal(play.saying, null); assert.deepEqual(crew.wondered, [{what: 'hint', moves: 'e2e4 e7e5 g1f3 b8c6'}]);
  await crew.tell(); assert.equal(play.wondering, null); assert.deepEqual(it.cues.slice(-1), ['chirp']);
  const first = saying(it); assert.equal(first.step, 1); assert.equal(first.arrow, null); assert.deepEqual(first.squares, []); assert.equal(first.at, null); assert.equal(first.intro, false);
  play.nextStep(); const second = saying(it); assert.equal(second.step, 2); assert.equal(second.arrow, null); assert.ok(second.at !== null && play.board.at(second.at)?.side === 0); assert.ok(second.squares.length > 0);
  play.nextStep(); const third = saying(it), move = required(third.arrow, 'an arrow'); assert.equal(third.step, 3); assert.equal(move.from, second.at); assert.ok(second.squares.includes(move.to)); assert.equal(third.at, move.to); assert.ok(third.title.includes(nameOf(move.to)));
  // The first step gave away neither the move nor its square.
  assert.ok(![first.title, first.text].join().includes(nameOf(move.to))); assert.ok(!first.text.toLowerCase().includes(third.title.toLowerCase().replace(/\.$/, '')));
  play.nextStep(); assert.equal(saying(it).step, 3, 'and that is all'); assert.equal(play.moves.length, 4);
  play.playHint(); assert.equal(it.moves, `e2e4 e7e5 g1f3 b8c6 ${moveText(move)}`); assert.equal(play.saying, null); assert.equal(play.phase, 'thinking'); assert.equal(crew.asked.length, 1);
  play.playHint(); assert.equal(play.moves.length, 5);
});

test('nothing is played before the move is shown, nor on hold, nor a second time', async () => {
  const it = setUp('e2e4 e7e5'), {play} = it; play.playHint(); await hinted(it); play.playHint(); play.nextStep(); play.playHint(); assert.equal(play.moves.length, 2);
  play.nextStep(); play.hold('page', true); play.playHint(); assert.equal(play.moves.length, 2); assert.equal(saying(it).step, 3); play.hold('page', false); play.playHint(); assert.equal(play.moves.length, 3);
});

test('a hint that makes a pawn into something says what, and plays that', async () => {
  const moves = 'h2h4 g7g5 h4g5 h7h6 g5h6 a7a6 h6h7 a6a5'; const it = setUp(moves), {play, crew} = it, move = {from: square('h7'), to: square('g8'), promotion: 5 as const};
  void play.ask('hint'); await crew.tell({nudge: 'A pawn.', look: {square: move.from, reach: [move.to], text: 'Look.'}, move: {move, reason: 'It takes.', caution: null, next: [], attacks: []}});
  play.nextStep(); play.nextStep(); assert.match(saying(it).title, /becomes a queen/); play.playHint(); assert.equal(it.moves.split(' ').at(-1), 'h7g8q');
});

test('a late answer is dropped', async () => {
  const cases: Record<string, (it: Table) => void> = {
    'a move': it => it.move('g1f3'), 'taking back': it => it.play.takeBack(), 'leaving': it => it.play.leave(), 'giving up': it => it.play.resign(), 'a new game': it => it.play.begin({opponent: 'cook', minutes: 0, warnings: false}),
    'hushing it': it => it.play.hush(), 'the end of the visit': it => it.play.dispose(),
    'another tab': it => { required(it.storage, 'storage').setItem('a-view:chess:celestial', required(browser(kept('e2e4 e7e5 g1f3 b8c6'), 9).getItem('a-view:chess:celestial'), 'a record')); it.play.lookAgain(); }
  };
  for (const what of ['hint', 'threat'] as const) for (const [name, act] of Object.entries(cases)) {
    // An answer that comes in spite of having been withdrawn, as one already on its way would.
    let answer = (_: unknown) => {}; const it = setUp('e2e4 e7e5'); it.crew.engine[what] = () => new Promise<never>(resolve => { answer = found => { resolve(found as never); }; });
    void it.play.ask(what); await settled(); assert.equal(it.play.wondering, what); act(it); assert.equal(it.play.wondering, null, name);
    answer(what === 'hint' ? {nudge: 'Late.', look: {square: 12, reach: [], text: ''}, move: {move: {from: 12, to: 28, promotion: 0}, reason: '', caution: null, next: [], attacks: []}} : {text: 'Late.', squares: [1]});
    await settled(); assert.equal(it.play.saying, null, `${what}, then ${name}`); assert.equal(it.failures.length, 0);
  }
  const it = setUp('e2e4 e7e5'); await hinted(it); it.move('g1f3'); assert.equal(it.play.saying, null, 'and what was said goes with the board it was about');
});

test('the clock running out while it thinks ends the game and nothing else', async () => {
  const it = table({storage: browser(kept('e2e4 e7e5', {minutes: 10, left: [1500, 600_000]})), slow: true}); it.play.carryOn(); void it.play.ask('hint'); await it.wait(1000);
  assert.deepEqual(it.play.kept?.left, [500, 600_000], 'light pays for the time it takes to ask'); await it.wait(1000); assert.equal(it.play.phase, 'over'); assert.equal(it.play.wondering, null); await it.crew.tell(); assert.equal(it.play.saying, null);
  // And no more than anybody else for a move that is played for them.
  const other = setUp('e2e4 e7e5', {minutes: 10}); await hinted(other); other.play.nextStep(); other.play.nextStep(); await other.wait(2000); other.play.playHint(); assert.deepEqual(other.play.kept?.left, [598_000, 600_000]);
});

test('asked twice, it answers once, and the last question', async () => {
  const it = setUp('e2e4 e7e5'), {play, crew} = it; void play.ask('hint'); void play.ask('hint'); assert.equal(crew.wondered.length, 1); assert.equal(crew.cancelled, 0);
  void play.ask('threat'); await settled(); assert.equal(crew.cancelled, 1); assert.equal(play.wondering, 'threat'); assert.equal(play.saying, null); await crew.tell(); assert.match(saying(it).text, /threatening|could/); assert.equal(it.cues.filter(cue => cue === 'chirp').length, 1);
  await play.ask({piece: square('g1')}); assert.equal(saying(it).text, explainPiece(play.board, square('g1')));
});

test('the captain\'s move is never put off', async () => {
  const it = setUp('e2e4 e7e5', {replies: 'b8c6'}), {play, crew} = it; it.move('g1f3'); assert.equal(play.phase, 'thinking'); assert.ok(crew.waiting);
  for (const what of ['hint', 'threat', {piece: square('d1')}, {refused: [square('d1'), square('d5')]}] as const) void play.ask(what);
  await settled(); assert.equal(crew.wondered.length, 0); assert.equal(crew.cancelled, 0); assert.ok(crew.waiting); assert.equal(play.saying, null);
  play.hush(); assert.ok(crew.waiting, 'nor by hushing it'); crew.answer(); await it.wait(4000); assert.equal(it.moves, 'e2e4 e7e5 g1f3 b8c6');
});

test('it is silent until asked', async () => {
  const it = table({storage: browser(), replies: 'e7e5 b8c6 a7a6 d7d6 h7h6'}), {play} = it; let words = 0; play.begin({opponent: 'boy', minutes: 0, warnings: false});
  for (const move of ['e2e4', 'd1h5', 'f1c4', 'a2a3', 'b2b3', 'h5f7']) { it.move(move); await it.wait(4500, () => { if (play.saying || play.wondering) words++; }); }
  assert.equal(play.phase, 'over'); assert.equal(words, 0); assert.equal(it.crew.wondered.length, 0); assert.ok(!it.cues.includes('chirp'));
});

test('a failed search says so, and play goes on', async () => {
  for (const what of ['hint', 'threat'] as const) {
    const it = setUp('e2e4 e7e5'), {play, crew} = it, error = new Error('the engine stopped working'); void play.ask(what); crew.fail(error); await settled(); assert.deepEqual(it.lost, [error], 'it leaves a trace');
    assert.match(saying(it).text, /can't see clearly just now/); assert.equal(saying(it).step, null); assert.equal(play.wondering, null); assert.equal(it.failures.length, 0); assert.equal(play.phase, 'yours');
    it.move('g1f3'); assert.equal(play.saying, null); assert.equal(play.phase, 'thinking'); assert.ok(crew.waiting);
  }
  // A move that can't be made here is no better than no answer.
  const it = setUp('e2e4 e7e5'); void it.play.ask('hint'); await it.crew.tell({nudge: 'No.', look: {square: 12, reach: [], text: ''}, move: {move: {from: 12, to: 28, promotion: 0}, reason: '', caution: null, next: [], attacks: []}}); assert.match(saying(it).text, /can't see clearly/); assert.equal(it.lost.length, 1);
  // A question that was withdrawn is nobody's fault.
  for (const over of [(one: Table) => one.play.hush(), (one: Table) => one.move('g1f3'), (one: Table) => { void one.play.ask('threat'); }]) { const one = setUp('e2e4 e7e5'); void one.play.ask('hint'); over(one); await settled(); assert.equal(one.lost.length, 0); }
});

test('what a piece does, why not and what a word means are answered at once', async () => {
  const it = setUp('e2e4 d7d5 f1b5'); assert.equal(it.play.phase, 'thinking'); void it.play.ask({term: 'check'}); assert.equal(it.play.saying?.text, TERMS.check, 'a word means the same whoever is to move');
  const other = setUp('e2e4 d7d5'), {play} = other; void play.ask({piece: square('d5')}); assert.equal(saying(other).text, explainPiece(play.board, square('d5'))); assert.equal(saying(other).at, square('d5'));
  void play.ask({refused: [square('e4'), square('e6')]}); assert.equal(saying(other).text, explainRefusal(play.board, square('e4'), square('e6'))); assert.equal(other.crew.wondered.length, 0); assert.equal(other.crew.cancelled, 0);
  const over = setUp('f2f3 e7e5 g2g4 d8h4'); void over.play.ask({term: 'checkmate'}); assert.equal(over.play.saying?.text, TERMS.checkmate); over.play.hush(); assert.equal(over.play.saying, null); void over.play.ask('hint'); assert.equal(over.play.wondering, null);
  await settled();
});

test('the line of attack is drawn with the move, and not before', async () => {
  const it = setUp('e2e4 e7e5'), {play} = it, attacks = [{from: square('f3'), on: square('e5')}]; void play.ask('hint');
  await it.crew.tell({nudge: 'Look.', look: {square: square('g1'), reach: [square('f3')], text: 'Look.'}, move: {move: {from: square('g1'), to: square('f3'), promotion: 0}, reason: 'It attacks a pawn.', caution: null, next: [], attacks}});
  assert.deepEqual(saying(it).attacks, []); play.nextStep(); assert.deepEqual(saying(it).attacks, []); play.nextStep(); assert.deepEqual(saying(it).attacks, attacks); play.playHint(); assert.equal(play.saying, null);
});

test('a move that isn\'t allowed offers to be explained, and says nothing by itself', () => {
  const it = setUp('e2e4 e7e5'), {play} = it; it.tap('d1', 'd5'); assert.equal(play.saying, null); assert.deepEqual(play.refused, [square('d1'), square('d5')]); assert.equal(play.selected, null);
  it.tap('b1'); assert.equal(play.refused, null, 'until something else is chosen'); it.tap('g1'); assert.equal(play.refused, null, 'and changing one\'s mind is no such move'); it.tap('g1'); assert.equal(play.refused, null);
  play.refuse(square('a1'), square('a2')); assert.equal(play.refused && names(play.refused), 'a1 a2'); it.move('g1f3'); assert.equal(play.refused, null);
  play.refuse(square('a1'), square('a2')); assert.equal(play.refused, null, 'on somebody else\'s turn');
});

test('why not can be asked in the middle of a hint, and the step is still there afterwards', async () => {
  const it = setUp('e2e4 e7e5'), {play} = it; await hinted(it); play.nextStep(); const step = saying(it), left = play.unsaid;
  it.tap('d1', 'd5'); assert.equal(play.saying, step, 'nothing is said unasked'); assert.deepEqual(play.refused, [square('d1'), square('d5')]);
  void play.ask({refused: [square('d1'), square('d5')]}); assert.equal(saying(it).text, explainRefusal(play.board, square('d1'), square('d5'))); assert.equal(play.refused, null); assert.equal(play.interrupted, true);
  // Another one, while the first is being explained.
  it.tap('a1', 'a5'); void play.ask({refused: [square('a1'), square('a5')]}); assert.match(saying(it).text, /pawn on a2 is in the way/); assert.equal(play.goBack(), true); assert.equal(play.saying, step); assert.equal(play.unsaid, left); assert.equal(play.interrupted, false); assert.equal(play.goBack(), false);
  play.nextStep(); assert.equal(saying(it).step, 3); const {arrow} = saying(it); play.refuse(square('a1'), square('a5')); void play.ask({refused: [square('a1'), square('a5')]}); play.playHint(); assert.equal(play.moves.length, 2, 'no move is drawn now'); play.goBack(); assert.equal(saying(it).arrow, arrow); play.playHint(); assert.equal(play.moves.length, 3);
  for (const over of [(one: Table) => one.play.hush(), (one: Table) => one.move('g1f3'), (one: Table) => one.play.leave(), (one: Table) => one.play.takeBack(), (one: Table) => { void one.play.ask({term: 'check'}); }]) {
    const one = setUp('e2e4 e7e5'); await hinted(one); one.play.refuse(square('a1'), square('a5')); void one.play.ask({refused: [square('a1'), square('a5')]}); over(one); assert.equal(one.play.goBack(), false, 'a step never comes back to another board, or another question');
  }
});

test('the gentle start is still there after a move that isn\'t allowed', () => {
  const storage = browser(), it = table({storage, slow: true}), {play} = it; play.begin({opponent: 'boy', minutes: 0, warnings: true}, {gentle: true}); play.nextStep(); play.nextStep(); assert.equal(saying(it).text, GENTLE_START[2]);
  it.tap('e2', 'e5'); void play.ask({refused: [square('e2'), square('e5')]}); assert.match(saying(it).text, /isn't how it moves/); assert.equal(stored(storage).intro, true); play.goBack(); assert.equal(saying(it).text, GENTLE_START[2]); play.nextStep(); assert.equal(saying(it).text, GENTLE_START[3]);
});

test('what one of theirs attacks is marked as well as named', () => {
  const it = setUp('e2e4 d7d5 g1f3 d8d6 b1c3 d6b4'), {play} = it; void play.ask({piece: square('b4')}); assert.equal(names(saying(it).squares), 'c3 b2 e4'); assert.match(saying(it).text, /attacks your knight on c3, your pawn on b2 and your pawn on e4\.$/);
  void play.ask({piece: square('a8')}); assert.deepEqual(saying(it).squares, []); void play.ask({piece: square('f3')}); assert.equal(names(saying(it).squares).split(' ').length, 5, 'and where one\'s own can go');
});

test('the next piece tapped is the one asked about', () => {
  const it = setUp('e2e4 e7e5'), {play} = it; it.tap('d1'); play.point(); assert.equal(play.pointing, true); assert.equal(play.selected, null);
  it.tap('e4'); assert.equal(saying(it).text, explainPiece(play.board, square('e4'))); assert.equal(play.pointing, false); assert.equal(play.selected, null, 'and it isn\'t picked up');
  play.point(); assert.equal(play.saying, null); it.tap('e6'); assert.equal(play.pointing, true, 'nothing stands there'); it.tap('d8'); assert.equal(saying(it).at, square('d8'));
  play.point(); play.hush(); assert.equal(play.pointing, false); play.point(); it.tap(null); assert.equal(play.pointing, false); play.point(); it.move('g1f3'); assert.equal(play.pointing, false);
});

test('the gentle start teaches the aim', async () => {
  const NEW = {opponent: 'boy', minutes: 0, warnings: true} as const, storage = browser(), it = table({storage, slow: true}), {play} = it;
  play.begin(NEW, {gentle: true}); assert.equal(play.phase, 'yours'); const {opponent, minutes, warnings, intro} = stored(storage); assert.deepEqual({opponent, minutes, warnings, intro}, {...NEW, intro: true});
  const heard: string[] = []; while (play.saying?.intro) { heard.push(play.saying.text); play.nextStep(); assert.ok(heard.length < 9); } assert.deepEqual(heard, GENTLE_START); assert.equal(play.saying, null); assert.equal(stored(storage).intro, false); assert.equal(play.phase, 'yours');
  assert.deepEqual(play.suggested, NEW, 'and the same is suggested another time');
  // All of it can be skipped at once, or by simply playing.
  play.begin(NEW, {gentle: true}); play.nextStep(); play.hush(); assert.equal(play.saying, null); assert.equal(stored(storage).intro, false);
  play.begin(NEW, {gentle: true}); it.tap('e2'); assert.equal(spoken(it)?.intro, true, 'a piece can be looked at meanwhile'); it.tap('e4'); assert.equal(play.saying, null); await it.crew.tell(null); await it.wait(50); assert.equal(it.moves, 'e2e4'); assert.equal(stored(storage).intro, false);
  play.takeBack(); assert.equal(play.saying, null, 'once is enough');
  // Asking about anything is what the last of it invites.
  play.begin(NEW, {gentle: true}); void play.ask('hint'); assert.equal(stored(storage).intro, false); await it.crew.tell(); assert.equal(saying(it).step, 1);
  play.begin({...NEW, warnings: false}); assert.equal(play.saying, null, 'an ordinary beginning has none');
});

test('a reload in the middle of the gentle start takes it up again', () => {
  const storage = browser(), first = table({storage, slow: true}); first.play.begin({opponent: 'boy', minutes: 0, warnings: true}, {gentle: true}); first.play.nextStep(); first.play.dispose();
  const it = table({storage, slow: true}), {play} = it; assert.equal(play.phase, 'setup'); assert.equal(play.waiting, true); assert.equal(play.unfinished, false); assert.equal(play.saying, null);
  play.carryOn(); assert.equal(spoken(it)?.intro, true); assert.equal(spoken(it)?.text, GENTLE_START[0]); play.leave(); assert.equal(play.saying, null); play.carryOn(); play.hush(); play.leave(); assert.equal(play.waiting, false);
  const older = table({storage: browser(kept('e2e4 e7e5', {intro: true})), slow: true}); older.play.carryOn(); assert.equal(older.play.saying, null, 'a game that has got going needs none');
});

// ——— The panel ———

const talk = (p: ReturnType<typeof open>) => required(p.all(node => node.attributes.role === 'status')[0], 'a region for its words');
const PILLS = ['Dive', 'Fold the box'];

test('its words are ordinary text in a region that is read out, and the focus stays where it was', async () => {
  const p = open(kept('e2e4 e7e5')); p.press('Carry on'); const region = talk(p); assert.equal(region.children.length, 0, 'it is there before there is anything to say'); assert.equal(region.attributes['aria-live'], 'polite');
  p.surface.focus(); void p.play.ask('hint'); assert.equal(p.page.activeElement, p.surface); assert.match(markup(region), /Let me look/); await p.it.crew.tell(); assert.equal(p.page.activeElement, p.surface); assert.equal(talk(p), region);
  assert.ok(markup(region).includes(saying(p.it).text)); p.play.nextStep(); assert.match(markup(region), /Look at your/); p.play.nextStep(); assert.ok(markup(region).includes(saying(p.it).text)); assert.equal(p.page.activeElement, p.surface);
  p.play.hush(); assert.equal(region.children.length, 0); assert.equal(p.title(), 'Your move'); assert.equal(p.page.activeElement, p.surface);
});

test('all of it can be reached with the keys, which are never left nowhere', async () => {
  const p = open(kept('e2e4 e7e5')), at = () => p.page.activeElement === p.surface ? 'the board' : p.page.activeElement?.textContent, use = (name: string) => { p.find(name).focus(); p.press(name, 0); return at(); }; p.press('Carry on');
  assert.equal(use('Ask the swallow'), 'What should I play?'); assert.deepEqual(p.buttons(), [...PILLS, 'What should I play?', 'What is dark up to?', 'What does a piece do?', 'Never mind']);
  assert.equal(use('What should I play?'), 'Never mind'); await p.it.crew.tell(); assert.equal(at(), 'That\'s enough', 'the same button, whatever it is called now'); assert.deepEqual(p.buttons(), [...PILLS, 'Show me where to look', 'That\'s enough']);
  assert.equal(use('Show me where to look'), 'Show me the move'); assert.equal(use('Show me the move'), 'I\'ll choose my own', 'never the one that plays it'); assert.deepEqual(p.buttons().slice(2, 3), ['Play it']);
  assert.equal(use('I\'ll choose my own'), 'the board'); assert.equal(p.play.moves.length, 2);
  use('Ask the swallow'); use('What should I play?'); await p.it.crew.tell(); use('Show me where to look'); use('Show me the move'); assert.equal(use('Play it'), 'the board'); assert.equal(p.play.moves.length, 3);
  assert.equal(Reflect.get(p.find('Ask the swallow'), 'disabled'), true, 'not while dark is thinking');
});

test('a double click never plays the move', async () => {
  const p = open(kept('e2e4 e7e5')); p.press('Carry on'); p.press('Ask the swallow'); p.press('What should I play?'); await p.it.crew.tell(); p.press('Show me where to look'); p.press('Show me the move'); p.press('Play it', 2); assert.equal(p.play.moves.length, 2); p.press('Play it'); assert.equal(p.play.moves.length, 3);
});

test('back hushes it before anything else', async () => {
  const p = open(kept('e2e4 e7e5')); p.press('Carry on'); p.press('Moves so far'); p.press('Ask the swallow'); assert.equal(p.panel.back(), true); assert.equal(p.title(), 'Your move'); p.press('Ask the swallow'); p.press('What should I play?');
  assert.equal(p.panel.back(), true); assert.equal(p.play.wondering, null); assert.equal(p.it.crew.cancelled, 1); p.press('Ask the swallow'); p.press('What does a piece do?'); assert.equal(p.play.pointing, true); assert.equal(p.panel.back(), true); assert.equal(p.play.pointing, false);
  assert.match(p.text(), /chess-moves/); assert.equal(p.panel.back(), true); assert.equal(p.panel.back(), false);
  p.press('Ask the swallow'); p.it.move('g1f3'); assert.equal(p.title(), 'The cook is thinking…', 'and a move closes it');
});

test('what it can be asked is what there is to ask', async () => {
  const p = open(kept('e2e4 d7d5 f1b5 c7c6')); p.press('Carry on'); p.it.tap('b5'); p.press('Ask the swallow'); assert.deepEqual(p.buttons().slice(2), ['What should I play?', 'What is dark up to?', 'What does this bishop do?', 'What is a pin?', 'Never mind']);
  p.press('What does this bishop do?'); assert.match(p.text(), /A bishop goes any distance/); assert.deepEqual(p.buttons().slice(2), ['Ask something else', 'Thank you']); p.press('Ask something else'); p.press('What is a pin?'); assert.ok(p.text().includes(TERMS.pin)); p.press('Thank you'); assert.equal(p.title(), 'Your move');
  p.it.tap('b8'); assert.match(p.text(), /It can't go there/); p.press('Why can\'t it go there?'); assert.match(p.text(), /That isn't how it moves/);
  const over = open(kept('f2f3 e7e5 g2g4 d8h4')); over.press('Ask the swallow'); assert.deepEqual(over.buttons().slice(2), ['What is checkmate?', 'What is check?', 'Never mind']); over.press('What is checkmate?'); assert.ok(over.text().includes(TERMS.checkmate));
});

test('why not is one press away whatever the swallow is saying', async () => {
  const p = open(kept('e2e4 e7e5')); p.press('Carry on'); void p.play.ask('hint'); p.it.tap('d1', 'd5'); assert.ok(!p.buttons().includes('Why can\'t it go there?'), 'it has a question in hand'); await p.it.crew.tell();
  assert.deepEqual(p.buttons().slice(2), ['Why can\'t it go there?', 'Show me where to look', 'That\'s enough']); assert.match(p.text(), /Your queen can't go there\./); const {saying: step} = p.play;
  p.press('Why can\'t it go there?'); assert.match(p.text(), /pawn on d2 is in the way/); assert.deepEqual(p.buttons().slice(2), ['Go back']); assert.doesNotMatch(p.text(), /Your queen can't go there\./); p.press('Go back'); assert.equal(p.play.saying, step); assert.deepEqual(p.buttons().slice(2), ['Show me where to look', 'That\'s enough']);
  p.it.tap('d1', 'd5'); p.press('Why can\'t it go there?'); assert.equal(p.panel.back(), true); assert.equal(p.play.saying, step, 'Escape goes back one step too'); assert.equal(p.panel.back(), true); assert.equal(p.play.saying, null);
  // The gentle start tells them to begin tapping, in its third part.
  const other = open(); other.press('I\'m new to chess'); other.press('Next'); other.press('Next'); other.it.tap('e2', 'e5'); assert.deepEqual(other.buttons().slice(2), ['Why can\'t it go there?', 'Next', 'Skip all this']); other.find('Why can\'t it go there?').focus(); other.press('Why can\'t it go there?', 0); assert.equal(other.page.activeElement?.textContent, 'Go back'); other.press('Go back', 0); assert.ok(other.text().includes(GENTLE_START[2])); assert.equal(other.page.activeElement?.textContent, 'Next');
  // Among the questions, and beside another answer.
  p.press('Ask the swallow'); p.it.tap('a1', 'a5'); p.press('Why can\'t it go there?'); assert.match(p.text(), /pawn on a2 is in the way/); assert.deepEqual(p.buttons().slice(2), ['Ask something else', 'Thank you']);
});

test('a move it can\'t explain comes with what might follow', async () => {
  const p = open(kept('e2e4 e7e5')); p.press('Carry on'); void p.play.ask('hint');
  await p.it.crew.tell({nudge: 'I have no simple idea.', look: {square: square('a2'), reach: [square('a3')], text: 'Look.'}, move: {move: {from: square('a2'), to: square('a3'), promotion: 0}, reason: NO_REASON, caution: null, next: ['They move a pawn to a6.', 'You move a pawn to b3.'], attacks: []}});
  p.press('Show me where to look'); p.press('Show me the move'); assert.doesNotMatch(p.text(), /They move/); p.press('Show the next few moves'); assert.match(p.text(), /What might follow: .*They move a pawn to a6\. You move a pawn to b3\./); assert.deepEqual(p.buttons().slice(2), ['Play it', 'I\'ll choose my own']);
});

test('somebody new is shown round from the setup screen', () => {
  const p = open(); p.find('I\'m new to chess').focus(); p.press('I\'m new to chess', 0); assert.equal(p.page.activeElement?.textContent, 'Next'); assert.equal(p.play.kept?.opponent, 'boy'); assert.deepEqual(p.buttons().slice(2), ['Next', 'Skip all this']);
  for (let i = 0; i < 3; i++) { assert.ok(p.text().includes(GENTLE_START[i])); p.press('Next'); } assert.ok(p.text().includes(GENTLE_START[3])); assert.deepEqual(p.buttons().slice(2), ['Let\'s play']); p.press('Let\'s play'); assert.equal(p.title(), 'Your move');
  const other = open(); other.press('I\'m new to chess'); other.press('Skip all this'); assert.equal(other.title(), 'Your move');
  const back = open(kept('', {intro: true, opponent: 'boy', warnings: true})); assert.deepEqual(back.buttons(), ['Fold the box', 'Carry on', 'New game']); back.press('Carry on'); assert.ok(back.text().includes(GENTLE_START[0]));
  const plain = open(); plain.press('Begin'); assert.equal(plain.title(), 'Your move'); assert.equal(plain.play.saying, null);
});
