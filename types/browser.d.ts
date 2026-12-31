/** Hooks installed by developer studies and Playwright in isolated pages. */
declare var skyStudy: typeof import('../public/dev/sky-study.ts').study & { onFrame?: ((time: number) => void) | null };
interface AudioParam {first?: number}
declare var liveFrames: number[];
declare var pendingLoss: WEBGL_lose_context;
declare var lossExtension: WEBGL_lose_context;
declare var gpuResources: Record<string, number>;
declare var mediaPainting: import('../public/painting.ts').Painting;
declare var __contexts: (AudioContext & {__gains: GainNode[]; __starts: number[]})[];
declare var __soundApp: {
  audio: import('../public/sound.ts').Ambience;
  painter: import('../public/painting.ts').Painting;
  client: import('../public/world-client.ts').WorldClient;
};
declare var __soundFrame: Record<string, unknown>;
declare var read: (data: string) => Promise<ImageData>;

interface Window {
  requireValue<T>(value: T | null | undefined, description: string): T;
  reviewCanvas(): HTMLCanvasElement;
  isReviewMesh(object: import('three').Object3D | undefined): object is import('three').Mesh<import('three').BufferGeometry,import('three').Material | import('three').Material[]>;
  spaceFeature<K extends keyof Window['__space']>(key: K): NonNullable<Window['__space'][K]>;
  __space: import('../public/space/space-view.ts').SpaceView & Partial<ReviewHooks>;
  jigsaw: import('../public/space/jigsaw/index.ts').JigsawTable;
  __shot: { live: boolean; hearth: boolean; nest: number | null; motionSeconds: number | null };
  oldCottageTask: Promise<unknown>;
  oldFoliageTask: Promise<unknown>;
  routineRender: import('../public/painting.ts').Painting['render'];
  copies: number;
  captureContext: CanvasRenderingContext2D;
  timing: Record<string, number>;
  shadeLens: () => void;
  restoreLens: () => void;
  __elapsed: number;
  __urls: Map<string, Blob>;
  __getContext: HTMLCanvasElement['getContext'];
  __toBlob: HTMLCanvasElement['toBlob'];
  __click: HTMLAnchorElement['click'];
  __pendingBlobs: (() => void)[];
  __lose: WEBGL_lose_context;
  pointed: boolean;
  heard: string[];
  /** Kept by scripts/chess-visitor.ts: what was read out and sounded, and the number that chance is to come up with. */
  chessLog: {at: number; what: string; text: string}[];
  chessLot?: number;
  /** Kept by scripts/chess-senses-browser.ts, which draws the chess scene again with parts of it left out. */
  chessScene?: import('three').Object3D;
  chessDraw?: import('../public/space/chess/index.ts').ChessWorld['draw'];
  chessAgain?: () => void;
  chessNumber?: (part: string, name: string) => {value: unknown} | null;
  chessDry?: boolean;
  /** Kept by scripts/chess-budgets-browser.ts, from the first line of the page on: what the graphics card was asked to draw, and what it holds. */
  chessCard: {calls: number; triangles: number; holds: Record<string, number>};
  chessCosts: {calls: number; triangles: number}[];
  chessGaps: {at: number; gap: number}[];
  chessPressed?: number;
  /** Has the shaders made from now on be new to the browser. */
  chessCold?: boolean;
  struck: (number | 'noise')[];
  gaps: number[];
  pressed: string[];
  cam: string[];
  watching: boolean;
  kept: [string, string][];
  lefts: number;
  others: string[];
  waited: number[];
  most: number;
  opened: Promise<number>;
  contractPainting: import('../public/painting.ts').Painting;
  __walkSamples: {p: number[]; walkable: boolean}[];
  __walkTimer: ReturnType<typeof setInterval>;
  __webgl2Refused: number;
  __spaceGL: WebGL2RenderingContext;
  __liveSteps: {tier: string; locked: boolean}[];
  __lifeMs: number[];
  __veil: number[];
  __veilTimer: ReturnType<typeof setInterval>;
  __arrival: typeof import('../shared/lakeside-space.ts').LAKESIDE_SPACE['arrival'];
  __origRender: Window['__space']['render'];
  pending: Promise<unknown>;
  spacePainter: typeof import('../scripts/space-painter/painter.ts');
  interiorPainter: typeof import('../scripts/interior-painter/painter.ts');
  encode: (canvas: HTMLCanvasElement, type: string, quality?: number) => Promise<Uint8Array>;
  painting: ImageData;
  failedShaders: number;
  webkitAudioContext: typeof AudioContext;
}

/** Measurements and controls attached only by an individual Playwright visit. */
interface ReviewHooks {
  __space: import('../shared/space.ts').Yard;
  __firstCabin: null | {pending: string[]; pending0: string[]; pending1: string[]; kitchen: boolean; dining: boolean; furnishedRooms: string[]};
  __firstEnter: null | {pending0: string[]; pending1: string[]; rooms: string[]; atlasLoaded: boolean};
  __firstDrawMs: number;
  __buildMs: number;
  restore(): void;
  sample: string;
  offset: number | null;
  firstUpdateMs: number;
  stepsLeft: number;
  endWalk(): void;
  readEyepiece: boolean;
  scopeImage: string;
  captureTime: Record<string, unknown>;
  loadingPrompt: boolean;
  drawFixture(): ReturnType<Window['__space']['render']>;
  fixedStudy: string | null;
  fixedFrame(): ReturnType<Window['__space']['render']>;
  referencePixels: Uint8Array;
  shipAllVisible: boolean;
  watchFrame(seconds: number): ReturnType<Window['__space']['render']>;
  watchTime: number;
  keyboardRun: { left: number; max: number; frames: number; crossings: string[]; lastSurface: string };
  fixed: boolean | (() => void);
  livingLight: string | null;
  profile: import('../scripts/ship-profile-types.ts').Probe;
  studySeconds: number;
  cost: Record<string, number>;
  projections(): Record<string, {plan: number; aim: number; error: number; predicted: number[]; observed: number[]}>;
  remaining: number;
  resume(): void;
  frame(t?: string): ReturnType<Window['__space']['render']>;
  reviewLight: string;
}
