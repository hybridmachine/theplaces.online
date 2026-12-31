import type {CottageState} from '../../shared/cottage.ts';
import {required, hasKey, isRecord} from '../../shared/guards.ts';
import type {Yard} from '../../shared/space.ts';
import type {Dressing} from '../../shared/lakeside-dressing.ts';
import type {Pose} from '../../shared/walker.ts';
import type {InteriorPlan} from '../../shared/interior-plan.ts';
import type {LightDials} from '../../shared/interior-light.ts';
import type {CabinPane} from '../../shared/window-views.ts';
import type {Calendar, Weather} from '../../shared/world.ts';
import type {LifeFixture, LifeSample} from './life/types.ts';
import type {SkyColours} from './scene/types.ts';
import type {ViewPose} from './place-memory.ts';
import type {InteriorArt} from './interior-art-loader.ts';
import {boardShip, leaveShip, finishShip, drawShip, openChess, resumeVisit, type Preview, type OpeningShip, type ReturningShip, type ShipFrame, type ShipMetrics, type BottleCheck} from './ship-transition.ts';

import {PICTURES} from '../../shared/lakeside-pictures.ts';
import * as THREE from '../assets/vendor/three-0.170.0.module.js';
import {toThree} from './geometry.ts';
import {loadSpaceArt} from './art-loader.ts';
import {loadInteriorArt, loadInteriorSurface} from './interior-art-loader.ts';
import {buildScene} from './scene/index.ts';
import {buildInterior} from './interior/index.ts';
import {createPassage} from './passage.ts';
import {LAKESIDE_SPACE} from '../../shared/lakeside-space.ts';
import {sternLamp} from '../../shared/lakeside-ship.ts';
import {LAKESIDE_DRESSING, cabinFrame} from '../../shared/lakeside-dressing.ts';
import {TELESCOPE} from '../../shared/lakeside-interior.ts';
import {onStair, roomAt, stairFoot, stairTop} from '../../shared/interior.ts';
import {bareInterior, footprint, withoutPieces} from '../../shared/furniture.ts';
import {DIALS, interiorDials} from '../../shared/interior-light.ts';
import {canopyEye, liveOpenings, viewOpenings} from '../../shared/window-views.ts';
import {createWindowViews, createOakWindows} from './window-views.ts';
import {createViewBudget} from './view-budget.ts';
import {doorWanted} from '../../shared/threshold.ts';
import {oakGlideClear, oakLanding, OAK_BASE, OAK_OUT} from '../../shared/treehouse.ts';
import {onOakDeck, stepOak as stepRooms, oakEye as roomEye} from '../../shared/oak-rooms.ts';
import {stepOak, oakEye, WALK, eyePosition, glide, glideClear, indoorEye, stepIndoors, stepWalker} from '../../shared/walker.ts';
import {SCENES, viewConditions} from '../../shared/world.ts';
import {sampleCloudLayers, skyBodies} from '../../shared/sky.ts';
import {SkyDome} from './sky-dome.ts';
import {pickDestination, screenRay, solidHit, tapRoute, tapInput} from './tap-walk.ts';
import {WalkKeys, walkHint} from './walk-keys.ts';
import {oakWords, walkWords} from './view-words.ts';
import {PlaceMemory, plain as pose} from './place-memory.ts';
import {PainterlyPass, canPaint} from './painterly-pass.ts';
import {TIERS, createTierMeter} from './tier.ts';
import {createLife, lifeFrame} from './life/index.ts';
import {cottagePose} from './life/cottage.ts';
import {lifeLayout} from '../../shared/lakeside-life.ts';

export {toThree};

export type ViewSnapshot = LifeSample['snapshot'] & {world: {cottage?: CottageState | null}};
type Interior = ReturnType<typeof buildInterior>;
type OakInterior = ReturnType<typeof import('./oak-rooms.ts').buildOakRooms>;
type Desk = typeof import('../../shared/lakeside-puzzles.ts');
/** What is asked for once the view is up. */
export type LatePart = 'explorer' | 'travel' | 'mementos';
import {interiorSwitch, hidingSwitch, puzzleSwitch, chessSwitch, PUZZLE_KEY, verticalFov, arrivalForAspect, lightLevels, sunshine,
  PASS_SCALE, TIER_PASS, MAX_VERTICAL_FOV, FOG_DENSITY, LOOK_PER_PIXEL, STAIR_FLUSH_RADIUS, INTERIOR_PREFETCH_RADIUS,
  LIGHT, clamp01, LAMP_SEEN, FIRE_SEEN, EMBERS_SEEN, PHONE_CANVAS, askAgainAfter,
  type CanvasProbe, type ViewOptions, type IndoorFrame, type WindowDraw, type Overlay} from './view-settings.ts';
export {interiorSwitch, hidingSwitch, puzzleSwitch, PUZZLE_KEY, verticalFov, lightLevels};


/** Manage the interactive scene, navigator and graphics resources for a single canvas. */
export class SpaceView {
  canvas: HTMLCanvasElement | CanvasProbe;
  space: Yard;
  dressing: Dressing;
  interior: InteriorPlan | null;
  hideUnseen: boolean;
  skyConfig: typeof SCENES[number]['sky'];
  onFailure: (() => void) | undefined;
  arrival: Pose;
  state: ViewPose;
  keys: WalkKeys;
  shipEnabled: boolean;
  resumeShip: ViewPose | null;
  shipGlint: number;
  shipFailure: string | null;
  shipPreview: Preview | null;
  openingShip: OpeningShip | ReturningShip | null;
  shipError: boolean;
  chess: import('./chess-visit.ts').ChessVisit | null = null;
  openingChess: object | null = null;
  chessError = false;
  chessReason = '';
  treehouse: boolean;
  oakFailure: string | null;
  oakBare: boolean;
  memory: PlaceMemory;
  mapped: boolean;
  declare explorer: import('./map/explorer.ts').Explorer | null;
  declare explorerRequest: Promise<void> | undefined;
  mementosOn: boolean;
  declare travel: import('./travel.ts').Travel | null;
  declare travelRequest: Promise<void> | undefined;
  declare mementos: import('./mementos/visit.ts').MementoVisit | null;
  declare mementosRequest: Promise<void> | undefined;
  /** The requests for those three that failed: how many, and when the next may be made. */
  declare late: Partial<Record<LatePart, {failures: number; next: number}>> | undefined;
  /** Where the visitor has been, while the map is still to come. */
  declare walked: Map<string, ViewPose> | null;
  inside: Interior | null;
  insideFailed: boolean;
  scope: import('./telescope.ts').Telescope | null;
  openingScope: object | null;
  observing: boolean;
  scopeFailed: boolean;
  puzzles: boolean;
  storage: Storage | null | undefined;
  desk: Desk | null;
  deskRequest: Promise<void> | null;
  seat: import('./jigsaw/seat.ts').Seat | null;
  openingJigsaw: {settled?:()=>void} | null;
  jigsawTable: import('./jigsaw/index.ts').JigsawTable | null;
  jigsawFailed: boolean;
  jigsawWaiting: string;
  puzzleMemory: import('./jigsaw/memory.ts').JigsawMemory | null;
  studyDesk: import('./jigsaw/desk.ts').StudyDesk | null;
  layingDesk: Promise<void> | null;
  deskFailed: boolean;
  deskReady: boolean;
  hung: string | null;
  ghost: {node: HTMLCanvasElement | null; tried?: boolean} | null;
  interiorArt: InteriorArt | null;
  interiorArtLoading: Promise<InteriorArt | null> | null;
  interiorArtFailed: boolean;
  dials: LightDials | null;
  dialsFailed: boolean;
  lightChecked: boolean;
  openings: readonly CabinPane[] | null;
  views: ReturnType<typeof createWindowViews> | null;
  viewDraw: WindowDraw | null;
  viewsFailed: boolean;
  door: number;
  live: string[];
  rainAt: THREE.Vector3 | null;
  budget: ReturnType<typeof createViewBudget>;
  passage: ReturnType<typeof createPassage> | null;
  motion: boolean;
  placed: boolean;
  look: number[];
  looked: boolean;
  glideFrom: Pose | null;
  /** Turns the view for a moment: how much further in this step, or null when it is over. Anything the visitor does ends it. */
  turning: ((from: Pick<Pose, 'yaw' | 'pitch'>) => readonly [number, number] | null) | null;
  glideStart: number | null;
  lastStep: number | null;
  visibility: ()=>void;
  blur: ()=>void;
  keyCancel: ()=>void;
  life: ReturnType<typeof createLife> | null;
  check: boolean;
  fixture: LifeFixture | null;
  birdRenderer: {valid:boolean};
  renderer: THREE.WebGLRenderer | null;
  pass: PainterlyPass | null;
  disposed: boolean;
  failed: boolean;
  media: MediaQueryList;
  frozenMotion: number | null;
  lastMotion: number | null;
  frozenCelestial: number | null;
  lastCelestial: number | null;
  celestialStudy: string | null;
  motionChanged: (event: MediaQueryListEvent)=>void;
  resize: ()=>void;
  declare camera: THREE.PerspectiveCamera;
  contextLost: (event:Event)=>void;
  meter: ReturnType<typeof createTierMeter>;
  passMode: string;
  shown: boolean;
  declare oakInside: OakInterior | null;
  declare sky: SkyDome | null;
  declare art: import('./art-loader.ts').SpaceArt | null;
  declare scene: THREE.Scene;
  declare yard: ReturnType<typeof buildScene> | null;
  declare hemisphere: THREE.HemisphereLight | null;
  private declare direct: THREE.Light | null;
  declare colours: Record<string, Record<string, THREE.Color>>;
  declare oakLoading: Promise<void>;
  declare oakFailed: boolean;
  declare oakWood: THREE.Texture | null;
  declare pickOak: typeof import('./oak-rooms.ts').pickOak;
  declare oakWindows: ReturnType<typeof createOakWindows> | null;
  declare oakBuildMs: number;
  declare oakFirstMeshes: number;
  declare oakTreeArt: THREE.Texture | null;
  declare loadInteriorSurfaceFn: typeof loadInteriorSurface | undefined;
  declare oakPrintRequest: Promise<void> | null;
  declare loadInteriorArtFn: typeof loadInteriorArt | undefined;
  declare explorerAtlas: THREE.Texture | null;
  declare explorerAtlasFailed: boolean;
  declare explorerAtlasLoading: Promise<THREE.Texture | null> | null;
  declare loadedWallArt: THREE.Texture | null;
  declare wallArtRequest: Promise<void> | null;
  declare seated: ReturnType<import('./jigsaw/seat.ts').Seat['frame']> | null;
  declare barredWarned: boolean;
  declare _viewVp: THREE.Matrix4;
  declare _viewFrustum: THREE.Frustum;
  declare _viewPlanes: number[][];
  declare overDraw: Overlay;
  declare oakPrograms: WeakSet<object>;
  declare checkedLightPrograms: WeakSet<object> | null;
  declare bareWalk: InteriorPlan;
  declare partWalkOf: readonly string[];
  declare partWalk: InteriorPlan;
  declare pictureCache: {room:import('../../shared/interior-plan.ts').Room; skipped:readonly string[]; titles:string[]} | null;
  declare bottleCheck: BottleCheck | null;
  declare shipControls: ReturnType<typeof import('../../shared/ship-actions.ts').mooredControls> | undefined;
  declare shipMetrics: ShipMetrics;
  declare shipChanged?: () => void;
  /** Whatever the page has to load before the chess set can open. */
  declare readyChess: (() => Promise<unknown>) | undefined;
  declare shipCue: ((name:string)=>void) | undefined;
  declare cancelGesture: (() => void) | undefined;
  declare keptPuzzles: boolean;
  declare lightOnTable: ()=>import("./jigsaw/types.ts").TableLight;
  declare puzzleCue: ((name:string)=>void) | undefined;
  declare route: import("./tap-walk.ts").TapRoute | null;
  declare canopyRain: THREE.Vector3;
  declare oakRain: THREE.Vector3;
  declare shipModel: object;
  declare shipStudy: string | null;
  declare shipStale: boolean;
  declare shipPaused: boolean;
  declare shipVariant: string;
  declare shipDeckTemplate: {buffers:NonNullable<Awaited<ReturnType<typeof import('./ship/deck-archive.ts').loadDecks>>>['buffers'];study:Awaited<ReturnType<typeof import('./ship/study-archive.ts').loadStudy>> | undefined} | null;

  constructor(canvas: HTMLCanvasElement | CanvasProbe, {space = LAKESIDE_SPACE, dressing = LAKESIDE_DRESSING, interior = interiorSwitch(), hideUnseen = hidingSwitch(), sky = SCENES[0].sky, onFailure = undefined}: ViewOptions = {}) {
    this.canvas = canvas; this.space = space; this.dressing = dressing; this.interior = interior; this.hideUnseen = hideUnseen; this.skyConfig = sky; this.onFailure = onFailure;
    this.arrival = arrivalForAspect(space, innerWidth / innerHeight);
    this.state = pose(this.arrival);
    // Walking: held keys, drag deltas gathered since the last frame, an optional glide home, and the remembered place.
    this.keys = new WalkKeys(window, {blocked: () => !!this.sitting || !!this.chessStage || [...document.querySelectorAll('dialog')].some(d => d.open)});
    let storage = null; try { storage = localStorage; } catch {}
    const flags = new URLSearchParams(location.search);
    this.shipEnabled = !!interior && flags.get('ship') !== '0';
    // The map's memory of where the visitor has stood, loaded once the view is shown.
    this.mapped = flags.get('map') !== '0'; this.explorer = null; this.walked = this.mapped ? new Map() : null;
    // The objects that lead from place to place, and what carries the visitor, loaded then too.
    this.mementosOn = flags.get('mementos') !== '0'; this.travel = this.mementos = null;
    this.resumeShip = null;
    this.shipGlint=0;
    this.shipFailure = flags.has('check') ? flags.get('shipFail') : null;
    this.shipPreview = null; this.openingShip = null; this.shipError = false;
    this.treehouse = !!interior && flags.get('oak') !== '0';
    this.oakFailure = flags.has('check') ? flags.get('oakFail') : null;
    this.oakBare = flags.has('check') && flags.get('bare') === '1';
    this.memory = new PlaceMemory({storage, space, ship:this.shipEnabled, treehouse:this.treehouse, ...(interior ? {interior} : {})});
    // The cabin's rooms are built when first wanted (inside: their scene; insideFailed: a build that threw, for good); the
    // passage swings the door and carries the visitor through it.
    this.inside = null; this.insideFailed = false;
    this.scope = null; this.openingScope = null; this.observing = false; this.scopeFailed = false;
    // The jigsaws at the study desk: the desk's data once the visitor is in the study, the visit under way, and what lasts between visits.
    this.puzzles = !!interior && puzzleSwitch(); this.storage = storage; this.desk = null; this.deskRequest = null;
    this.seat = null; this.openingJigsaw = null; this.jigsawTable = null; this.jigsawFailed = false; this.jigsawWaiting = '';
    // And in the room: the boxes, the pieces left out and the frames (studyDesk), and the finished puzzle on its way to the wall.
    this.puzzleMemory = null; this.studyDesk = null; this.layingDesk = null; this.deskFailed = false; this.deskReady = false; this.hung = null;
    this.ghost = null;   // with reduced motion, {node}: a copy of the view of the frame, fading over the room
    this.interiorArt = null; this.interiorArtLoading = null; this.interiorArtFailed = false;
    // The rooms' light: the last frame's dials (shared/interior-light.js), whether working them out has failed for good, and whether
    // the lit surfaces' program has been seen to compile (lightChecked).
    this.dials = null; this.dialsFailed = false; this.lightChecked = false;
    // The cabin's openings, the views of the yard through its live panes (made when first wanted; viewsFailed: never, for good),
    // the door's swing as the passage last gave it, the ids live in the last frame and how many the frames allow.
    this.openings = null; this.views = null; this.viewDraw = null; this.viewsFailed = false; this.door = 0; this.live = []; this.rainAt = null;
    this.budget = createViewBudget();
    this.passage = interior ? createPassage({space, dressing, interior, motion: () => this.motion}) : null;
    this.placed = false; this.look = [0, 0]; this.looked = false; this.glideFrom = null; this.turning = null; this.glideStart = 0; this.lastStep = null;
    this.visibility = () => { if (document.hidden) { this.keys.release(); this.stopTapWalk(); } };
    this.blur = () => this.stopTapWalk();
    addEventListener('blur', this.blur);
    // Registered after WalkKeys, so a walking key tap shorter than a frame still cancels a glide.
    this.keyCancel = () => { if (this.keys.moving()) { this.glideFrom = null; this.stopTapWalk(); } };
    document.addEventListener('visibilitychange', this.visibility); addEventListener('keydown', this.keyCancel);
    // What the yard's living things report, read by sound and the scene description; nothing is active until one is built and running.
    this.life = null; this.check = false; this.fixture = null;
    const view = this;
    this.birdRenderer = {get valid() { const bird = view.life?.status.bird; return bird !== undefined && bird !== 'failed'; }};
    this.renderer = null; this.pass = null; this.disposed = false; this.failed = false;
    this.media = matchMedia('(prefers-reduced-motion: reduce)'); this.motion = !this.media.matches;
    // As in Painting: reduced motion holds the celestial and cloud-motion clocks; light and weather stay live.
    this.frozenMotion = null; this.lastMotion = null; this.frozenCelestial = null; this.lastCelestial = null; this.celestialStudy = null;
    this.motionChanged = event => this.setMotion(!event.matches);
    this.media.addEventListener('change', this.motionChanged);
    this.resize = () => {
      if (!this.renderer || innerWidth <= 0 || innerHeight <= 0) return;
      const ratio = Math.min(devicePixelRatio || 1, 1.6);
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(innerWidth, innerHeight, false);
      this.pass?.setSize(innerWidth, innerHeight, ratio);
      const atArrival = !this.awayFromArrival;
      this.camera.aspect = innerWidth / innerHeight;
      this.arrival = arrivalForAspect(this.space, this.camera.aspect);
      if (atArrival) this.state = pose(this.arrival);
      this.camera.fov = verticalFov(this.camera.aspect);
      this.camera.updateProjectionMatrix();
    };
    this.contextLost = event => this.loseContext(event);
    // The tier steps the pass down on a device that cannot hold it. With check, ?tier= starts it locked, for captures.
    const params = new URLSearchParams(location.search), check = params.has('check'); this.check = check; const fixed = check ? params.get('tier') : null;
    this.meter = fixed && TIERS.includes(fixed) ? createTierMeter({start: fixed, locked: true}) : createTierMeter();
    this.passMode = TIER_PASS[this.meter.tier]; this.shown = false;
    if (check) window.__space = this;
  }
  loseContext(event: Event) {
    event.preventDefault();
    if (this.failed || this.disposed) return;
    this.failed = true; this.closeChess(); this.unseat(); this.onFailure?.();
  }
  get tier() { return this.meter.tier; }
  // Only offer a picture once the canvas contains a complete, unobscured view.
  get captureKind() {
    if (!this.shown || this.failed || this.disposed || this.passage?.busy || this.openingScope || this.openingShip || this.sitting || this.chessStage) return null;
    if (this.state.place==='ship') return this.shipPreview ? 'ship' : null;
    if (this.observing) return this.scope?.shaded ? null : 'telescope';
    if (this.state.place === 'treehouse') return this.oakInside ? 'treehouse' : null;
    if (this.state.surface) return 'oakStair';
    return this.state.place === 'cabin' && this.inside ? 'cabin' : 'yard';
  }
  get captureScene() { return SCENES[0]; }
  async init() {
    if (this.disposed) return false;
    this.state = pose(this.memory.load() ?? this.arrival); this.placed = true;
    this.resumeShip=this.memory.pendingShip;
    // Opaque: with alpha the canvas would let the page show through wherever alpha-to-coverage leaves a card edge part covered.
    // A stencil only with the interior on, for the cabin's live panes when the rooms are drawn straight to the canvas.
    const gl = this.canvas.getContext('webgl2', {alpha: false, antialias: true, stencil: !!this.interior, powerPreference: 'low-power'});
    if (!gl || !('addEventListener' in this.canvas)) return false;
    this.canvas.addEventListener('webglcontextlost', this.contextLost);
    let renderer = null;
    try {
      renderer = new THREE.WebGLRenderer({canvas: this.canvas, context: gl, antialias: true, powerPreference: 'low-power'});
      if (await this.build(renderer)) {
        // The clouds come in when their atlas does (load never rejects; a missing atlas leaves a clear sky).
        this.sky?.load();
        // Walking, looking and the tier meter begin only now the view is shown.
        this.shown = true;
        this.loadExplorer(); this.loadTravel(); this.loadMementos();
        return true;
      }
    } catch (error) { console.warn('The 3D view could not be built; showing the painting.', error); }
    // The painting is shown instead: give the context back, so a lost-context event cannot report the failure again.
    this.failed = true; this.canvas.removeEventListener('webglcontextlost', this.contextLost);
    this.releaseScene(renderer); gl.getExtension('WEBGL_lose_context')?.loseContext();
    return false;
  }
  importExplorer() { return import('./map/explorer.ts'); }
  importTravel() { return import('./travel.ts'); }
  importMementos() { return import('./mementos/host.ts'); }
  // How each of those is asked for, once the view is up. Not awaited: none may delay the view, or fail it. A request that fails can be
  // made again, at the same address, as for the parts of the page. What throws as it is made or while it runs is not asked for again.
  askFor<M>(part: LatePart, load: () => Promise<M>, make: (module: M) => void, lost: (error: unknown) => void) {
    const request = `${part}Request` as const;
    if (this[request] || this.disposed || this.failed) return;
    this[request] = load().then(module => {
      if (!this.disposed && !this.failed) try { make(module); } catch (error) { lost(error); }
    }, error => {
      const failures = (this.late?.[part]?.failures ?? 0) + 1;
      this.late = {...this.late, [part]: {failures, next: performance.now() + askAgainAfter(failures)}}; this[request] = undefined;
      if (failures === 1) lost(error);
    });
  }
  // The map and the objects are asked for again by themselves. For the ways between places see loadTravel.
  tendLate() {
    const now = performance.now(), {explorer, mementos} = this.late ?? {};
    if (explorer && now >= explorer.next) this.loadExplorer();
    if (explorer?.next === Infinity) this.walked = null;   // it won't come now
    if (mementos && now >= mementos.next) this.loadMementos();
  }
  loadExplorer() {
    if (this.mapped) this.askFor('explorer', () => this.importExplorer(), ({Explorer}) => {
      const {walked} = this; this.walked = null;
      const explorer = new Explorer({storage: this.storage}); for (const at of walked?.values() ?? []) explorer.note(at);
      this.explorer = explorer;
    }, error => console.warn('The map is unavailable.', error));
  }
  // Where the visitor stands, for the map. Until it has come one spot is kept for it out of every half metre.
  noteStanding() {
    if (this.walked) { const {place, floor, surface, position: [x, y]} = this.state; this.walked.set([place, floor, surface, Math.round(x * 2), Math.round(y * 2)].join(), pose(this.state)); }
    else this.tellExplorer(explorer => explorer.note(this.state));
  }
  // Whatever the map is told, one that throws is dropped, with one warning, and the visit goes on without it.
  tellExplorer(tell: (explorer: import('./map/explorer.ts').Explorer) => void) {
    try { if (this.explorer) tell(this.explorer); }
    catch (error) { this.explorer = null; console.warn('The map is unavailable.', error); }
  }
  // Asked for again when something is offered or picked up, since only then is it wanted.
  loadTravel() {
    if (this.mementosOn) this.askFor('travel', () => this.importTravel(), ({Travel}) => { this.travel = new Travel(this); }, error => console.warn('The ways between places are unavailable.', error));
  }
  tendTravel() {
    try { this.travel?.frame(); }
    catch (error) { this.travel = null; console.warn('The ways between places are unavailable.', error); }
  }
  loadMementos() {
    if (this.mementosOn) this.askFor('mementos', () => this.importMementos(), ({openMementos}) => { this.mementos = openMementos(THREE, this); }, error => this.dropMementos(error));
  }
  // As for the map: one that throws goes whole, with one warning, and leaves what is saved alone.
  tellMementos(tell: (visit: import('./mementos/visit.ts').MementoVisit) => void) {
    try { if (this.mementos) tell(this.mementos); } catch (error) { this.dropMementos(error); }
  }
  dropMementos(error: unknown) {
    const lost = this.mementos;
    this.mementos = this.turning = null; console.warn('The things to find are unavailable.', error);
    try { lost?.dispose(); } catch {}
  }
  // On their feet with nothing else in hand: not crossing or being carried off, seated, at the telescope or at one of the ship's stations.
  get atLarge() {
    return this.captureKind !== null && !this.observing && (this.shipPreview?.controls.state.mode ?? 'walking') === 'walking' && (this.travel?.state ?? 'preparing') === 'preparing';
  }
  // The yard is drawn from its art bundle; without it the painting is shown instead. The renderer is published (and
  // frames drawn) only once the scene exists. False if the art is missing or the view was disposed meanwhile.
  async build(renderer: THREE.WebGLRenderer) {
    let art;
    try { art = await loadSpaceArt(THREE, renderer); }
    catch (error) { console.warn("The yard's art could not be loaded; showing the painting.", error); return false; }
    this.art = art;
    if (this.disposed) return false;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2('#d3d3bf', FOG_DENSITY);
    this.camera = new THREE.PerspectiveCamera(MAX_VERTICAL_FOV, 1, .1, 4000); this.camera.rotation.order = 'YXZ';
    this.sky = new SkyDome(THREE, this.skyConfig);
    this.yard = buildScene(THREE, {space: this.space, dressing: this.dressing, art, cloudUniforms: this.sky.cloudMaterial.uniforms,
      treehouse:this.treehouse && this.oakFailure !== 'exterior'});
    this.scene.add(this.yard.group);
    this.treehouse = !!this.yard.parts.treehouse;
    if (!this.treehouse && this.state.surface) this.state = pose(this.arrival);
    if (this.state.place === 'cabin' && this.interior) {
      await this.prefetchInteriorArt(renderer);
      if (this.state.floor === 1 && !this.interiorArtFailed) await this.prefetchExplorerAtlas(renderer);
      if (this.disposed) return false;
      this.buildInside(renderer);
    }
    this.life = createLife(THREE, {scene: this.scene, yard: this.yard, space: this.space, dressing: this.dressing, art, layout: lifeLayout(this.space, this.dressing)});
    this.scene.add(this.sky.object3d);
    if (this.state.place === 'treehouse') {
      await this.loadOak(renderer);
      if (this.disposed) return false;
      if (!this.oakInside) this.state = pose(this.arrival);
    }
    this.hemisphere = new THREE.HemisphereLight(); this.direct = new THREE.DirectionalLight(); this.scene.add(this.hemisphere, this.direct);
    this.colours = {day: {}, night: {}};
    for (const [time, values] of Object.entries(LIGHT)) for (const [key, value] of Object.entries(values))
      if (typeof value === 'string') this.colours[time][key] = new THREE.Color(value);
    // A context that cannot render to half-float colour cannot run the pass: stay on plain for good, as a slow device would.
    if (!canPaint(renderer.getContext())) { this.meter = createTierMeter({start: 'plain', locked: true}); this.passMode = TIER_PASS.plain; }
    // Locked on plain (?tier=plain, or no half-float targets), the pass would never be drawn.
    if (!this.plainForGood()) { this.pass = this.makePass(renderer); this.setPass(this.passMode); }
    this.renderer = renderer;
    addEventListener('resize', this.resize); this.resize();
    return true;
  }
  // The expanded rooms never join the yard. Re-entering reuses this single scene.
  loadOak(renderer = this.renderer) {
    return this.oakLoading ??= Promise.all([
      import('./oak-rooms.ts'),
      this.interiorArt?.surfaces?.wood ?? loadInteriorSurface(THREE, renderer, 'wood', undefined, {timeoutMs:2500})
        .then(texture => {
          if (this.disposed || this.oakFailed) { texture.dispose(); return null; }
          this.oakWood = texture;
          return texture;
        }, () => null),
    ]).then(([{buildOakRooms, pickOak}, wood]) => {
      if (this.disposed || this.oakFailed || !this.art || !this.sky || !this.life || !this.yard) return;
      if (this.oakFailure === 'rooms') throw new Error('Hall build fixture');
      const start = performance.now();
      this.pickOak = pickOak;
      this.oakInside = buildOakRooms(THREE, {art:this.art ?? undefined, interiorArt:wood ? {surfaces:{wood}} : undefined, bare:this.oakBare});
      this.oakWindows = createOakWindows(THREE, {space:this.space, dressing:this.dressing, inside:this.oakInside, yardScene:this.scene,
        yard:this.yard, life:this.life, sky:this.sky});
      this.oakBuildMs = performance.now() - start;
      this.oakFirstMeshes = this.oakInside.scene.children.filter(o => o instanceof THREE.Mesh).length;
      this.loadOakPrints(renderer);
    }).catch(error => this.dropOak(error));
  }
  // Optional art must never hold the entrance shut. Retry a failed
  // request on the next crossing, never on every frame of the approach.
  loadOakPrints(renderer = this.renderer) {
    const inside = this.oakInside;
    if (!inside || this.oakBare || this.oakFailed || this.disposed || this.oakTreeArt) return;
    const loader = this.loadInteriorSurfaceFn ?? loadInteriorSurface;
    return this.oakPrintRequest ??= import('./oak-portraits.ts')
      .then(({atlas}) => loader(THREE, renderer, 'trees', atlas, {timeoutMs:30000}))
      .then(texture => {
        if (this.disposed || this.oakFailed || this.oakInside !== inside) {
          texture.dispose();
          return;
        }
        this.oakTreeArt = texture;
        inside.setTreeArt(texture);
      }).catch(error => {
        this.oakPrintRequest = null;
        console.warn('The Old Oak prints could not be loaded.', error);
      });
  }
  dropOak(error: unknown) {
    this.oakFailed = true;
    this.oakWindows?.dispose(); this.oakWindows = null;
    this.oakInside?.dispose(); this.oakInside = null;
    this.oakTreeArt?.dispose(); this.oakTreeArt = null;
    this.stopTapWalk();
    if (this.state.place === 'treehouse') {
      this.keys.release();
      this.state = {place:'yard', surface:'landing', position:oakLanding(.62),
        yaw:Math.atan2(OAK_OUT[0],OAK_OUT[1]), pitch:this.state.pitch};
      this.yard?.setOakDoor(0);
    }
    console.warn('The Old Oak door stays shut.', error);
  }
  drawOak(calendar: Calendar, sky: SkyColours, weather: Weather, motionSeconds: number) {
    if (!this.oakInside || !this.oakWindows || !this.hemisphere || !this.direct) return [];
    this.oakInside.setSky(sky);
    const sun=this.oakInside.setLight({calendar,sky,weather,motionSeconds});
    const limit = this.oakFailure === 'windows' ? 0 : this.budget.limit(this.tier);
    // Eyes adapted to the hall or hide see a brighter landscape through the glass.
    // Ease out towards adjoining rooms and restore the shared yard lights
    // even if a pane or the canopy cannot be drawn.
    const [x,y]=this.state.position;
    const h=this.camera.position.y;
    const hall=this.oakInside.visible('02') ? Math.min(10-x,x+6,7-y,y+10,h-4,(12-h)*.7) : 0;
    const hide=this.oakInside.visible('08') ? Math.min(x-16,-3-y,h-4,7-h) : 0;
    const exposure=sun*THREE.MathUtils.clamp(Math.max(hall,hide),0,1);
    const skyLevel=this.hemisphere.intensity, directLevel=this.direct.intensity;
    try {
      this.hemisphere.intensity*=1+1.45*exposure;
      this.direct.intensity*=1+1.21*exposure;
      const ids = this.oakWindows.render(this.renderer, this.camera, this.state, limit);
      this.checkLight(this.oakInside);
      return ids;
    } finally {
      this.hemisphere.intensity=skyLevel;
      this.direct.intensity=directLevel;
    }
  }
  // Indoors renders straight to the MSAA canvas (bypassing PainterlyPass so realistic cabin textures stay crisp and hardware-antialiased),
  // so PainterlyPass only ever runs outdoors and needs no stencil buffer, and live window views are never barred by multisampled FBO extensions.
  targetUnsure(renderer: THREE.WebGLRenderer) { return renderer.extensions.has('WEBGL_multisampled_render_to_texture'); }
  makePass(renderer: THREE.WebGLRenderer) { return new PainterlyPass(THREE, renderer, {stencil: false}); }
  viewsBarred() { return false; }
  // Lazily loads the cabin's realistic texture bundle (public/assets/lakeside-interior-v1/) when approaching the door or starting indoors.
  // Never rejects: a missing or slow bundle warns once and lets the cabin fall back cleanly to the yard's art surfaces.
  prefetchInteriorArt(renderer = this.renderer) {
    if (!this.interior || this.interiorArt || this.interiorArtFailed || this.interiorArtLoading) return this.interiorArtLoading ?? Promise.resolve(this.interiorArt);
    const loader = this.loadInteriorArtFn ?? (typeof Image !== 'undefined' ? loadInteriorArt : null);
    if (!loader) return Promise.resolve(null);
    const promise = Promise.resolve().then(() => loader(THREE, renderer)).then(loaded => {
      if (this.disposed) { loaded?.dispose?.(); return null; }
      this.interiorArt = loaded; this.interiorArtLoading = null;
      return loaded;
    }, error => {
      this.interiorArtFailed = true; this.interiorArtLoading = null;
      console.warn("The cabin's interior textures could not be loaded; using fallback surfaces.", error);
      return null;
    });
    this.interiorArtLoading = promise;
    return promise;
  }
  // Lazily loads the upstairs-only `explorer-atlas` texture when approaching the stairs or starting on floor 1,
  // saving ~461 KB over the wire and ~21 MB VRAM for visitors who stay on the ground floor. Never rejects.
  prefetchExplorerAtlas(renderer = this.renderer) {
    if (!this.interior || this.interiorArtFailed || this.explorerAtlas || this.explorerAtlasFailed || this.explorerAtlasLoading
      || this.interiorArt?.surfaces?.['explorer-atlas']) {
      return this.explorerAtlasLoading ?? Promise.resolve(this.explorerAtlas ?? this.interiorArt?.surfaces?.['explorer-atlas'] ?? null);
    }
    const loader = this.loadInteriorSurfaceFn ?? (typeof Image !== 'undefined' ? loadInteriorSurface : null);
    if (!loader) return Promise.resolve(null);
    const promise = Promise.resolve().then(() => loader(THREE, renderer, 'explorer-atlas')).then(tex => {
      if (this.disposed) { tex?.dispose?.(); return null; }
      this.explorerAtlas = tex; this.explorerAtlasLoading = null;
      if (this.interiorArt?.surfaces) this.interiorArt.surfaces['explorer-atlas'] = tex;
      this.inside?.setExplorerAtlas?.(tex);
      return tex;
    }, error => {
      this.explorerAtlasFailed = true; this.explorerAtlasLoading = null;
      console.warn("The sky room's explorer atlas could not be loaded; using flat parchment surfaces.", error);
      return null;
    });
    this.explorerAtlasLoading = promise;
    return promise;
  }
  // A preloaded atlas belongs to the bundle. Only the separately loaded one needs disposal here.
  get wallArt() { return this.interiorArt?.surfaces?.['wall-art'] ?? this.loadedWallArt; }
  loadWallArt(renderer = this.renderer) {
    if (this.wallArtRequest) return this.wallArtRequest;
    const inside = this.inside;
    if (!inside?.furnished || this.disposed || this.wallArt || !this.interior?.furniture?.some(e => Object.hasOwn(PICTURES, e.id))) return;
    const loader = this.loadInteriorSurfaceFn ?? (typeof Image !== 'undefined' ? loadInteriorSurface : null);
    if (!loader) return;
    const request = Promise.resolve().then(() => loader(THREE, renderer, 'wall-art')).then(tex => {
      if (this.disposed || this.inside !== inside) { tex?.dispose?.(); return; }
      if (!tex) return;
      inside.setWallArt(tex);
      this.loadedWallArt = tex;
    }).catch(error => console.warn('Wall pictures unavailable. Keeping the paper mounts.', error));
    this.wallArtRequest = request;
    return request;
  }
  // The cabin's rooms, built once. A build that throws is logged once and leaves the door shut for good; a visitor
  // remembered indoors is then set down at the arrival pose. A visitor who starts indoors gets every queued room at once.
  buildInside(renderer = this.renderer) {
    if (this.inside || this.insideFailed || !this.interior) return;
    try {
      if (this.explorerAtlas && this.interiorArt?.surfaces && !this.interiorArt.surfaces['explorer-atlas']) {
        this.interiorArt.surfaces['explorer-atlas'] = this.explorerAtlas;
      }
      this.openings = viewOpenings(this.interior, this.space, this.dressing);
      this.inside = buildInterior(THREE, {interior: this.interior, art: required(this.art, 'yard textures'), interiorArt: this.interiorArt, openings: this.openings});
      this.loadWallArt(renderer);
      // Flush the visitor's starting floor (and intentionally both queues if an older remembered pose lacks `floor`).
      if (this.state.place === 'cabin') this.inside.buildRest(this.state.floor);
      this.updateSight();
    }
    catch (error) {
      this.insideFailed = true; console.warn("The cabin's interior could not be built; its door stays shut.", error);
      if (this.state.place === 'cabin') this.state = pose(this.arrival);
    }
  }
  // The views of the yard through the cabin's panes, made once when first wanted. A context without a stencil, or a set-up that
  // throws, leaves every pane flat for good, warned of once (dropViews).
  windowViews() {
    if (this.views || this.viewsFailed || !this.openings || !this.yard || !this.life || !this.sky) return this.views;
    try {
      if (!this.renderer?.getContext().getContextAttributes()?.stencil) throw new Error('The drawing buffer has no stencil.');
      const views = this.views = createWindowViews(THREE, {openings: this.openings, yardScene: this.scene, yard: this.yard, life: this.life, sky: this.sky});
      // What the frame draws through: a draw that throws gives the views up rather than the frame, and reports false so the pass
      // is told of no views this frame.
      this.viewDraw = {get prepared() { return views.prepared; },
        draw: renderer => { try { views.draw(renderer); return true; } catch (error) { if (this.views === views) this.dropViews(error); return false; } }};
    } catch (error) { this.dropViews(error); }
    return this.views;
  }
  dropViews(error: unknown) {
    this.viewsFailed = true; this.views?.dispose(); this.views = null; this.viewDraw = null;
    console.warn("The cabin's windows could not be opened; they stay blank.", error);
  }
  // Indoors, each frame: the casement and the door leaf set as the yard and the passage have them, the openings worth drawing
  // chosen (by the tier's cap and the view budget), their panes marked and their views prepared. Returns the live ids.
  openWindows(camera = this.camera, mappedEye: readonly number[] | null = null) {
    const {inside, door} = this;
    if (!inside || !this.yard || !this.openings || !this.interior) return [];
    const seated = mappedEye ? null : this.seated?.pose;
    const state = mappedEye ? {place:'cabin', floor:1, position:mappedEye.slice(0,2), yaw:-camera.rotation.y, pitch:camera.rotation.x}
      : seated ? {...this.state, position:seated.eye.slice(0,2), yaw:seated.yaw, pitch:seated.pitch} : this.state;
    inside.setCasement(this.yard.cottage.open); inside.setDoor(door);
    if (this.viewsBarred()) {
      if (!this.barredWarned) { this.barredWarned = true; console.warn("The cabin's windows stay blank while the painterly pass is on: this browser draws its multisampled target through WEBGL_multisampled_render_to_texture."); }
      inside.setLive([]); return [];
    }
    const openings = mappedEye ? this.openings.filter(o => o.id === 'sky-room') : this.openings;
    const views = this.windowViews(), ids = views ? liveOpenings(openings, this.interior, {...state, floor:state.floor ?? 0}, {eye: mappedEye ?? seated?.eye ?? indoorEye(this.interior, state, this.space.eyeHeight),
      yaw: state.yaw, pitch: state.pitch, fov: camera.fov * Math.PI / 180, aspect: camera.aspect}, {limit: this.budget.limit(this.tier), doorOpen: door}) : [];
    inside.setLive(ids);
    if (!views) return [];
    try { views.prepare(camera, ids, inside.stencilOf); return ids; }
    catch (error) { this.dropViews(error); inside.setLive([]); return []; }
  }
  // Indoors, one frame: the openings chosen and prepared (openWindows), then the rooms drawn and the yard through each live pane
  // into the same frame, through the pass or straight to the canvas. With `flat` (for the browser checks' comparisons) no pane is
  // live and the shell's flat glass is drawn. Returns the live ids.
  // After the views the rooms' added light (the halos, flames and the fire's glow: inside.overlay) is drawn over them, from the
  // visitor's eye into the same target without clearing it and with the stencil test off, still depth-tested against the rooms;
  // it is drawn so wherever some of it lies over a live pane, and otherwise with the rooms. Through the pass all of it goes into the scene target before the filter: the pass's
  // `views` hook draws the views (and says whether it drew any) and its `over` the added light.
  // The camera's four side frustum planes for this draw, in the interior frame [a, d, z]; null when unavailable.
  viewPlanes(cam: THREE.PerspectiveCamera = this.camera) {
    if (!cam) return null;
    if (this.canvas && 'width' in this.canvas && (this.canvas.width <= 0 || this.canvas.height <= 0)) return null;
    if (this.renderer?.getContext?.()?.isContextLost?.()) return null;
    if (!Number.isFinite(cam.aspect) || cam.aspect <= 0 || !Number.isFinite(cam.fov) || cam.fov <= 0) return null;
    cam.updateMatrixWorld();
    const vp = (this._viewVp ??= new THREE.Matrix4()).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    if (this.inside?.scene) {
      this.inside.scene.updateWorldMatrix(true, false);
      vp.multiply(this.inside.scene.matrixWorld);
    }
    const frustum = (this._viewFrustum ??= new THREE.Frustum()).setFromProjectionMatrix(vp);
    const out = this._viewPlanes ??= [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    for (let i = 0; i < 4; i++) {
      const p = frustum.planes[i], {x, y, z} = p.normal, c = p.constant;
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(c)) return null;
      const row = out[i];
      row[0] = x; row[1] = -z; row[2] = y; row[3] = c;
    }
    return out;
  }
  // Hides queued rooms' furniture that cannot be seen from the visitor's room or whose doorways are out of view; shows everything in the yard, on the stair, or with &hide=0.
  updateSight() {
    if (!this.inside || !this.interior) return;
    const from = this.state.place === 'cabin' && this.hideUnseen !== false && !onStair(this.interior, this.state.position)
      ? roomAt(this.interior, this.state.floor ?? 0, this.state.position)?.id ?? null : null;
    this.inside.showFrom(from, from ? this.viewPlanes() : null);
  }
  drawIndoors({flat = false, camera = this.camera, mappedEye = null, target = null, portal = null, skylight}: IndoorFrame = {}) {
    const {renderer: activeRenderer, inside} = this;
    if (!inside || !activeRenderer) return [];
    if (mappedEye) {
      const planes = this.viewPlanes(camera);
      inside.showFrom('sky-room', planes && portal ? planes.concat(portal) : planes);
    }
    else this.updateSight();
    let ids: string[] = [];
    if (flat) inside.setLive([]); else ids = this.openWindows(camera, mappedEye);
    // (made once; this frame's views, if any, are set on it, and its `over` only when something of the overlay lies over a live pane:
    // each draw into the pass's multisampled target is resolved in full, about a millisecond, so a frame that need not skips it)
    const hook = this.overDraw ??= {views: null, over: null, get prepared() { return this.views ? this.views.prepared : []; },
      draw(renderer) { return this.views ? this.views.draw(renderer) !== false : false; },
      overlay(renderer, eye) {
        const autoClear = renderer.autoClear;
        renderer.state.buffers.stencil.setTest(false); renderer.autoClear = false;
        try { renderer.render(inside.overlay, eye); } finally { renderer.autoClear = autoClear; }
      }};
    // The overlay after the views only when some of it lies over a live pane; otherwise it is drawn with the rooms, as nothing will cover it.
    hook.views = ids.length ? this.viewDraw : null;
    const need = inside.overlayNeed(camera, hook.views ? hook.views.prepared : []);
    inside.overlayWithRooms(need < 2); hook.over = need === 2 ? hook.overlay : null;
    // Indoors bypasses PainterlyPass completely so realistic wood grain, white porcelain, and woven fabrics render crisp and MSAA-clean.
    activeRenderer.setRenderTarget(target);
    activeRenderer.render(inside.scene, camera);
    // Only test outdoor meshes against the carried eye when the mapped
    // roof pane will actually draw the yard.
    if (hook.views && mappedEye && skylight) skylight(mappedEye, () => hook.draw(activeRenderer));
    else hook.draw(activeRenderer);
    hook.over?.(activeRenderer, camera);
    this.checkLight();
    return ids;
  }
  // After each indoor draw of the lit surfaces: three logs a program that fails to compile or link and draws nothing with it,
  // so the affected meshes would vanish. Because distinct sheen finishes compile lazily on first appearance in frustum, every
  // newly seen `interior-light-` program is checked; if any reports `runnable: false`, the rooms fall back to flat light with one warning.
  checkLight(inside: {lit:boolean; scene:THREE.Object3D; fallBack():void} | null = this.inside) {
    if (!inside?.lit) return;
    const renderer = this.renderer;
    const list = renderer?.info?.programs;
    if (!renderer || !list?.length) return;
    const checked = inside === this.oakInside ? this.oakPrograms ??= new WeakSet() : this.checkedLightPrograms ??= new WeakSet();
    for (const p of list) {
      // compileAsync registers a program before Three fills diagnostics
      // on its first draw. A cabin frame can run between the two.
      const failed = 'diagnostics' in p && isRecord(p.diagnostics) && p.diagnostics.runnable === false;
      if (checked.has(p) && !failed) continue;
      if (!String(p.cacheKey).includes('interior-light-')) continue;
      checked.add(p);
      this.lightChecked = true;
      if (failed) {
        // Only what a visitor has found asks for a least light, in any of these places. It goes alone, and the place stays lit.
        if (String(p.cacheKey).includes('-least-')) {
          if (this.mementos) { this.dropMementos(p.diagnostics); return; }
          continue;
        }
        // The mapped cabin, decks and rig share one renderer. Apply a
        // failure only to the materials that actually use this program.
        if (this.aboard) {
          let owned = false;
          inside.scene.traverse(o => {
            if (!(o instanceof THREE.Mesh)) return;
          const props = renderer.properties.get(o.material);
          if (isRecord(props) && props.programs instanceof Map && props.programs.get(p.cacheKey) === p) owned = true;
          });
          if (!owned) continue;
        }
        inside.fallBack();
        console.warn(inside === this.oakInside ? 'The Old Oak rooms will stay evenly lit.'
          : "The cabin's light could not be set up; its rooms stay evenly lit.");
        return;
      }
    }
  }
  // Each frame with the interior on: the rooms' dials from the shared world and the clock (or a check's fixture: `hearth`
  // {fire, embers} and `lamps`, a level 0–1 per room), the doorway warmed by the hall's lamp, and indoors the rooms and the fire
  // given them. Working the dials out is not to throw: if it does, once, it is warned of and given up, the rooms keeping their last light.
  lightRooms({snapshot, now, study, calendar, weather, sky, motionSeconds, indoors, fixture}: Omit<LifeSample, 'motion' | 'snapshot'> & {snapshot: ViewSnapshot; calendar: Calendar; weather: Weather; sky: SkyColours; motionSeconds: number; indoors:boolean}) {
    if (this.dialsFailed || !this.interior || !this.yard) return;
    let dials;
    try {
      const I = this.interior;
      const pose = cottagePose({fixture, study, snapshot, now, motion: this.motion});
      dials = interiorDials({interior: I, calendar, weather, sky, cottage: snapshot.world.cottage, pose, now, seconds: motionSeconds, motion: this.motion, study: study ?? undefined});
      if (fixture?.hearth) dials = {...dials, fire: clamp01(fixture.hearth.fire) * DIALS.fire, flame: clamp01(fixture.hearth.fire), embers: clamp01(fixture.hearth.embers)};
      if (Array.isArray(fixture?.lamps)) {
        const {lamps} = fixture;
        const levels = I.rooms.map((_, i) => clamp01(lamps[i]));
        dials = {...dials, lamps: levels.map(v => v * DIALS.lamp), doorway: levels[I.rooms.findIndex(r => r.id === 'hall')]};
      }
    } catch (error) {
      this.dialsFailed = true; console.warn("The cabin's light could not be worked out; its rooms keep their last light.", error); return;
    }
    this.dials = dials;
    this.yard.setDoorway(dials.doorway);
    if (!indoors || !this.inside) return;
    this.inside.setLight(dials);
    this.inside.setFire({fire: dials.fire / DIALS.fire, embers: dials.embers, seconds: motionSeconds, motion: this.motion});
  }
  // A check's fixture as this frame uses it (null without ?check): one that sets the rooms' lamps and not the cottage's pose gives the
  // yard's cottage windows the living room's and the study's levels too (its casement as the world has it), so a capture with those
  // lamps out shows no window glow lying on the grass outside them.
  checkFixture({snapshot, now, study}: Pick<LifeSample,'snapshot'|'now'|'study'>) {
    const fixture = this.check ? this.fixture : null, I = this.interior;
    if (!I || !Array.isArray(fixture?.lamps) || fixture.cottagePose) return fixture;
    const {lamps} = fixture;
    const level = (id: string) => clamp01(lamps[I.rooms.findIndex(r => r.id === id)]), open = cottagePose({fixture: null, study, snapshot, now, motion: this.motion})?.open ?? 0;
    return {...fixture, cottagePose: {main: level('living'), second: level('study'), open}};
  }
  // The ids of the openings drawn live in the last frame.
  get liveViews() { return [...this.live]; }
  // The blueprint the visitor walks by: the furnished one; without the pieces passed over (and what is set on them) when some could not be
  // drawn; or, once the furniture's build has failed, the bare one (the chimney breasts alone). A blueprint that never had furniture is
  // walked as it is. Place memory and the passage keep the furnished blueprint.
  get walkPlan() {
    const I = this.interior, inside = this.inside;
    if (!inside || !Array.isArray(I?.furniture) || !I.furniture.length) return I;
    if (!inside.furnished) return this.bareWalk ??= bareInterior(I);
    const skipped = inside.skipped;
    if (!skipped?.length) return I;
    // (the builder replaces its skipped list only when a queued room's build adds to it)
    if (this.partWalkOf !== skipped) { this.partWalk = withoutPieces(I, skipped); this.partWalkOf = skipped; }
    return this.partWalk;
  }
  // Whether the room the visitor is in has its furniture built and drawn.
  get furnished() {
    if (!this.inside?.furnished || !this.interior || this.state.place !== 'cabin') return false;
    const r = roomAt(this.interior, this.state.floor ?? 0, this.state.position);
    return !!r && (this.inside.furnishedRooms?.includes(r.id) ?? false);
  }
  get pictureTitles() {
    if (!this.interior?.furniture || !this.wallArt || this.state.place !== 'cabin') return [];
    const room = roomAt(this.interior, this.state.floor ?? 0, this.state.position);
    const skipped = this.skippedPieces;
    if (room && this.pictureCache?.room === room && this.pictureCache.skipped === skipped) return this.pictureCache.titles;
    if (!room || !this.furnished) return [];
    const titles = this.interior.furniture.flatMap(e => e.room === room.id && hasKey(PICTURES, e.id) && !skipped.includes(e.id) ? [PICTURES[e.id].title] : []);
    this.pictureCache = {room, skipped, titles};
    return titles;
  }
  // Ids of any furniture pieces skipped during build so accessible descriptions omit undrawn pieces.
  get skippedPieces() { return this.inside?.skipped ?? []; }
  get oakDescription() { return oakWords(this); }
  get room() { return this.interior && this.state.place === 'cabin' ? roomAt(this.interior, this.state.floor ?? 0, this.state.position)?.name ?? null : null; }
  // What is lit in the room the visitor is in: {room (its name), lamp (its level above LAMP_SEEN of full), fire ('burning', 'embers' or 'cold' in
  // the living room, null elsewhere)}; null in the yard, without the interior, or before the rooms' light was first worked out.
  get lit() {
    const I = this.interior, r = I && this.state.place === 'cabin' && this.dials ? roomAt(I, this.state.floor ?? 0, this.state.position) : null;
    if (!r || !I || !this.dials) return null;
    const {lamps, flame, embers} = this.dials, lamp = lamps[I.rooms.indexOf(r)] / DIALS.lamp > LAMP_SEEN;
    return {room: r.name, lamp, fire: r.id !== 'living' ? null : flame > FIRE_SEEN ? 'burning' : embers > EMBERS_SEEN ? 'embers' : 'cold'};
  }
  get birdActive() { return this.life?.status.bird === 'active'; }
  get cottageActive() { return this.life?.status.cottage === 'active'; }
  get coincidenceActive() { return this.life?.status.ripples === 'active'; }
  setPass(mode: string) {
    if (!hasKey(PASS_SCALE, mode)) throw new Error(`Unknown painterly pass mode ${mode}`);
    // Locked on plain the pass is gone for good (or never made); the view stays drawn straight to the canvas.
    if (this.plainForGood() && !this.pass) return;
    this.passMode = mode;
    if (PASS_SCALE[mode]) this.pass?.setScale(PASS_SCALE[mode]);
  }
  plainForGood() { return this.meter.locked && this.meter.tier === 'plain'; }
  // Locked on plain the pass is never drawn again, so its render targets are given back to the GPU.
  releasePass() {
    if (!this.plainForGood() || !this.pass) return;
    this.pass.dispose(); this.pass = null;
  }
  panBy() {} // Dragging pans only the 2D painting; here it looks (lookBy).
  get aboard() { return !!(this.shipPreview || this.openingShip); }
  get shipStage() { return this.openingShip?.stage ?? (this.shipPreview?'aboard':'moored'); }
  get bottleGroup() {
    return this.inside?.scene?.children.find(m=>m.userData.celestial && m.userData.pieces?.has('sky-pedestal'));
  }
  // A merged mesh may contain both the pedestal and a different instrument.
  // Inspect the actual triangle, not just its material or bounding box.
  bottleHit(group: THREE.Object3D | undefined,screen: {x:number;y:number}) {
    if (!this.inside || !group) return null;
    const ray=new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(screen.x, screen.y),this.camera);
    ray.near=this.camera.near; ray.far=2;
    const hit=ray.intersectObjects(this.inside.scene.children).find(({object})=>{
      if(!('isMesh' in object && object.isMesh) || ['grounding','lamp-light','fire-light'].includes(object.name)) return false;
      for(let m: THREE.Object3D | null=object;m;m=m.parent) if(!m.visible) return false;
      return true;
    });
    const index = hit?.face?.a;
    if(!hit || index === undefined || hit.object.parent!==group || !group.userData.pieces.get('sky-ship-bottle')?.some((r: {mesh:string; first:number; count:number})=>
      r.mesh===hit.object.name && index>=r.first && index<r.first+r.count)) return null;
    return {distance:hit.distance,glass:hit.object.name==='furniture-glass'};
  }
  /** Where the ship's bottle is looked at, from near enough to board. */
  get bottleAt() {
    if(!this.interior?.furniture || !this.shipEnabled || this.aboard || !this.shown || this.disposed || this.failed || this.passage?.busy ||
       this.openingScope || this.observing || this.state.place!=='cabin' || this.state.floor!==1 || !this.furnished ||
       roomAt(this.interior,1,this.state.position)?.id!=='sky-room') return null;
    const stand=this.interior.furniture.find(p=>p.id==='sky-pedestal'), [a,d]=this.state.position;
    const group=this.bottleGroup;
    return group?.visible && stand?.at && Math.hypot(a-stand.at[0],d-stand.at[1])<=1.35 ? toThree(group.userData.celestial.knot) : null;
  }
  get canPreviewShip() {
    const at=this.bottleAt, group=this.bottleGroup, [a,d]=this.state.position;
    if(!at || !group) return false;
    // A restored pose can be offered to the controls before the camera
    // has drawn that pose. Do not cache a ray from the previous frame.
    const eye=this.camera.position;
    if(Math.abs(eye.x-a)>.001 || Math.abs(eye.z+d)>.001 ||
       Math.abs(this.camera.rotation.y+this.state.yaw)>.001 ||
       Math.abs(this.camera.rotation.x-this.state.pitch)>.001) return false;
    const key=[a,d,this.state.yaw,this.state.pitch,this.camera.aspect,this.camera.fov].join('/');
    if(this.bottleCheck?.key===key && this.bottleCheck.group===group &&
       (this.bottleCheck.hit || performance.now()-this.bottleCheck.time<250)) return !!this.bottleCheck.hit;
    this.camera.updateMatrixWorld();
    group.updateWorldMatrix(true,true);
    const target=new THREE.Vector3(...at).project(this.camera);
    const hit=Math.abs(target.x)<.97 && Math.abs(target.y)<.97 && Math.abs(target.z)<1 ? this.bottleHit(group,target) : null;
    this.bottleCheck={group,key,hit,time:performance.now()};
    return !!hit;
  }
  tapBottle(x: number,y: number) {
    if(!this.canPreviewShip) return false;
    if (!('getBoundingClientRect' in this.canvas)) return false;
    const r=this.canvas.getBoundingClientRect();
    if(!this.bottleHit(this.bottleGroup,{x:2*(x-r.left)/r.width-1,y:1-2*(y-r.top)/r.height})) return false;
    this.previewShip();
    return true;
  }
  previewShip(saved: ViewPose | null=null) { return boardShip(this,saved); }
  leaveShip(error?: unknown) { leaveShip(this,error); }
  finishShip(error?: unknown) { finishShip(this,error); }
  /** Whether the captain's chess set is aboard. */
  get hasChess() { return this.shipEnabled && chessSwitch(); }
  // The captain's chess set. 'preparing' from the press on the box until the first frame of the way in, and null while it is shut.
  get chessStage() { return this.chess?.stage ?? (this.openingChess ? 'preparing' : null); }
  loadChess() { return import('./chess-visit.ts'); }
  openChess() { return openChess(this); }
  chessFailed(error: unknown, reason = 'The chess set won\'t open just now.') { this.chessError = true; this.chessReason = reason; console.warn('The chess set is unavailable.', error); }
  // Escape steps back from whatever is open or held there first.
  foldChess() { if (this.chess?.stage !== 'inside' || !this.chess.world?.back()) this.leaveChess(); }
  leaveChess(error?: unknown) { this.openingChess = null; this.chess?.leave(error); }
  // At once, the game saved: the ship or the whole view is going.
  closeChess() { const {chess} = this; this.openingChess = this.chess = null; chess?.dispose(); }
  // If the chess set fails, the ship is drawn after all.
  drawAboard(frame: ShipFrame) { this.chess?.draw(frame); return this.chess?.covers ? [] : drawShip(this,{...frame, ...this.chess?.cabin}); }
  get canObserve() {
    if (this.aboard) return false;
    if (!this.shown || this.disposed || this.scopeFailed || this.passage?.busy || this.state.floor !== 1 ||
        this.state.place !== 'cabin' || !this.interior || roomAt(this.interior, 1, this.state.position)?.id !== 'sky-room' || !this.furnished || this.skippedPieces.includes('telescope')) return false;
    const scope = this.interior.furniture?.find(p => p.id === 'telescope');
    const [x, y] = this.state.position;
    return !!scope?.at && Math.hypot(x - scope.at[0], y - scope.at[1]) <= TELESCOPE.reach;
  }
  clearMotion() {
    this.stopTapWalk(); this.keys.release(); this.cancelGesture?.();
    this.look = [0, 0]; this.looked = false; this.glideFrom = null;
  }
  async observe() {
    if (!this.canObserve || this.observing || this.openingScope) return;
    this.clearMotion();
    const request = this.openingScope = {};
    try {
      if (!this.scope) {
        const {Telescope} = await import('./telescope.ts');
        if (request !== this.openingScope || !this.canObserve) return;
        this.scope = new Telescope(required(this.interior, 'cabin'), required(this.openings?.find(o => o.id === 'sky-room'), 'sky room pane'), required(this.sky, 'sky'));
      }
      this.scope.aim = this.scope.mount.axis;
      this.observing = true;
      this.clearMotion();
    } catch (error) {
      if (this.openingScope === request) this.scopeFailure(error);
    } finally {
      if (this.openingScope === request) this.openingScope = null;
    }
  }
  stepBack() {
    if (!this.openingScope && !this.observing) return;
    this.observing = false; this.openingScope = null;
    this.clearMotion();
    this.meter.frame(performance.now(), {indoors: true, hold: true});
    this.budget.frame(performance.now(), {indoors: true, live: 0});
  }
  scopeFailure(error: unknown) {
    this.stepBack();
    this.scopeFailed = true;
    this.scope?.dispose(); this.scope = null;
    console.warn('The telescope is unavailable.', error);
  }
  // ——— The jigsaw at the study desk ———

  // Nothing of it is asked for until the visitor steps into the study.
  loadDesk() {
    return this.deskRequest ??= import('../../shared/lakeside-puzzles.ts').then(desk => { this.desk = desk; },
      error => console.warn('The study desk stays an ordinary desk.', error));
  }
  get keepsPuzzles() {
    if (this.keptPuzzles === undefined) try { this.keptPuzzles = !!this.storage?.getItem(PUZZLE_KEY); } catch { this.keptPuzzles = false; }
    return this.keptPuzzles;
  }
  // Each step until it is all there. A new visitor's boxes come when they walk in. Whatever someone has left on the desk or hung on the
  // wall comes quietly once they are in the cabin and it is built, so that it can be seen from the hall. The rest of the lids wait for the study.
  tendDesk() {
    if (!this.puzzles || this.deskReady || this.deskFailed) return;
    const {inside, inStudy} = this;
    if (!inside?.furnished || !this.interior?.furniture?.some(p => p.id === 'desk') || this.skippedPieces.includes('desk')) return;
    if (inStudy && !this.deskRequest) this.loadDesk();
    if (inside.pending.length) return;
    if (inStudy || this.state.place === 'cabin' && this.keepsPuzzles) this.layingDesk ??= this.layDesk();
    if (inStudy && this.studyDesk) { this.deskReady = true; this.studyDesk.printLids(); }
  }
  async layDesk() {
    const {inside} = this;
    try {
      const [{StudyDesk}, {JigsawMemory}] = await Promise.all([import('./jigsaw/desk.ts'), import('./jigsaw/memory.ts'), this.loadDesk()]);
      if (this.disposed || this.failed || !inside || this.inside !== inside || !this.desk) return;
      this.studyDesk = new StudyDesk(inside, {puzzles: this.desk.available(), memory: this.keepMemory(JigsawMemory), onFailure: error => this.deskFailure(error),
        size: this.canvas && 'width' in this.canvas && Math.min(this.canvas.width, this.canvas.height) > PHONE_CANVAS ? 2048 : 1024});
      if (this.jigsawTable?.onTable) this.tellDesk(); else await this.studyDesk.lay();   // they may already be sitting at it
    } catch (error) { this.deskFailure(error); }
  }
  // Shared by the room and the table, since it holds whatever the browser would not store.
  keepMemory(JigsawMemory: typeof import('./jigsaw/memory.ts').JigsawMemory) { return this.puzzleMemory ??= new JigsawMemory({storage: this.storage, ids: required(this.desk, 'puzzle collection').PUZZLES.map(p => p.id)}); }
  // Lays out in the room what is on the flat table. Returns where on the wall a finished picture has just been hung, or null.
  tellDesk() {
    if (!this.studyDesk) return null;
    try {
      const table = this.jigsawTable?.onTable;
      if (!table) return null;
      this.studyDesk.show(table);
      return table.whole ? this.studyDesk.hang(table.id, table.image) : null;
    } catch (error) { this.deskFailure(error); return null; }
  }
  // The desk is then an ordinary one, though it can still be sat at.
  deskFailure(error: unknown) {
    if (this.deskFailed || this.disposed) return;
    this.deskFailed = true;
    console.warn('The puzzles are not shown in the study.', error);
    try { this.studyDesk?.dispose(); } catch { /* it is out of the way */ }
    this.studyDesk = null;
  }
  get inStudy() { return this.state.place === 'cabin' && this.state.floor === 0 && !!this.interior && roomAt(this.interior, 0, this.state.position)?.id === 'study'; }
  // null while they are on their feet, then 'arriving', 'table' (the flat table covers the room) and 'leaving'.
  get sitting() { return this.seat?.leaving ? 'leaving' : this.seated?.phase === 'table' ? 'table' : this.seat || this.openingJigsaw ? 'arriving' : null; }
  // For the description: what is drawn of the visitor's own puzzles where they are, and whether the table covers it all.
  get puzzlesShown() { return {boxes: 0, unfinished: null, hung: [], ...(this.inStudy && this.studyDesk?.shown), atTable: this.sitting === 'table'}; }
  get canSit() {
    if (!this.puzzles || !this.desk || this.jigsawFailed || !this.shown || this.failed || this.disposed || this.sitting || this.aboard || this.passage?.busy ||
        !this.inStudy || !this.furnished || this.skippedPieces.includes('desk')) return false;
    const desk = this.interior?.furniture?.find(p => p.id === 'desk');
    const bounds = desk && footprint(desk);
    if (!bounds) return false;
    // From the edge where the chair stands.
    const {a: [a0, a1], d: [, d1]} = bounds, [a, d] = this.state.position;
    return Math.hypot(a - Math.min(Math.max(a, a0), a1), d - d1) <= this.desk.DESK_REACH;
  }
  loadJigsaw() { return Promise.all([import('./jigsaw/index.ts'), import('./jigsaw/memory.ts')]); }
  // One table for the whole visit.
  makeJigsaw([{JigsawTable, tableLight}, {JigsawMemory}]: Awaited<ReturnType<SpaceView['loadJigsaw']>>) {
    const study = required(this.interior, 'study').rooms.findIndex(r => r.id === 'study');
    // A room that could not be lit, or no longer can, is as light at every hour, and so is the table.
    this.lightOnTable = () => tableLight(this.inside?.lit === false ? null : this.dials, study);
    return new JigsawTable({root: required(document.querySelector<HTMLElement>('#puzzle-table'), 'puzzle table'), memory: this.keepMemory(JigsawMemory), puzzles: required(this.desk, 'puzzle collection').PUZZLES,
      cue: name => { try { this.puzzleCue?.(name); } catch { /* the puzzle goes on without it */ } },
      onHang: () => this.stand(), onLeave: error => error ? this.jigsawFailure(error) : this.stand()});
  }
  // At the desk it holds at once, whatever is under way.
  setMotion(motion: boolean) {
    this.motion = motion;
    this.frozenMotion = motion ? null : this.lastMotion;
    this.frozenCelestial = motion ? null : this.lastCelestial;
    this.seat?.settle(!motion, performance.now());
    if (this.jigsawTable) this.jigsawTable.reducedMotion = !motion;
  }
  // The walking pose is not touched, so getting up is only a matter of looking from it again.
  async sit() {
    if (!this.canSit) return;
    this.clearMotion(); this.hung = null;
    const request: {settled?: () => void} = this.openingJigsaw = {};
    try {
      const loading = this.loadJigsaw();
      loading.catch(() => {});   // it is waited for below, unless they have left by then
      const {Seat} = await import('./jigsaw/seat.ts');
      if (request !== this.openingJigsaw) return;
      this.seat = new Seat({reducedMotion: !this.motion, ready: false});
      this.seat.start(this.standingPose, performance.now());
      const code = await loading;
      // Painting the pieces can take a third of a second on a phone, so it waits for the camera to be still. If they have left,
      // or left and come back, nobody answers this or the next line stops it.
      if (this.seated?.phase !== 'resting') await new Promise<void>(done => { request.settled = done; });
      if (request !== this.openingJigsaw) return;
      const table = this.jigsawTable ??= this.makeJigsaw(code);
      table.reducedMotion = !this.motion;
      // It is laid out unseen, and nothing on it can be pressed or focused until it is all there.
      table.root.style.opacity = '0'; table.shut();
      const there = await table.begin({whole: true, waiting: text => { this.jigsawWaiting = text; }});
      if (request !== this.openingJigsaw || !there) return;
      this.tellDesk();   // another tab may have moved it on
      this.seat.open(performance.now());
    } catch (error) {
      if (request === this.openingJigsaw) this.jigsawFailure(error);
    }
  }
  // Back the way they came, by way of the wall if the picture is finished. Whatever was still loading opens nothing.
  stand() {
    if (!this.sitting || this.sitting === 'leaving') return;
    if (!this.seat) { this.unseat(); return; }
    const table = this.jigsawTable;
    let wait = 0, wall = null;
    this.openingJigsaw = null; this.jigsawWaiting = '';
    this.clearMotion();
    if (table) {
      table.shut();
      try { if (this.seated?.blend) { this.hung = table.whole; table.putDown(); wall = this.tellDesk(); wait = table.withdraw(); } else table.close(); } catch (error) { this.jigsawFailure(error); return; }
    }
    this.seat.leave(performance.now(), wait, wall);
  }
  // On to the table, or to their feet.
  skipSeat() { this.seat?.skip(performance.now()); }
  // On their feet at once, the pieces saved.
  unseat() {
    const was = !!this.sitting;
    this.openingJigsaw = this.seat = this.seated = null; this.jigsawWaiting = '';
    this.dropGhost();
    this.putAway('close');
    if (!was) return;
    this.clearMotion();
    this.setFov(verticalFov(this.camera.aspect));
  }
  // Whatever goes wrong in it, the table does not stay over the page, and one that can't be put down is still put away.
  putAway(how: 'close' | 'dispose') {
    const table = this.jigsawTable;
    if (!table) return;
    for (const step of [() => { table.putDown(); this.tellDesk(); }, () => table[how]()]) try { step(); } catch (error) { console.warn('The puzzle table could not be put away.', error); table.root.hidden = true; }
  }
  jigsawFailure(error: unknown) {
    if (this.jigsawFailed) return;
    this.jigsawFailed = true;
    console.warn('The puzzle is unavailable.', error);
    this.putAway('dispose'); this.jigsawTable = null;
    this.stand();
  }
  get standingPose() { return {eye: indoorEye(required(this.interior, 'seat'), this.state, this.space.eyeHeight), yaw: this.state.yaw, pitch: this.state.pitch, fov: verticalFov(this.camera.aspect)}; }
  setFov(fov: number) { if (this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); } }
  // Where the visitor's eye is this frame, with the flat table shown over the room as far as it has come. Null on their feet.
  seatFrame(now: number) {
    if (!this.seat) return null;
    this.seat.from = this.standingPose;   // the window may have changed shape since they sat down
    const seated = this.seated = this.seat.frame(now, this.camera.aspect), {jigsawTable: table, seat: {leaving}} = this;
    if (seated.phase === 'standing') { this.unseat(); return null; }
    if (seated.ghost !== undefined) {
      // Drawn once more, for keepGhost() to copy, before the room is seen from where they stood.
      if (!this.ghost) { this.ghost = {node: null}; seated.pose = seated.left; }
      else if (this.ghost.node) this.ghost.node.style.opacity = String(seated.ghost);
    }
    this.setFov(seated.pose.fov);
    if (seated.phase !== 'sitting') this.openingJigsaw?.settled?.();
    if (!table) return seated;
    const opacity = seated.blend === 1 ? '' : String(seated.blend);
    if (table.root.style.opacity !== opacity) table.root.style.opacity = opacity;
    if (leaving) { if (!seated.blend && !table.root.hidden) table.close(); }
    else if (seated.phase === 'table') {
      table.approach();
      if (table.arrived && table.root.inert) table.wake();
    }
    return seated;
  }
  // Copies what has just been drawn and lays it over the room, to fade. Without a copy the view simply changes.
  keepGhost() {
    const {canvas, ghost} = this;
    if (!ghost || !('width' in canvas)) return;
    ghost.tried = true;
    try {
      const node = Object.assign(document.createElement('canvas'), {width: canvas.width, height: canvas.height});
      node.setAttribute('aria-hidden', 'true'); node.style.opacity = '1';
      required(node.getContext('2d', {alpha: false}), 'transition canvas').drawImage(canvas, 0, 0);
      canvas.after(node); ghost.node = node;
    } catch { /* there is no fade */ }
  }
  dropGhost() {
    const node = this.ghost?.node;
    this.ghost = null;
    if (node) { node.remove(); node.width = node.height = 0; }
  }
  // For whoever owns the frame loop, once a frame. It costs nothing while nothing on the table changes. The light is the room's own,
  // so a private light study and a paused view hold here as they do there.
  drawTable() {
    this.chess?.refresh();
    if (!this.seat || !this.jigsawTable) return;
    try { this.jigsawTable.render(this.lightOnTable()); } catch (error) { this.jigsawFailure(error); }
  }
  // Grab-style: dragging right turns the view left, dragging down tilts it up.
  lookBy(dx: number, dy: number) {
    if (!this.shown) return; // a drag before the view is shown is dropped
    if (this.openingScope || this.openingShip || this.sitting || this.chessStage) return;
    if (this.observing && this.scope) {
      const scale = this.scope.dragScale;
      this.scope.move(-dx * scale, dy * scale);
      return;
    }
    this.look[0] -= dx * LOOK_PER_PIXEL; this.look[1] += dy * LOOK_PER_PIXEL;
    this.looked = true; this.glideFrom = null;
  }
  get awayFromArrival() {
    const a = this.arrival, s = this.state;
    return s.place !== 'yard' || Math.hypot(s.position[0] - a.position[0], s.position[1] - a.position[1]) > .035
      || Math.abs(Math.sin((s.yaw - a.yaw) / 2)) > .009 || Math.abs(s.pitch - a.pitch) > .018;
  }
  stopTapWalk() { this.route = this.turning = null; this.shipPreview?.nav.cancel(); }
  readTree(x?: number, y?: number) {
    if (!this.shown || this.state.place !== 'treehouse' || !this.oakTreeArt || !this.oakInside ||
        this.aboard || this.observing || this.openingScope || this.passage?.busy) return null;
    if (x === undefined || y === undefined) {
      if (!('getBoundingClientRect' in this.canvas)) return null;
    const rect = this.canvas.getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
    }
    const target = pickDestination(this, x, y);
    if (!target?.portrait) return null;
    this.keys.release();
    return {...target, image: this.oakTreeArt.image};
  }
  walkToScreen(x: number, y: number) {
    if (this.chessStage) return false;
    if (this.shipPreview && !this.openingShip) return !!this.passage?.busy || this.shipPreview.pick(x,y);
    if (!this.shown || this.aboard || this.observing || this.openingScope || this.sitting || this.passage?.busy) return false;
    this.glideFrom = this.turning = null;
    // A thing on furniture is walked to by the place it is reached from. A tap on any other goes through to the floor under it.
    let thing: ReturnType<typeof pickDestination> = null;
    this.tellMementos(visit => {
      const ray = screenRay(this, x, y);
      if (ray) thing = visit.tapped(ray.ray, () => solidHit(this, ray)?.distance ?? Infinity);
    });
    this.route = tapRoute(this, thing ?? pickDestination(this, x, y));
    return !!this.route;
  }
  // The visitor on the far side of a fade. The ship is left as by any other way, and what comes after it is seen in the same frame.
  arriveAt(move: ViewPose) {
    this.stopTapWalk(); this.glideFrom = null;
    if (move.place === 'ship') {
      if (!this.shipPreview) return;   // it has failed meanwhile, and left them in the Sky Room
      const {surface, position, yaw, pitch} = move;
      this.shipPreview.pose = {surface: required(surface, 'deck'), position: [...position], yaw, pitch};
      this.state = {place: 'ship', ...this.shipPreview.pose, home: this.state.home};
    } else { this.finishShip(); this.state = pose(move); }
    if (move.place === 'treehouse') this.loadOakPrints();
  }
  returnToArrival() {
    this.travel?.cancel();
    if (!this.passage?.busy) this.finishShip();
    this.stepBack();
    this.unseat();
    this.stopTapWalk();
    this.look = [0, 0];
    if (this.passage?.busy) return;
    // Indoors there is no straight way home: fade, then stand at the arrival pose.
    if (this.state.place !== 'yard' || this.state.surface) { this.glideFrom = null; this.passage?.send(pose(this.arrival)); return; }
    // A glide can be stopped partway, so it is taken only where the straight way home is all walkable; otherwise the visitor is set down there.
    if (this.motion && (this.treehouse ? oakGlideClear : glideClear)(this.space, this.state.position, this.arrival.position)) { this.glideFrom = pose(this.state); this.glideStart = performance.now(); }
    else { this.glideFrom = null; this.state = pose(this.arrival); }
  }
  // Before init has loaded the remembered place, the arrival pose must not overwrite it.
  // The first-visit hint, naming the walking keys as printed on this keyboard where the browser can tell.
  async walkHint() { const touch = matchMedia('(pointer: coarse)').matches; return walkWords(this, touch, touch ? '' : await walkHint()); }
  get hasPlaceToSave() { return this.placed && (this.awayFromArrival || !!this.memory.written); }
  flushPlace() {
    if (this.disposed || this.passage?.busy || !this.hasPlaceToSave) return;
    // A transition may only remember its safe cabin endpoint.
    this.memory.flush(this.openingShip ? this.state.home ?? this.state : this.state);
  }
  forgetPlace() { return this.memory.forget(this.placed && this.awayFromArrival ? this.state : null); }
  // Advances the visitor by the real time since the previous frame; the world's clock (paused or studied) plays no part.
  step() {
    const t = performance.now(), dt = this.lastStep === null ? 0 : (t - this.lastStep) / 1000;
    this.lastStep = t;
    this.tendTravel();
    let keys: {forward: number; strafe?: number; turn?: number; tilt?: number; atDoor?: boolean} = this.keys.input(), walking = this.keys.moving(), look: readonly number[] = this.look;
    if (this.turning) {
      const turn = walking || this.looked || !this.atLarge ? null : this.turning(this.state);
      if (turn) { look = turn; walking = true; } else this.turning = null;
    }
    // A fade aboard goes on below, as any other does.
    if (this.aboard && !this.passage?.busy) {
      if(this.shipPreview && !this.openingShip && !this.chessStage) {
        this.shipPreview.step({...keys,look},dt);
        this.state={place:'ship',...this.shipPreview.pose,home:this.state.home};
        this.memory.note(this.state,walking||this.looked||this.shipPreview.nav.walking);
        this.noteStanding();
      }
      this.look = [0,0]; this.looked = false;
      return;
    }
    if (this.observing || this.openingScope) {
      const angle = Math.min(.1, dt) * .18;
      if (this.observing) this.scope?.move((keys.turn ?? 0) * angle, (keys.tilt ?? 0) * angle);
      return;
    }
    if (this.sitting) {
      this.look = [0, 0]; this.looked = false;
      // Someone who sat down soon after the page opened still has the rest of the cabin coming, and their puzzles after it.
      if (this.inside?.pending.length) this.inside.buildNext();
      this.tendDesk();
      return;
    }
    this.tendDesk();
    const looked = this.looked;
    if (this.route?.heading !== undefined && (this.route.oak ? this.oakFailed : this.insideFailed)) this.stopTapWalk();
    if (this.route && !this.passage?.busy) {
      const input = tapInput(this.route, this.state, dt);
      if (input) { keys = input; look = input.look ?? look; walking = true; }
      else this.stopTapWalk();
    }
    this.look = [0, 0]; this.looked = false;
    // While the passage carries the visitor across, walking and looking are ignored and the place is not recorded.
    const crossing = this.passage?.busy ?? false;
    const previous = this.state.position;
    if (walking) this.glideFrom = null;
    // At the doorway the passage still needs forward intent while the walker waits on its side of the sill.
    const movement = {...keys, look};
    if (keys.atDoor) movement.forward = 0;
    if (crossing) { /* held where they are */ }
    else if (this.state.place === 'cabin') this.state = stepIndoors(required(this.walkPlan, 'indoor walk plan'), this.state, movement, dt);
    else if (this.state.place === 'treehouse') this.state = stepRooms({...this.state, surface: required(this.state.surface, 'oak room')}, movement, dt, this.oakInside?.skipped);
    else if (this.glideFrom && this.glideStart !== null) {
      const k = (t - this.glideStart) / (WALK.glideSeconds * 1000);
      this.state = pose(glide(this.glideFrom, this.arrival, k));
      if (k >= 1) this.glideFrom = null;
    } else this.state = pose((this.treehouse ? stepOak : stepWalker)(this.space, this.state, movement, dt));
    if (this.route && !crossing && !keys.atDoor && dt > 0) {
      const [x, y] = this.route.points[0];
      const remaining = Math.hypot(x - this.state.position[0], y - this.state.position[1]);
      const progress = Math.hypot(x - previous[0], y - previous[1]) - remaining;
      // Stop below 1 cm/s toward the waypoint, including a slide along a blocked corner.
      if (progress < .01 * Math.min(dt, WALK.maxStep)) this.stopTapWalk();
    }
    let moved = false;
    if (this.passage) {
      const hadInside = !!this.inside;
      if (this.state.place === 'yard' && !this.inside && !this.insideFailed) {
        const nearCabin = Math.hypot(this.state.position[0] - this.space.cabin.center[0], this.state.position[1] - this.space.cabin.center[1]) <= INTERIOR_PREFETCH_RADIUS;
        const wanted = doorWanted(this.space, this.dressing, this.state);
        if (nearCabin || wanted) this.prefetchInteriorArt();
        if (wanted && !this.interiorArtLoading) this.buildInside();
      }
      if (this.treehouse && this.state.place === 'yard' && this.state.surface) this.loadOak();
      const {door, oakDoor, veil, move} = this.passage.frame(this.state, crossing ? {forward: 0} : keys, t / 1000, {ready: !!this.inside, oakReady:!!this.oakInside});
      if (move) { this.arriveAt(move); moved = true; }
      // (floor 0 flushes on entry; floor 1 drains quietly in background frames and flushes when approaching or climbing the stair)
      if (this.state.place === 'cabin' && this.inside && this.interior) {
        const floor = this.state.floor ?? 0;
        this.inside.buildRest(floor);
        if (floor === 1) this.prefetchExplorerAtlas();
        if (!move) {
          const pos = this.state.position, I = this.interior;
          const stairEnd = floor === 0 ? stairFoot(I) : stairTop(I);
          if (onStair(I, pos) || Math.hypot(pos[0] - stairEnd[0], pos[1] - stairEnd[1]) <= STAIR_FLUSH_RADIUS) {
            this.inside.buildRest(1 - floor);
            this.prefetchExplorerAtlas();
          }
          else this.inside.buildNext();
        }
      } else if (hadInside) this.inside?.buildNext();
      if (this.treehouse) {
        this.yard?.setOakDoor(oakDoor);
        this.oakInside?.setDoor(oakDoor);
      }
      this.door = this.inside ? door : 0; this.yard?.setDoor(this.door);
      if ('style' in this.canvas) this.canvas.style.opacity = String(1 - veil);
    }
    if (!this.passage?.busy) {
      if (this.hasPlaceToSave) this.memory.note(this.state, walking || looked || moved || this.glideFrom !== null);
      this.noteStanding();
    }
  }
  render(snapshot: ViewSnapshot | null, now: number, study: string | null = null) {
    if (!this.renderer || !this.sky || !this.life || !this.yard || this.disposed || this.failed || !snapshot) return;
    // Lost but not yet told (the event is asynchronous): three would compile on a dead context.
    if (this.renderer.getContext().isContextLost()) return;
    if (this.shown) { this.tendLate(); this.step(); }
    const epoch = snapshot.world.epoch, conditions = viewConditions(epoch, now, study), {calendar: c, weather: w} = conditions;
    // A deliberate study selection may choose a new still sky in reduced motion.
    if (study !== this.celestialStudy) { this.frozenCelestial = null; this.celestialStudy = study; }
    if (!this.motion && this.frozenCelestial === null) this.frozenCelestial = c.total;
    const celestialTime = this.motion ? c.total : this.frozenCelestial ?? c.total;
    this.lastCelestial = celestialTime;
    const realSeconds = (now - epoch) / 1000;
    if (!this.motion && this.frozenMotion === null) this.frozenMotion = realSeconds;
    const motionSeconds = this.motion ? realSeconds : this.frozenMotion ?? realSeconds;
    this.lastMotion = motionSeconds;
    this.tellMementos(visit => visit.time(motionSeconds, sunshine(c, w)));
    const cabin=this.state.place==='ship' ? this.state.home ?? this.state : this.state;
    const indoors = cabin.place === 'cabin' && !!this.inside && !!this.interior;
    if (this.state.place === 'treehouse') {
      try { required(this.oakInside, 'oak rooms').update({...this.state, surface: required(this.state.surface, 'oak room')}); }
      catch (error) { this.dropOak(error); }
    }
    // Only now is it known whether this frame has built a room.
    if (this.shown) this.tellMementos(visit => visit.look(this.atLarge ? this.state : null));
    const tree = this.state.place === 'treehouse';
    const eye = tree ? roomEye({...this.state, surface:required(this.state.surface, 'oak room')}, this.space.eyeHeight) : indoors ? indoorEye(required(this.interior, 'cabin'), cabin, this.space.eyeHeight)
      : this.treehouse ? oakEye(this.space, this.state) : eyePosition(this.space, this.state);
    let seated = null;
    try { seated = this.seatFrame(performance.now()); } catch (error) { this.jigsawFailure(error); }
    const from = seated?.pose ?? cabin;
    this.camera.position.set(...toThree(seated?.pose.eye ?? eye));
    this.camera.rotation.y = -from.yaw; this.camera.rotation.x = from.pitch;
    const bodies = skyBodies(c, {seed: this.skyConfig.seed, model: this.skyConfig.celestial, worldMs: celestialTime});
    const clouds = sampleCloudLayers({realSeconds, motionSeconds, weather: w, config: this.skyConfig});
    const {zenith, horizon} = this.sky.update({calendar: c, weather: w, bodies, clouds, cameraPosition: this.camera.position});
    if (this.observing && !this.canObserve) this.stepBack();
    if (this.observing) {
      try {
        this.live = [];
        this.scope?.draw(this.renderer, this.sky, bodies, c, celestialTime);
        return conditions;
      } catch (error) { this.scopeFailure(error); }
    }
    this.yard.setSky({zenith, horizon}); this.inside?.setSky({zenith, horizon});
    const fixture = this.checkFixture({snapshot, now, study});
    if (this.interior) this.lightRooms({snapshot, now, study, calendar: c, weather: w, sky: {zenith, horizon}, motionSeconds, indoors, fixture});
    this.yard.setGarden(fixture && Number.isInteger(fixture.gardenDay) ? fixture.gardenDay : c.day);
    this.applyLight(c, w, bodies, horizon);
    // Indoors the rain falls round the cabin's outside, centred over it at its eaves so the streaks stand above the roof windows
    // too: it is seen through every window and never in a room.
    let rainAt = null;
    if (tree) {
      if (onOakDeck(this.state)) {
        rainAt = this.canopyRain ??= new THREE.Vector3();
        rainAt.set(...toThree(canopyEye(this.space, eye)));
      } else rainAt = this.oakRain ??= new THREE.Vector3(...toThree([...this.space.oak.position, OAK_BASE + 8]));
    } else if (indoors) {
      rainAt = this.rainAt ??= new THREE.Vector3(...toThree([...this.space.cabin.center, cabinFrame(this.space, this.dressing).eave]));
    }
    this.life.update(lifeFrame({snapshot, now, study, motion: this.motion, motionSeconds, realSeconds, camera: this.camera, conditions, fixture, rainAt}));
    // Indoors the rooms are drawn instead of the yard, which (sky, light and life) carries on all the same, and is drawn again
    // through each live pane into the same frame.
    if (!indoors && this.inside) this.updateSight();
    const miniature=indoors && this.shipEnabled ? this.bottleGroup : undefined;
    if(miniature?.visible && !this.shipPreview) {
      const model=miniature.userData.celestial;
      if(this.shipModel!==model || this.shipStudy!==study) {
        this.shipModel=model;
        let saved: unknown = this.shipControls;
        if(!saved) {
          try { saved=JSON.parse(sessionStorage.getItem('a-view:celestial:controls') ?? 'null'); }
          catch { /* Private storage is optional. */ }
        }
        model.setLamp(Number(sternLamp(isRecord(saved) ? saved : null)));
      }
      model.thread(this.motion && this.openingShip ? motionSeconds : 0);
    }
    this.shipStudy=study;
    let previewIds;
    if (this.aboard) {
      try {
        previewIds=this.drawAboard({tier:this.tier, calendar:c, weather:w, motionSeconds, realSeconds, study, stale:!!this.shipStale,
          paused:!!this.shipPaused, motion:this.motion, reducedMotion:!this.motion,
          variant:this.check ? this.shipVariant ?? 'final':'final'});
      } catch(error) { this.finishShip(error); }
    }
    // The flat table covers all of the room, but its light, the sky and everything that is heard go on.
    const ids = this.live = seated?.phase === 'table' ? [] : previewIds ?? (tree ? this.drawOak(c, {zenith,horizon}, w, motionSeconds) : indoors ? this.drawIndoors() : []);
    if (this.ghost && !this.ghost.tried) this.keepGhost();
    resumeVisit(this);
    if (!indoors && !tree) { if (this.passMode === 'off' || !this.pass) this.renderer.render(this.scene, this.camera); else this.pass.render(this.scene, this.camera, {water: true, views: null}); }
    // Frames across the door are not measured. The rooms are far cheaper to draw than the yard, so frames indoors may step the
    // tier down but never lock it: the yard is still measured the first time the visitor is out there.
    // With several openings live the meter is held, and the view budget sheds openings first.
    if (this.shown && !this.passage?.busy) {
      const t = performance.now(), tier = this.meter.tier;
      this.budget.frame(t, {indoors:indoors || tree, live: ids.length});
      const next = this.meter.frame(t, {indoors:indoors || tree, hold: !!seated || !!this.chessStage && this.chessStage !== 'inside' || (indoors || tree) && ids.length > 1});
      if (next !== tier) { this.shipDeckTemplate = null; this.setPass(TIER_PASS[next]); this.releasePass(); }
    }
    return conditions;
  }
  // Hemisphere light from the sky, one directional light from the sun by day and the moon by night, fog in the horizon colour.
  applyLight(calendar: Calendar, weather: Weather, bodies: ReturnType<typeof skyBodies>, horizon: readonly number[]) {
    const {blend: t, sun, hemisphere, direct} = lightLevels(calendar, weather), {day, night} = this.colours, body = sun ? bodies.sun : bodies.moon;
    if (!this.hemisphere || !this.direct) return;
    this.hemisphere.color.lerpColors(night.sky, day.sky, t); this.hemisphere.groundColor.lerpColors(night.ground, day.ground, t);
    this.hemisphere.intensity = hemisphere;
    this.direct.color.copy(sun ? day.sun : night.moon);
    this.direct.intensity = direct * (sun ? 1 : bodies.moon.illumination) * body.opacity;
    this.direct.position.set(...toThree(body.direction)).multiplyScalar(100);
    if (!(this.scene.fog instanceof THREE.FogExp2)) return;
    this.scene.fog.color.setRGB(horizon[0], horizon[1], horizon[2], THREE.SRGBColorSpace);
    this.scene.fog.density = FOG_DENSITY * (1 + weather.rain);
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.explorer = this.travel = null;
    this.finishShip();
    this.stepBack();
    this.unseat();
    this.putAway('dispose'); this.jigsawTable = null;
    this.scope?.dispose(); this.scope = null;
    this.stopTapWalk(); removeEventListener('blur', this.blur); this.keys.dispose(); document.removeEventListener('visibilitychange', this.visibility); removeEventListener('keydown', this.keyCancel);
    this.media.removeEventListener('change', this.motionChanged);
    if ('style' in this.canvas) { this.canvas.removeEventListener('webglcontextlost', this.contextLost); this.canvas.style.opacity = ''; }
    this.releaseScene(this.renderer);
  }
  // Everything init made for the GPU, given back; safe to call again.
  releaseScene(renderer: THREE.WebGLRenderer | null) {
    removeEventListener('resize', this.resize);
    const visit = this.mementos; this.mementos = null;
    try { visit?.dispose(); } catch (error) { console.warn('The things to find could not all be put away.', error); }
    for (const part of ['oakWindows', 'oakInside', 'oakTreeArt', 'oakWood', 'views', 'life', 'studyDesk', 'inside', 'yard', 'loadedWallArt', 'explorerAtlas', 'interiorArt', 'art', 'sky', 'hemisphere', 'direct', 'pass'] as const) { this[part]?.dispose?.(); this[part] = null; }
    this.shipDeckTemplate = null;
    this.wallArtRequest = null; this.pictureCache = null;
    this.interiorArtLoading = null; this.explorerAtlasLoading = null; this.viewDraw = null; this.checkedLightPrograms = null; this.lightChecked = false;
    renderer?.dispose(); this.renderer = null;
  }
}
