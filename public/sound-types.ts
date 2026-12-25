import type {BirdState} from '../shared/bird.ts';
import type {CottageState} from '../shared/cottage.ts';

/** Audio follows the visible world only while this snapshot's lease holds. */
export interface SoundDisplay {
  active: boolean;
  now: number;
  validUntil: number;
  epoch?: number;
  bird?: BirdState;
  cottage?: CottageState;
  birdActive?: boolean;
  cottageActive?: boolean;
  ship?: string | false;
  waitingForCommit?: boolean;
}

interface AudioPort {
  connect(destination: object): void;
  disconnect(): void;
}
interface Source extends AudioPort {
  onended?: ((event: Event) => void) | null;
  start(at?: number, offset?: number, duration?: number): void;
  stop?(at?: number): void;
}
export interface Envelope {
  value: number;
  cancelScheduledValues(time: number): void;
  setValueAtTime(value: number, time: number): void;
  setTargetAtTime(value: number, time: number, constant: number): void;
  exponentialRampToValueAtTime(value: number, time: number): void;
  linearRampToValueAtTime(value: number, time: number): void;
}

export interface Channel extends AudioPort {gain: Envelope}
export interface Sample {getChannelData(channel: number): Float32Array}
export interface Filter extends AudioPort {
  type?: BiquadFilterType;
  frequency: {value: number};
  Q: {value: number};
}
export interface Oscillator extends Source {
  type?: OscillatorType;
  frequency: Pick<Envelope, 'setValueAtTime' | 'exponentialRampToValueAtTime'>;
  stop(at?: number): void;
}
export interface BufferSource extends Source {
  loop?: boolean;
  buffer?: Sample | null;
}
export interface Pan extends AudioPort {pan: {value: number}}

/** The subset of Web Audio used by the lakeside and room sound effects. */
export interface SoundContext {
  close?(): Promise<void>;
  currentTime: number;
  sampleRate: number;
  state: string;
  destination: object;
  createBuffer(channels: number, length: number, rate: number): Sample;
  createBufferSource(): BufferSource;
  createOscillator(): Oscillator;
  createGain(): Channel;
  createBiquadFilter(): Filter;
  createStereoPanner?(): Pan;
  resume(): Promise<void>;
  suspend(): Promise<void>;
}
export interface Phrase {osc: Oscillator; gain: Channel}
export interface Voice {osc: Oscillator | BufferSource; gain: Channel; filter: Filter; pan?: Pan | null}
export interface VoiceOptions {
  time: number;
  duration: number;
  frequency: number;
  endFrequency: number;
  peak: number;
  position: number;
  cutoff: number;
  type?: OscillatorType;
}
export type Strike = [delay: number, length: number, from: number, to: number, peak: number, rise: number, noise?: 'noise'];
