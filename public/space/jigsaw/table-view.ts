import type {TableScreen} from './types.ts';
import type {PuzzleView} from '../../../shared/jigsaw.ts';
import {COLS, PIECE, ROWS, TABLE} from '../../../shared/jigsaw.ts';

// The window onto the table. A view is {x, y, scale}: the table point (1/100 mm) at the screen's centre, and CSS px per mm.
// A screen is {width, height} in CSS px, and points on it are [x, y] from its top left. Nothing here changes its input.
export const NATURAL = 1672 / 600, PHONE_PIECE = 44;   // one image px to one CSS px; a piece's width on a phone at first
const TINY = 28, EDGE = 40, SPEED = 900;               // px: a piece too small to begin with, the scrolling edge, and per second
export const BUTTONS = 66;                             // px the buttons reach in: the page's sound, pause and fullscreen at the top, and the table's own below
const BESIDE = 24, ABOVE = 10, NEAR_ENOUGH = 640;      // px: the least left beside and above a finished picture, and a width that needs to come no nearer
const clamp = (v: number, low: number, high: number) => Math.min(Math.max(v, low), high);

export const fitScale = (screen: TableScreen) => Math.min(screen.width / TABLE[0], screen.height / TABLE[1]) * 100;
export const maxScale = (screen: TableScreen) => Math.max(NATURAL, fitScale(screen));
export const wholeTable = (screen: TableScreen) => ({x: TABLE[0] / 2, y: TABLE[1] / 2, scale: fitScale(screen)});
// A finished picture lies in the middle of the table. This brings it near, with room round it and clear of the buttons above and below.
export function finishedView(screen: TableScreen) {
  const [wide, tall] = [COLS * PIECE[0] / 100, ROWS * PIECE[1] / 100], fit = fitScale(screen);
  const room = Math.min((screen.width - 2 * BESIDE) / wide, (screen.height - 2 * (BUTTONS + ABOVE)) / tall);
  return {...wholeTable(screen), scale: Math.max(fit, Math.min(room, Math.max(fit * 1.4, NEAR_ENOUGH / wide), maxScale(screen)))};
}

export function firstView(screen: TableScreen) {
  const whole = wholeTable(screen), piece = PIECE[0] / 100;
  return whole.scale * piece < TINY ? {...whole, scale: PHONE_PIECE / piece} : whole;
}
/** The centre may go as far as the table's edge, so no piece is ever stuck beneath a button or the lid. */
export const clampView = ({x, y, scale}: PuzzleView, screen: TableScreen) =>
  ({x: clamp(x, 0, TABLE[0]), y: clamp(y, 0, TABLE[1]), scale: clamp(scale, fitScale(screen), maxScale(screen))});

export const toTable = ({x, y, scale}: PuzzleView, {width, height}: TableScreen, point: readonly number[]): [number, number] => [x + (point[0] - width / 2) / scale * 100, y + (point[1] - height / 2) / scale * 100];
export const toScreen = ({x, y, scale}: PuzzleView, {width, height}: TableScreen, point: readonly number[]) => [(point[0] - x) * scale / 100 + width / 2, (point[1] - y) * scale / 100 + height / 2];

export function zoomAt(view: PuzzleView, screen: TableScreen, point: readonly number[], factor: number) {
  const {scale} = clampView({...view, scale: view.scale * factor}, screen), [x, y] = toTable(view, screen, point);
  return clampView({x: x - (point[0] - screen.width / 2) / scale * 100, y: y - (point[1] - screen.height / 2) / scale * 100, scale}, screen);
}
export const panBy = (view: PuzzleView, screen: TableScreen, dx: number, dy: number) => clampView({...view, x: view.x - dx / view.scale * 100, y: view.y - dy / view.scale * 100}, screen);

// The same view, moved no further than it must for `box`, on the table, to lie within `clear` and off `lid`, in the top right corner. All
// are [left, top, right, bottom], the last two in px.
export function showing(view: PuzzleView, screen: TableScreen, box: readonly number[], clear: readonly number[], lid: readonly number[] | null = null) {
  const [x0, y0] = toScreen(view, screen, box), [x1, y1] = toScreen(view, screen, box.slice(2));
  const into = (from: number, to: number, low: number, high: number) => to - from > high - low ? (low + high - from - to) / 2 : from < low ? low - from : to > high ? high - to : 0;
  let dx = into(x0, x1, clear[0], clear[2]), dy = into(y0, y1, clear[1], clear[3]);
  if (lid && x1 + dx > lid[0] && y0 + dy < lid[3]) {
    const left = x1 + dx - lid[0], down = lid[3] - y0 - dy;
    if (x0 + dx - left >= clear[0] && (left <= down || y1 + dy + down > clear[3])) dx -= left; else dy += down;
  }
  return dx || dy ? panBy(view, screen, dx, dy) : view;
}

// Where the Turn button goes for a piece at `point`: beside it at `reach` px, on whichever side has room, and wholly clear of the buttons
// above, of those that begin at `bottom`, and of the lid, {left, top, right, bottom}, if one is out.
const TURN = [72, 44], ASIDE = 8;                      // px: its size, as style.css has it, and the least left round it
export function turnSpot([x, y]: readonly number[], reach: number, screen: TableScreen, {bottom, lid = null}: {bottom: number; lid?: Pick<DOMRect, 'top' | 'bottom' | 'left' | 'right'> | null}) {
  const [w, h] = TURN, low = Math.max(BUTTONS, bottom - h - ASIDE), top = clamp(y - h / 2, BUTTONS, low), sides = [x + reach, x - reach - w];
  const inside = (left: number) => left >= ASIDE && left + w < screen.width - ASIDE, onLid = (left: number) => lid && left + w > lid.left - ASIDE && left < lid.right + ASIDE && top < lid.bottom + ASIDE && top + h > lid.top - ASIDE;
  const side = sides.find(left => inside(left) && !onLid(left));
  if (side !== undefined) return [side, top];
  const left = clamp(sides.find(inside) ?? sides[1], ASIDE, screen.width - w - ASIDE);
  return [left, lid && onLid(left) ? Math.min(lid.bottom + ASIDE, low) : top];
}

// A dragged piece near the screen's edge brings more table into view, faster the nearer it is. A side already in view
// stays put, and so does one the pointer is coming away from. Returns the same view when there is nothing to do.
export function edgeScroll(view: PuzzleView, screen: TableScreen, pointer: readonly number[], press: readonly number[], seconds: number) {
  const ends = [toScreen(view, screen, [0, 0]), toScreen(view, screen, TABLE)];
  const [dx, dy] = [screen.width, screen.height].map((size, i) => {
    const [from, to] = [ends[0][i], ends[1][i]], went = pointer[i] - press[i];
    const beyond = to - from > size + 1 ? EDGE : 0;   // a little past the table's edge, unless all of it fits: then it comes back to the edge and no further
    const low = EDGE - pointer[i], high = pointer[i] - (size - EDGE), step = (depth: number) => clamp(depth / EDGE, .15, 1) * SPEED * seconds;
    if (low > 0 && went < 0) return clamp(beyond - from, 0, step(low));
    if (high > 0 && went > 0) return -clamp(to - (size - beyond), 0, step(high));
    return 0;
  });
  return dx || dy ? panBy(view, screen, dx, dy) : view;
}


export const ease = (t: number) => 1 - (1 - t) ** 3;
export const between = (a: PuzzleView, b: PuzzleView, k: number) => ({x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, scale: a.scale * (b.scale / a.scale) ** k});
export const sameView = (a: PuzzleView, b: PuzzleView) => a.x === b.x && a.y === b.y && a.scale === b.scale;
