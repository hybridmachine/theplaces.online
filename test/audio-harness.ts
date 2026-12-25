import assert from 'node:assert/strict';
import {required} from '../shared/guards.ts';
import {Ambience} from '../public/sound.ts';

export function deferred() { return Promise.withResolvers<void>(); }
type GainChange = {type: string; value: number; time: number};
export interface Oscillator {
  hz?: number;
  frequency: {setValueAtTime(hz: number): void; exponentialRampToValueAtTime(): void};
  starts: number[];
  stops: number[];
  onended?: (() => void) | null;
  start(at: number): void;
  stop(at: number): void;
  connect(): void;
  disconnect(): void;
}
export function automation(channel: {gain: object} | undefined) {
  assert.ok(channel);
  const {gain} = channel;
  assert.ok('events' in gain && Array.isArray(gain.events));
  assert.ok('targets' in gain && typeof gain.targets === 'number');
  return {events: gain.events.length, targets: gain.targets};
}

export function endedEvent(end: ((event: Event) => void) | null | undefined) {
  required(end, 'end callback')(new Event('ended'));
}

export function audioHarness(options={}) {
  let hidden = false;
  const oscillators: Oscillator[]=[];
  const gain = {
    value: .09, events: new Array<GainChange>(), targets: 0,
    cancelScheduledValues(time: number) { this.events = this.events.filter(event => event.time < time); this.value = 0; },
    setValueAtTime(value: number, time: number) { this.value = value; this.events.push({ type: 'value', value, time }); },
    setTargetAtTime(value: number, time: number) { this.targets++; this.events.push({ type: 'target', value, time }); },
  };
  const node = () => ({ connect() {}, disconnect() {}, start() {} });
  const context = {
    state: 'suspended', currentTime: 0, sampleRate: 10, destination: {},
    createGain: () => ({ gain:{...gain,events:new Array<GainChange>(),setValueAtTime:gain.setValueAtTime,linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}}, connect() {},disconnect() {} }),
    createOscillator:()=>{
      const oscillator: Oscillator={...node(),hz:undefined,frequency:{setValueAtTime(_hz: number){},exponentialRampToValueAtTime(){}},starts:[],stops:[],start(at: number){this.starts.push(at);},stop(at: number){this.stops.push(at);}};
      oscillators.push(oscillator);return oscillator;
    },
    createBuffer: (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
    createBufferSource: node,
    createBiquadFilter: () => ({ ...node(), frequency: { value: 0 }, Q: { value: 0 } }),
    async resume() { this.state = 'running'; },
    async suspend() { this.state = 'suspended'; },
  };
  const audio = new Ambience({
    createContext: () => context,
    isHidden: () => hidden,
    ...options,
  });
  // Capture the actual master gain separately from transient phrase envelopes.
  const createGain=context.createGain;let master: ReturnType<typeof createGain> | null=null;
  context.createGain=()=>{const node=createGain();if(!master){master=node;Object.assign(node, {gain});}return node;};
  return { audio, context, gain, oscillators, setHidden: (value: boolean) => { hidden = value; } };
}
