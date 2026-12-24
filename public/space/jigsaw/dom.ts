import type {TablePicture, TableScreen} from './types.ts';
import {required} from '../../../shared/guards.ts';

/** DOM operations used by the table. An embedded table belongs to its own document. */
export interface TableDocument extends EventTarget {
  hidden: boolean;
  activeElement: (EventTarget & {matches?(selector: string): boolean}) | null;
  createElement(tag: 'canvas'): TableCanvas;
  createElement(tag: string): TableElement;
  elementFromPoint(x: number, y: number): EventTarget | null;
  defaultView: (EventTarget & {devicePixelRatio: number}) | null;
}

export interface TableBounds {
  top: number;
  left: number;
  right?: number;
  bottom?: number;
  width?: number;
  height?: number;
}

export interface TableElement extends EventTarget {
  ownerDocument: TableDocument;
  style: Partial<CSSStyleDeclaration>;
  children: Iterable<EventTarget & {inert?: boolean; getBoundingClientRect(): TableBounds}> & ArrayLike<{getBoundingClientRect(): TableBounds}>;
  textContent: string | null;
  hidden: HTMLElement['hidden'];
  className: string;
  inert: boolean;
  tabIndex?: number;
  append(...nodes: (TableElement | Node | string)[]): void;
  replaceChildren(...nodes: (TableElement | Node | string)[]): void;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  contains(node: EventTarget | null): boolean;
  focus(options?: FocusOptions): void;
  getBoundingClientRect(): TableBounds;
  animate?(frames: Keyframe[], options?: number | KeyframeAnimationOptions): Animation;
}

export interface TableRoot extends TableElement {
  clientWidth: number;
  clientHeight: number;
  getAnimations?(options?: GetAnimationsOptions): Pick<Animation, 'finish'>[];
}

export interface InputCanvas extends EventTarget {
  style: Partial<CSSStyleDeclaration>;
  getBoundingClientRect(): TableBounds;
  setPointerCapture(id: number): void;
}

export interface TableCanvas extends TableElement, InputCanvas, TableScreen {
  getContext(context: '2d', options?: CanvasRenderingContext2DSettings): CanvasRenderingContext2D | null;
}

export function tableWindow(page: TableDocument) {
  return required(page.defaultView, 'table window');
}

export function bounds(node: Pick<TableElement, 'getBoundingClientRect'>) {
  const {left, top, width = 0, height = 0, right = left + width, bottom = top + height} = node.getBoundingClientRect();
  return {left, top, width, height, right, bottom};
}

export function context(canvas: Pick<TableCanvas, 'getContext'>, options?: CanvasRenderingContext2DSettings) {
  return required(canvas.getContext('2d', options), '2D table context');
}

/** Draw a decoded picture or a rendered layer. Both provide their intrinsic pixel dimensions. */
export function paintImage(ctx: {drawImage(source: TablePicture | CanvasImageSource, x: number, y: number): void},
  source: TablePicture, x: number, y: number) {
  ctx.drawImage(source, x, y);
}

export type TableKey = Event & {key: string} & Partial<Pick<KeyboardEvent, 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey' | 'repeat'>>;
export function keyEvent(event: Event): event is TableKey {
  return 'key' in event && typeof event.key === 'string';
}

export type TablePointer = Event & Pick<PointerEvent, 'pointerId' | 'clientX' | 'clientY'> &
  Partial<Pick<PointerEvent, 'button' | 'buttons' | 'pointerType'>>;
export function pointerEvent(event: Event): event is TablePointer {
  return 'pointerId' in event && typeof event.pointerId === 'number' &&
    'clientX' in event && typeof event.clientX === 'number' &&
    'clientY' in event && typeof event.clientY === 'number';
}


/** Build the canvas and controls in the owner's document so keyboard focus stays in the table. */
export function tableControls(root: TableRoot) {
  const page = root.ownerDocument, make = (tag: string, props: object = {}, attributes: Record<string, string> = {}) => {
    const node = Object.assign(page.createElement(tag), props);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return node;
  };
  const button = (textContent: string, press: () => void, className: string = '', label?: string) => {
    const node = make('button', {type: 'button', textContent, className}, label ? {'aria-label': label} : {});
    node.addEventListener('click', press);
    return node;
  };
  const canvas = page.createElement('canvas');
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-describedby', 'puzzle-keys');
  const line = make('p', {className: 'puzzle-line'});
  const spoken = make('p', {className: 'sr-only'}, {role: 'status'});   // all that is said here, wherever it is written as well
  const tools = make('div', {className: 'puzzle-tools'}), closer = make('div', {className: 'puzzle-zoom'}, {role: 'group', 'aria-label': 'View of the table'});
  return {make,button,canvas,line,spoken,tools,closer};
}
