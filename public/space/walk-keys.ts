const AXES: Record<string, ['forward' | 'strafe' | 'turn' | 'tilt', number]> = {
  KeyW: ['forward', 1], KeyS: ['forward', -1], KeyD: ['strafe', 1], KeyA: ['strafe', -1],
  // The arrow keys turn the camera: left/right swing the heading, up/down tilt the gaze.
  ArrowRight: ['turn', 1], ArrowLeft: ['turn', -1], KeyE: ['turn', 1], KeyQ: ['turn', -1],
  ArrowUp: ['tilt', 1], ArrowDown: ['tilt', -1],
};
const clampAxis = (v: number) => Math.max(-1, Math.min(1, v));
const FAST = new Set(['ShiftLeft', 'ShiftRight']);
const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const TYPING = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

const typing = (t: EventTarget | null) => !!t && ('tagName' in t && TYPING.has(String(t.tagName).toUpperCase()) || 'isContentEditable' in t && t.isContentEditable === true);

// Turns held keys into walking and looking input. Keys held while blocked() stay held but count for nothing.
export class WalkKeys {
  target: EventTarget;
  blocked: () => boolean;
  held: Set<string>;
  onDown: (event: Event) => void;
  onUp: (event: Event) => void;
  onBlur: () => void;

  constructor(target: EventTarget, {blocked = (): boolean => false} = {}) {
    this.target = target; this.blocked = blocked; this.held = new Set();
    this.onDown = e => {
      if (!('code' in e) || typeof e.code !== 'string' || this.blocked() || ('ctrlKey' in e && e.ctrlKey) || ('metaKey' in e && e.metaKey) || ('altKey' in e && e.altKey) || typing(e.target)) return;
      if (!AXES[e.code] && !FAST.has(e.code)) return;
      this.held.add(e.code);
      if (ARROWS.has(e.code)) e.preventDefault();
    };
    this.onUp = e => { if ('code' in e && typeof e.code === 'string') this.held.delete(e.code); };
    this.onBlur = () => this.release();
    target.addEventListener('keydown', this.onDown); target.addEventListener('keyup', this.onUp); target.addEventListener('blur', this.onBlur);
  }
  input() {
    const out = {forward: 0, strafe: 0, turn: 0, tilt: 0, fast: false};
    if (this.blocked()) return out;
    for (const code of this.held) {
      if (FAST.has(code)) out.fast = true;
      else { const [axis, sign] = AXES[code]; out[axis] += sign; }
    }
    // Two keys for one direction (an arrow and Q/E) are no faster than one.
    out.turn = clampAxis(out.turn);
    return out;
  }
  moving() { const i = this.input(); return i.forward !== 0 || i.strafe !== 0 || i.turn !== 0 || i.tilt !== 0; }
  release() { this.held.clear(); }
  dispose() {
    this.target.removeEventListener('keydown', this.onDown); this.target.removeEventListener('keyup', this.onUp); this.target.removeEventListener('blur', this.onBlur);
    this.release();
  }
}

// Walking binds physical key positions (KeyboardEvent.code), so the same four
// keys carry other letters on other layouts: Z Q S D on French AZERTY.
const WALK_CODES = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
// `layout` is a KeyboardLayoutMap where the browser offers one. Anything
// unknown falls back to the position names.
export function walkKeyLabels(layout: LayoutMap | null | undefined) {
  try {
    const labels = WALK_CODES.map(code => layout?.get(code));
    if (labels.every((label): label is string => typeof label === 'string' && [...label.trim()].length === 1)) return labels.map(label => label.trim().toUpperCase()).join(' ');
  } catch {}
  return 'W A S D';
}
export interface LayoutMap {get(key: string): string | undefined}
export interface KeyboardAccess {getLayoutMap(): Promise<LayoutMap>}

// Keyboard layout access is optional and can be blocked by the browser.
declare global {
  interface Navigator {readonly keyboard?: KeyboardAccess}
}

export async function walkHint(keyboard = globalThis.navigator?.keyboard, waitMs = 1000) {
  let layout;
  try {
    layout = await Promise.race([keyboard?.getLayoutMap(), new Promise<undefined>(resolve => setTimeout(resolve, waitMs))]);
  } catch {}
  return `Walk with ${walkKeyLabels(layout)}. Look with the arrow keys or drag.`;
}

