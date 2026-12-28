import {mock, test, type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {square, nameOf, type Square} from '../shared/chess/board.ts';
import {BoardInput, type Intentions, type Point} from '../public/space/chess/input.ts';
import {BoardKeys} from '../public/space/chess/keys.ts';

// Just enough of a page: an element in a document in a window. Events rise through all three until one is stopped.
class Page {
  readonly view = new EventTarget();
  readonly document = Object.assign(new EventTarget(), {hidden: false, defaultView: this.view});
  readonly element = Object.assign(new EventTarget(), {ownerDocument: this.document, style: {cursor: ''}, setPointerCapture() {}, released: [] as number[], releasePointerCapture(id: number) { this.released.push(id); }, getBoundingClientRect: () => ({left: 0, top: 0})});
  send(type: string, fields: object = {}, at?: number) {
    const event = Object.assign(new Event(type, {cancelable: true}), fields); let stopped = false;
    if (at !== undefined) Object.defineProperty(event, 'timeStamp', {value: at});
    event.stopPropagation = () => { stopped = true; };
    for (const target of [this.element, this.document, this.view]) { if (!stopped) target.dispatchEvent(event); }
    return event;
  }
}
// Squares are 40 px and a1 is at the lower left, as if seen from straight above. Light has its men at home, and only those can be lifted.
const pick = (x: number, y: number): Square | null => x < 0 || y < 0 || x >= 320 || y >= 320 ? null : Math.floor(x / 40) + 8 * (7 - Math.floor(y / 40));
const at = (name: string): [number, number] => { const s = square(name); return [(s & 7) * 40 + 20, (7 - (s >> 3)) * 40 + 20]; };

function hand(t: TestContext, type: 'mouse' | 'touch' = 'mouse', alone: (point: Point, square: Square | null) => boolean = () => false) {
  mock.timers.enable({apis: ['setTimeout']}); t.after(() => mock.timers.reset());
  const page = new Page(), calls: string[] = [], name = (s: Square | null) => s === null ? '-' : nameOf(s), turned = {x: 0, y: 0}, zooms: {factor: number; at: Point | null; from?: Point}[] = [];
  let now = 1000;
  const on: Intentions = {
    tap: s => calls.push(`tap ${name(s)}`), dive: s => calls.push(`dive ${name(s)}`), lift: s => { calls.push(`lift ${name(s)}`); return s < 16; },
    drag: () => { if (calls.at(-1) !== 'drag') calls.push('drag'); }, drop: s => calls.push(`drop ${name(s)}`), cancel: () => calls.push('cancel'),
    turn: (x, y) => { turned.x += x; turned.y += y; if (calls.at(-1) !== 'turn') calls.push('turn'); }, zoom: (factor, at, from) => { zooms.push({factor, at, from}); if (calls.at(-1) !== 'zoom') calls.push('zoom'); },
    cursor: s => calls.push(`cursor ${name(s)}`)
  };
  const input = new BoardInput(page.element, {pick, alone, on});
  const send = (event: string, [x, y]: readonly [number, number], pointerId = 1) => page.send(event, {pointerId, pointerType: type, clientX: x, clientY: y, button: event === 'pointermove' ? -1 : 0, buttons: event === 'pointerup' ? 0 : 1}, now);
  const wait = (ms: number) => { now += ms; mock.timers.tick(ms); };
  t.after(() => input.dispose());
  return {page, calls, turned, zooms, input, wait, send,
    down: (p: readonly [number, number], id?: number) => send('pointerdown', p, id), move: (p: readonly [number, number], id?: number) => send('pointermove', p, id), up: (p: readonly [number, number], id?: number) => send('pointerup', p, id),
    press(p: readonly [number, number], wobble = 0) { this.down(p); wait(30); if (wobble) this.move([p[0] + wobble, p[1]]); wait(30); this.up([p[0] + wobble, p[1]]); }
  };
}
const nudge = ([x, y]: readonly [number, number], dx: number, dy = 0): [number, number] => [x + dx, y + dy];

test('a tap selects and a second tap elsewhere moves', t => {
  const h = hand(t); h.press(at('e2')); h.wait(100); h.press(at('e4')); h.wait(2000); h.press([400, 20]);
  assert.deepEqual(h.calls, ['tap e2', 'tap e4', 'tap -']);
});

test('a drag drops on a square', t => {
  const h = hand(t); h.down(at('e2')); h.wait(40); h.move(nudge(at('e2'), 0, -5)); assert.deepEqual(h.calls, []);
  h.move(at('e3')); h.move(at('e4')); h.up(at('e4')); assert.deepEqual(h.calls, ['lift e2', 'drag', 'drop e4']);
});

test('dropping off the board or on an illegal square returns the piece', t => {
  // Which squares are legal is the game's to say. It is told where the piece was let go, and once.
  const h = hand(t); h.down(at('b1')); h.move(at('b4')); h.up([-30, 90]); h.down(at('b1')); h.move(at('b5')); h.up(at('b5')); h.wait(1000);
  assert.deepEqual(h.calls, ['lift b1', 'drag', 'drop -', 'lift b1', 'drag', 'drop b5']);
});

test('dragging anywhere else turns the view, smoothly and by as far as the hand goes', t => {
  const h = hand(t); h.down(at('e5')); for (let i = 1; i <= 50; i++) h.move(nudge(at('e5'), i * 2, i)); h.up(nudge(at('e5'), 100, 50));
  assert.deepEqual(h.calls, ['lift e5', 'turn']);
  // Less only what it took to tell a drag from a tap.
  assert.ok(h.turned.x > 90 && h.turned.x <= 100 && h.turned.y > 45 && h.turned.y <= 50, JSON.stringify(h.turned));
  h.calls.length = 0; h.down([-40, 20]); h.move([-80, 20]); h.up([-80, 20]); assert.deepEqual(h.calls, ['turn'], 'nor is anything lifted from beyond the board');
});

test('a finger may wander further than a mouse, and a long press is a drag', t => {
  const h = hand(t, 'touch'); h.press(at('e2'), 9); assert.deepEqual(h.calls, ['tap e2']); h.wait(1000);
  h.down(at('e2')); h.move(nudge(at('e2'), 11)); h.up(nudge(at('e2'), 11)); assert.deepEqual(h.calls.splice(0), ['tap e2', 'lift e2', 'drag', 'drop e2']); h.wait(1000);
  // Held still, it comes up under the finger without being moved.
  h.down(at('d2')); h.wait(349); assert.deepEqual(h.calls, []); h.wait(2); assert.deepEqual(h.calls, ['lift d2', 'drag']); h.up(at('d2')); assert.deepEqual(h.calls, ['lift d2', 'drag', 'drop d2']);
});

test('a wobbling double tap only dives', t => {
  for (const type of ['mouse', 'touch'] as const) for (const wobble of [4, -4]) {
    const h = hand(t, type); h.press(at('e2'), wobble); h.wait(120); h.press(nudge(at('e2'), 0, wobble), wobble); h.wait(1000);
    assert.deepEqual(h.calls, ['tap e2', 'dive e2']); mock.timers.reset();
  }
  // The second press lands just over the edge of the next square. It is the same double tap, not a move there.
  const h = hand(t), edge: [number, number] = [at('e2')[0], 242]; assert.equal(pick(...edge), square('e2'));
  h.press(edge); h.wait(100); h.press(nudge(edge, 0, -4)); assert.deepEqual(h.calls, ['tap e2', 'dive e2']);
  h.wait(100); h.press(edge); assert.deepEqual(h.calls, ['tap e2', 'dive e2', 'tap e2'], 'a third press begins again');
  h.wait(400); h.press(edge); assert.deepEqual(h.calls.slice(3), ['tap e2'], 'two slow ones are two taps');
});

test('a press that means something by itself is a tap, however soon', t => {
  // Whether it does is for the game to say, and it is asked only about a press that would otherwise be the second of two.
  const asked: string[] = [], edge: [number, number] = [at('e2')[0], 242], h = hand(t, 'touch', (_point, square) => { asked.push(square === null ? '-' : nameOf(square)); return square === 20; });
  h.press(edge); h.wait(100); h.press(nudge(edge, 0, -4)); assert.deepEqual(h.calls, ['tap e2', 'tap e3']); assert.deepEqual(asked, ['e3']);
  h.wait(1000); h.press(edge); h.wait(100); h.press(edge); assert.deepEqual(h.calls.slice(2), ['tap e2', 'dive e2']); h.wait(1000); h.press(at('a4')); assert.deepEqual(asked, ['e3', 'e2']);
});

test('a second finger pinches', t => {
  const h = hand(t, 'touch'); h.down(at('e2')); h.move(at('e3')); h.down(at('h3'), 2);
  assert.deepEqual(h.calls, ['lift e2', 'drag', 'cancel'], 'putting down whatever was held');
  h.move(nudge(at('h3'), 60), 2); assert.deepEqual(h.calls.splice(0), ['lift e2', 'drag', 'cancel', 'zoom']);
  const [{factor, at: to, from}] = h.zooms; assert.ok(Math.abs(factor - 1.5) < 1e-9); assert.deepEqual([from, to], [{x: 240, y: 220}, {x: 270, y: 220}]);
  // Two fingers going the same way slide the view and leave its size alone.
  h.zooms.length = 0; h.move(nudge(at('e3'), 0, 30)); h.move(nudge(at('h3'), 60, 30), 2);
  assert.ok(Math.abs(h.zooms.reduce((all, z) => all * z.factor, 1) - 1) < 1e-9); assert.deepEqual(h.zooms.at(-1)?.at, {x: 270, y: 250});
  // Lifting one leaves the other idle until both have gone, so the end of a pinch neither taps nor swings the view.
  h.calls.length = 0; h.up(nudge(at('h3'), 60, 30), 2); h.move(at('a5')); h.up(at('a5')); assert.deepEqual(h.calls, []);
  h.wait(1000); h.press(at('e2')); assert.deepEqual(h.calls, ['tap e2']);
});

test('a pinch that begins with two still fingers taps nothing', t => {
  const h = hand(t, 'touch'); h.down(at('e2')); h.down(at('g2'), 2); h.wait(500); h.up(at('g2'), 2); h.up(at('e2')); assert.deepEqual(h.calls, []);
});

test('an interruption puts the piece back', t => {
  const ways: Record<string, (h: ReturnType<typeof hand>) => void> = {
    pointercancel: h => h.send('pointercancel', at('e4')), lostpointercapture: h => h.page.send('lostpointercapture', {pointerId: 1, clientX: 0, clientY: 0, buttons: 0}),
    blur: h => h.page.view.dispatchEvent(new Event('blur')), resize: h => h.page.view.dispatchEvent(new Event('resize')),
    hiding: h => { h.page.document.hidden = true; h.page.document.dispatchEvent(new Event('visibilitychange')); }, asked: h => h.input.cancel()
  };
  for (const [name, interrupt] of Object.entries(ways)) {
    const h = hand(t, 'touch'); h.down(at('e2')); h.move(at('e4')); interrupt(h); interrupt(h); h.move(at('e5')); h.up(at('e5')); h.wait(1000);
    assert.deepEqual(h.calls, ['lift e2', 'drag', 'cancel'], name);
    h.press(at('d2')); assert.deepEqual(h.calls.slice(3), ['tap d2'], `${name}, and then it plays on`); mock.timers.reset();
  }
  // A press that has lifted nothing has nothing to put back, and doesn't turn into a tap later.
  const h = hand(t); h.down(at('e2')); h.page.view.dispatchEvent(new Event('blur')); h.wait(1000); h.up(at('e2')); assert.deepEqual(h.calls, []);
});

test('a mouse button let go outside the window lets go of the piece', t => {
  const h = hand(t); h.down(at('e2')); h.move(at('e3')); h.page.send('pointermove', {pointerId: 1, pointerType: 'mouse', clientX: 180, clientY: 180, button: -1, buttons: 0});
  assert.deepEqual(h.calls, ['lift e2', 'drag', 'cancel']);
});

test('the wheel zooms where the pointer is', t => {
  const h = hand(t), event = h.page.send('wheel', {deltaY: -100, deltaMode: 0, clientX: 70, clientY: 90});
  assert.ok(event.defaultPrevented); assert.ok(h.zooms[0].factor > 1.05); assert.deepEqual(h.zooms[0].at, {x: 70, y: 90});
  h.page.send('wheel', {deltaY: 100, deltaMode: 0, clientX: 70, clientY: 90}); assert.ok(Math.abs(h.zooms[0].factor * h.zooms[1].factor - 1) < 1e-9);
});

test('nothing is heard once the hand has left', t => {
  const h = hand(t); h.down(at('e2')); h.move(at('e4')); h.input.dispose(); assert.deepEqual(h.calls, ['lift e2', 'drag', 'cancel']);
  h.press(at('d2')); h.page.view.dispatchEvent(new Event('blur')); h.wait(1000); assert.equal(h.calls.length, 3);
});

function typing(look = {turn: 0, diving: false}) {
  const page = new Page(), calls: string[] = [], spoken: string[] = [], outside: string[] = [];
  page.view.addEventListener('keydown', event => { if ('key' in event) outside.push(String(event.key)); });
  const log = (name: string) => (...args: unknown[]) => { calls.push([name, ...args.map(v => typeof v === 'number' && name !== 'turn' && name !== 'zoom' ? nameOf(v) : JSON.stringify(v))].join(' ')); };
  const keys = new BoardKeys(page.element, {look: () => look, speak: s => spoken.push(nameOf(s)), on: {tap: log('tap'), dive: log('dive'), lift: () => false, drag: log('drag'), drop: log('drop'), cancel: log('cancel'), turn: log('turn'), zoom: log('zoom'), cursor: log('cursor')}});
  return {page, calls, spoken, outside, keys, look, press: (key: string, more: object = {}) => page.send('keydown', {key, ctrlKey: false, altKey: false, metaKey: false, shiftKey: false, repeat: false, ...more})};
}

test('keys reach every square', () => {
  // As seen on screen after the view is turned: whichever way it faces, the right arrow goes right.
  const right = {0: 'f4', 1: 'e5', 2: 'd4', 3: 'e3'}, up = {0: 'e5', 1: 'd4', 2: 'e3', 3: 'f4'};
  for (const quarter of [0, 1, 2, 3] as const) for (const off of [-.6, 0, .6]) {
    const h = typing({turn: quarter * Math.PI / 2 + off, diving: false});
    h.keys.square = square('e4'); h.press('ArrowRight'); assert.equal(nameOf(h.keys.square), right[quarter]);
    h.press('ArrowLeft'); h.press('ArrowUp'); assert.equal(nameOf(h.keys.square), up[quarter]); h.press('ArrowDown'); assert.equal(nameOf(h.keys.square), 'e4');
    const seen = new Set<number>(); for (let i = 0; i < 8; i++) { h.press('ArrowLeft'); h.press('ArrowDown'); }
    for (let row = 0; row < 8; row++) { for (let i = 0; i < 8; i++) { seen.add(h.keys.square); h.press(row % 2 ? 'ArrowLeft' : 'ArrowRight'); } h.press('ArrowUp'); }
    assert.equal(seen.size, 64);
  }
  const h = typing(); h.keys.square = square('e2');
  h.press('Enter'); h.press('ArrowUp'); h.press('ArrowUp'); h.press(' '); h.press('Escape'); h.press('d');
  assert.deepEqual(h.calls, ['tap e2', 'cursor e3', 'cursor e4', 'tap e4', 'cancel', 'dive e4']); assert.deepEqual(h.spoken, ['e3', 'e4']);
  assert.deepEqual(h.outside, [], 'handled keys go no further'); h.press('q'); h.press('Tab'); h.press('ArrowUp', {ctrlKey: true}); assert.deepEqual(h.outside, ['q', 'Tab', 'ArrowUp']);
});

test('a key held down moves the marker but never picks up and puts down', () => {
  const h = typing(); h.keys.square = square('e2'); h.press('Enter'); h.press('Enter', {repeat: true}); h.press('ArrowUp', {repeat: true}); h.press('Escape', {repeat: true});
  assert.deepEqual(h.calls, ['tap e2', 'cursor e3']); assert.deepEqual(h.outside, []);
});

test('keys turn and zoom the view, and look round from beside a piece', () => {
  const h = typing(); h.press('ArrowLeft', {shiftKey: true}); assert.match(h.calls[0], /^turn -?\d/); h.press('+'); assert.match(h.calls[1], /^zoom 1\.\d+ null/); h.press('0'); assert.equal(h.calls[2], 'zoom 0 null');
  h.look.diving = true; h.press('ArrowLeft'); assert.match(h.calls[3], /^turn/); assert.deepEqual(h.spoken, []);
  h.keys.dispose(); h.press('Enter'); assert.equal(h.calls.length, 4);
});

test('putting everything down lets go of the fingers too', t => {
  // Kept, they would go on sending the board what belongs to the next thing they touch.
  const h = hand(t, 'touch'); h.down(at('e2'), 1); h.move(at('e4'), 1); h.input.cancel(); assert.deepEqual(h.page.element.released, [1]); h.up(at('e4'), 1); assert.deepEqual(h.calls, ['lift e2', 'drag', 'cancel']);
  h.down(at('e5'), 2); h.down(at('d5'), 3); h.input.dispose(); assert.deepEqual(h.page.element.released, [1, 2, 3]);
});
