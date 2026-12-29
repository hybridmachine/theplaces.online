import {required, hasKey} from '../shared/guards.ts';
import type {ClientSnapshot} from './world-client.ts';

import { clockLabel, viewConditions } from '/shared/world.js';
import { Painting } from './painting.ts';
import { Ambience } from './sound.ts';
import { WorldClient, keepStream } from './world-client.ts';
import { SceneDescriber } from './scene-description.ts';
import { HeldKeys } from './held-keys.ts';
import {cottageDescription} from '/shared/cottage.js';
import {birdDescription} from '/shared/bird.js';
import {FieldNotes} from './field-notes.ts';
import {forgetStoredPlace} from './visit-memory.ts';
import {KeepView} from './keep-view.ts';
import {part} from './page-part.ts';

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => required(document.querySelector<T>(selector),selector);
const studyNames = {dawn:'First light',day:'Afternoon light',dusk:'The last light',night:'Under the night sky',rain:'Passing rain'};
const icons={
 bookmark:'<path d="M6 3h12v18l-6-4-6 4Z"/>',
 book:'<path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1Z"/><path d="M12 5v15"/>',
 map:'<path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2Z"/><path d="M9 4v14m6-12v14"/>',
 bag:'<path d="M5 9h14l1.5 12h-17Z"/><path d="M8.5 12V8a3.5 3.5 0 0 1 7 0v4"/>',
 camera:'<path d="M3 7h5l2-3h4l2 3h5v13H3Z"/><circle cx="12" cy="13" r="4"/>',
 sound:'<path d="m11 4-5 4H3v8h3l5 4Z"/><path d="M15 9c2 2 2 4 0 6m3-9c4 3 4 9 0 12"/>',
 muted:'<path d="m11 4-5 4H3v8h3l5 4Z"/><path d="m16 9 5 6m0-6-5 6"/>',
 pause:'<path d="M8 5v14M16 5v14"/>',play:'<path d="m8 4 12 8-12 8Z"/>',
 expand:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>',check:'<path d="m4 12 5 5L20 6"/>',
 frame:'<path d="M3 5h18v14H3Z"/><path d="m3 16 5-5 4 4 3-3 6 6"/>'
};
function icon(element: HTMLElement,name: string | undefined){if (!name || !hasKey(icons,name)) return; element.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;}
document.querySelectorAll<HTMLElement>('[data-icon]').forEach(element=>icon(element,element.dataset.icon));
icon($('#sound-button .icon'),'muted');
// The 3D view is the default and any failure falls back to the painting; ?space=0 asks for the painting.
type SpaceView = import('./space/space-view.ts').SpaceView;
// The flat renderer has no walking controls. Those capabilities are probed at use sites.
type View = SpaceView | (Painting & Partial<Omit<SpaceView, keyof Painting>>);
let painter: View = new URLSearchParams(location.search).get('space')==='0'?new Painting($('#painting'),$('#life')):await openSpace();
const audio=new Ambience();
const client=new WorldClient({onSnapshot:accept});
const fieldNotes=new FieldNotes({forgetPlace:storage=>painter.forgetPlace?painter.forgetPlace():forgetStoredPlace(storage)});
const keepView=new KeepView({
  getPainter:()=>painter,
  onOpen:()=>{setWalkingHelp(false);gesture=null;painter.clearMotion?.();},
  onDownload:url=>toast('Download started.',url)
});
let snapshot: ClientSnapshot | null=null, pausedSnapshot: ClientSnapshot | null=null;
let pausedAt: number | null=null, study: keyof typeof studyNames | null=null;
let lastRender=0,lastLabels=0,connection='connecting';
let toastTimer: ReturnType<typeof setTimeout>, quietTimer: ReturnType<typeof setTimeout>;
let followed=false;try{followed=localStorage.getItem('a-view:follow:lakeside-cottage')==='true';}catch{}
const now=()=>pausedAt??client.now();
function toast(text: string,imageURL?: string){
  clearTimeout(toastTimer);const target=$('#toast');target.textContent=text;
  if(imageURL){const link=document.createElement('a');link.href=imageURL;link.target='_blank';link.rel='noopener';link.textContent='Open image';target.append(' ',link);}
  target.classList.add('show');
  const hide=()=>{
    if(target.contains(document.activeElement)){toastTimer=setTimeout(hide,1000);return;}
    target.classList.remove('show');target.querySelectorAll('a').forEach(link=>link.tabIndex=-1);
  };
  toastTimer=setTimeout(hide,imageURL?8000:3500);
}
const helpButton = $('#walk-help-button'), walkingInstructions = $('#walking-instructions');
function setWalkingHelp(open: boolean) {
  walkingInstructions.hidden = !open;
  helpButton.setAttribute('aria-expanded', String(open));
  const hintToast = $('#toast');
  if (open && hintToast.textContent === walkingInstructions.textContent) hintToast.classList.remove('show');
}
helpButton.onclick = () => {
  painter.stopTapWalk?.();
  setWalkingHelp(!!walkingInstructions.hidden);
  wake();
};
matchMedia('(pointer:coarse)').addEventListener('change', () => {
  if (painter.shown) refreshWalkingHelp();
});
const shipButton = $('#ship-button'), shipClimb = $('#ship-climb'), shipLocation = $('#ship-location');
const shipGlint=$('#ship-glint');
function syncShip() {
  const preview=painter.shipPreview, chess=painter.chessStage ?? null, active=!!preview && !painter.openingShip && !chess;
  if (chess==='preparing' && $('#ship-actions').contains(document.activeElement)) shipButton.focus({preventScroll:true});
  preview?.controls.sync(preview.pose,active && !painter.passage?.busy && !isDialogOpen());
  shipGlint.hidden=!painter.shipGlint;
  if(!shipGlint.hidden) shipGlint.style.opacity=String(painter.shipGlint);
  const visible = !!(painter.aboard || painter.canPreviewShip);
  const label = painter.openingShip ? (painter.shipStage==='returning'?'Return now':'Cancel') : chess==='preparing' ? 'Cancel' : preview ? 'Return to Sky Room' : 'Step aboard';
  const climb = active && preview.controls.state.mode==='walking' ? preview.climbLabel : '';
  if (shipClimb.hidden !== !climb || shipClimb.textContent !== climb) {
    if (!climb && document.activeElement === shipClimb) shipButton.focus({preventScroll:true});
    shipClimb.hidden = !climb;
    shipClimb.textContent = climb;
  }
  if (painter.aboard) setText('#ship-location',chess==='preparing' ? 'Opening the chess set…' : preview && !painter.openingShip ? preview.name ?? 'The Celestial' : ({preparing:'Preparing the ship…',shrinking:'Through the glass',returning:'Returning…'})[painter.openingShip?.stage ?? 'preparing']);
  if (shipButton.hidden === !visible && shipButton.textContent === label) return;
  if (!visible && document.activeElement === shipButton) helpButton.focus({preventScroll:true});
  shipButton.hidden = !visible;
  shipButton.textContent = label;
  shipLocation.hidden = !painter.aboard;
  if (painter.aboard) {
    setWalkingHelp(false);
    $('#toast').classList.remove('show');
  }
  document.body.classList.toggle('aboard', !!painter.aboard);
  if (visible) wake();
}
// The chess set brings its own code for the page, before it opens.
let chessPage: import('./chess-page.ts').ChessPage | null = null, chessAsked = -Infinity;
const chessKeys = new HeldKeys();
async function readyChess() {
  chessAsked = performance.now();
  const {ChessPage} = await import('./chess-page.ts');
  chessPage ??= new ChessPage({view:()=>painter, dialogOpen:isDialogOpen, cue:name=>audio.chessCue(name)});
}
function syncChess() {
  chessPage?.sync();
  if (painter.chessError) { painter.chessError = false; toast(painter.chessReason ?? ''); }
}
shipButton.onclick = () => {
  // The focus comes to Cancel from the box, and so would the second press of two.
  if (painter.chessStage && performance.now() - chessAsked < PRESSED_TWICE) return;
  setWalkingHelp(false); gesture = null;
  setKeepDisabled(true);
  if (painter.chessStage) painter.leaveChess?.();
  else if (painter.aboard) painter.leaveShip?.();
  else painter.previewShip?.();
  syncShip();
};
shipClimb.onclick = () => {
  gesture = null;
  painter.clearMotion?.();
  if (!painter.passage?.busy) painter.shipPreview?.climb();
};
const scopeButton = $('#scope-button'), eyepiece = $('#eyepiece');
let focusAfterEscape = false;
function syncScope() {
  const active = !!painter.observing, pending = !!painter.openingScope;
  const visible = active || pending || !!painter.canObserve;
  const restoreFocus = !visible && document.activeElement === scopeButton;
  if (visible !== !scopeButton.hidden || active !== !eyepiece.hidden || pending !== scopeButton.classList.contains('loading')) {
    if (active) { setWalkingHelp(false); $('#toast').classList.remove('show'); }
    scopeButton.hidden = !visible;
    scopeButton.classList.toggle('loading', pending);
    scopeButton.textContent = active ? 'Step back' : pending ? 'Cancel' : 'Look through telescope';
    $('#scope-help').hidden = !active;
    if (active) scopeButton.setAttribute('aria-describedby', 'scope-help');
    else scopeButton.removeAttribute('aria-describedby');
    eyepiece.hidden = !active;
    document.body.classList.toggle('observing', active);
    if (restoreFocus) helpButton.focus({preventScroll:true});
    if (painter.scopeFailed) toast('The telescope is unavailable.');
    wake();
  }
  if (active && painter.scope) {
    const size = painter.scope.diameter + 'px';
    if (eyepiece.style.width !== size) eyepiece.style.width = size;
    const hint = painter.scope?.shaded ? 'Sun in view. Lens shaded. Aim away.' : 'Drag or use arrows to aim';
    setText('#scope-help',hint);
  }
  if (focusAfterEscape) {
    focusAfterEscape = false;
    if (visible) scopeButton.focus({preventScroll:true});
  }
}
const seatButton = $('#seat-button'), PRESSED_TWICE = 400;   // ms in which a second tap is taken for part of the first
const PRESSED_ON = 1500;                                     // ms after which Enter or Space is no longer part of a run on Step back
let wasSitting: SpaceView['sitting'] = null, seatPressed = -Infinity, puzzleFailed = false, keyedUp = -Infinity, hurried = -Infinity;
// Where the visitor got up, until they go anywhere. Meanwhile #seat-spot lies where Step back was and takes the presses still
// aimed at it, however many or slow, and nothing of the page is under it. Null otherwise.
let rose: {at: string | undefined} | null = null;
const whereabouts = () => painter.state && [painter.state?.place, painter.state?.floor, painter.state?.position].join();
const adrift = (element: Element | null) => !element || element === document.body || !element.getClientRects().length;
function syncSeat() {
  const sitting = painter.sitting ?? null, arriving = sitting === 'arriving', visible = arriving || !!painter.canSit;
  if (sitting !== wasSitting || visible !== !seatButton.hidden) {
    const risen = wasSitting && !sitting, lost = document.activeElement === seatButton && !visible;
    if (risen) rose = {at: whereabouts()};
    if (sitting && !wasSitting) { setWalkingHelp(false); $('#toast').classList.remove('show'); }
    wasSitting = sitting;
    seatButton.hidden = !visible;
    seatButton.textContent = arriving ? 'Step back' : 'Sit at the desk';
    $('#seat-line').hidden = !arriving;
    document.body.classList.toggle('puzzling', !!sitting);
    // Unless they have already gone on to something else. The painting has no walking help.
    if (!sitting && (lost || risen && adrift(document.activeElement))) (visible ? seatButton : helpButton.hidden ? $('#about-button') : helpButton).focus({preventScroll:true});
    wake();
  }
  if (rose && (sitting || !painter.state || whereabouts() !== rose.at)) rose = null;   // the painting has nowhere to have got up
  document.body.classList.toggle('risen', !!rose);
  $('#seat-spot').hidden = !rose && sitting !== 'leaving';
  document.body.classList.toggle('hung', !!painter.hung);   // it also covers where Hang it on the wall was
  setText('#seat-line', painter.jigsawWaiting ?? '');
  if (!!painter.jigsawFailed !== puzzleFailed) { puzzleFailed = !!painter.jigsawFailed; if (puzzleFailed) toast('The puzzle is unavailable.'); }
}
seatButton.onclick = event => {
  if (event.timeStamp - seatPressed < PRESSED_TWICE) return;
  // Pressed by key, when focus has only just come back to it.
  if (!event.detail && !painter.sitting && event.timeStamp - keyedUp < PRESSED_ON) { keyedUp = event.timeStamp; return; }
  seatPressed = event.timeStamp; gesture = null;
  setKeepDisabled(true);
  if (painter.sitting) painter.stand?.(); else painter.sit?.();
  syncSeat();
};
$('#seat-spot').addEventListener('click', () => {});   // a browser gives a touch to the nearest thing that listens for one, so without this to a button beside the spot
$('#puzzle-table').addEventListener('click', syncSeat);   // after its own Step back, and not a frame later: the second click of a double click may come sooner
function setKeepDisabled(disabled: boolean) {
  if (keepView.button.disabled === disabled) return;
  if (disabled && document.activeElement === keepView.button) {
    (scopeButton.hidden ? $('#follow-button') : scopeButton).focus({preventScroll:true});
  }
  keepView.button.disabled = disabled;
}
scopeButton.onclick = () => {
  setWalkingHelp(false); gesture = null;
  setKeepDisabled(true); // Wait for the canvas and mask to change together.
  $('#toast').classList.remove('show');
  if (painter.observing || painter.openingScope) painter.stepBack?.();
  else painter.observe?.();
  // Only the loading prompt can change before the canvas is redrawn.
  // Both the mask and its description follow the next rendered frame.
  if (painter.openingScope) syncScope();
};
const panels = {view: () => painter, toast: (text: string) => toast(text), open: (id: string) => { painter.clearMotion?.(); openPanel(id); }};
const syncBag = part(() => painter.mementos, () => import('./bag-page.ts'), ({BagPage}) => new BagPage({...panels, cue: name => audio.mementoCue(name), wake}));
const syncMap = part(() => painter.explorer, () => import('./map-button.ts'), ({MapButton}) => new MapButton(panels));
// A touch presses whatever is under it when it is lifted. One that began at the desk presses only the button it began on,
// never what has come there since, however late it is.
let pressed: {on: Element | null} | null = null;
const buttonOf = (event: Event) => event.target instanceof Element ? event.target.closest('button, a') : null;
document.addEventListener('pointerdown', event => { pressed = painter.sitting ? {on: buttonOf(event)} : null; }, true);
document.addEventListener('click', event => {
  if (event.detail && pressed && buttonOf(event) && buttonOf(event) !== pressed.on) { event.preventDefault(); event.stopImmediatePropagation(); }
}, true);
// A key held down while focus moves presses nothing where it lands, and never presses the seat's button again and again. One that opened the
// chess set, folded it or gave up opening it does nothing more aboard. ChessPage sees to that too, once it is there, for the keys it keeps.
let keyDownOn: EventTarget | null = null;
document.addEventListener('keydown', event => {
  if (chessKeys.mine(event, !!painter.chessStage || !event.repeat && buttonOf(event)?.getAttribute('data-ship-action') === 'chess')) { event.preventDefault(); event.stopImmediatePropagation(); }
  else if (!event.repeat) keyDownOn = event.target;
  else if ((event.key === 'Enter' || event.key === ' ') && (event.target === seatButton || event.target !== keyDownOn)) event.preventDefault();
}, true);
document.addEventListener('keyup', event => { chessKeys.mine(event, false); if (event.key === ' ' && event.target !== keyDownOn) event.preventDefault(); }, true);
document.addEventListener('keydown', event => {
  if (painter.sitting && !isDialogOpen()) { seatKey(event); return; }
  if(event.key==='Enter' && !event.repeat && !isDialogOpen() && (event.target===document.body || event.target instanceof Node && world.contains(event.target)) && painter.canPreviewShip) {
    event.preventDefault(); shipButton.click(); return;
  }
  if (event.key === 'Enter' && !event.repeat && !isDialogOpen() &&
      (event.target === document.body || event.target instanceof Node && world.contains(event.target)) && showTree()) event.preventDefault();
  if (event.key === 'Escape' && !isDialogOpen() && painter.aboard) {
    event.preventDefault(); gesture=null;
    if (painter.chessStage) { if (!event.repeat) painter.foldChess?.(); return; }
    if (!painter.openingShip && painter.shipPreview?.controls.back()) return;
    painter.leaveShip?.(); shipButton.focus({preventScroll:true});
  }
  if (event.key === 'Escape' && !isDialogOpen() && (painter.observing || painter.openingScope)) {
    gesture = null; painter.stepBack?.(); focusAfterEscape = true;
  }
  if (event.key === 'Escape' && !walkingInstructions.hidden) setWalkingHelp(false);
});
// Escape puts down what is in the hand, then gets up. On the way any other key hurries, unless it is pressing a button or may still be
// aimed at Step back.
function seatKey(event: KeyboardEvent) {
  const {key} = event, button = event.target instanceof Element ? event.target.closest('button') : null;
  if (event.repeat) return;
  if (key === 'Enter' || key === ' ') {
    if (painter.sitting === 'leaving' || ['Step back', 'Hang it on the wall'].includes(button?.textContent ?? '')) keyedUp = event.timeStamp;
    if (painter.sitting === 'leaving') return;
  }
  if (key === 'Escape') {
    event.preventDefault(); gesture = null;
    if (painter.sitting !== 'table' || !painter.jigsawTable?.back()) painter.stand?.();
  } else if (painter.sitting !== 'table' && !event.ctrlKey && !event.metaKey && !event.altKey && !['Tab','Shift','Control','Alt','Meta','CapsLock'].includes(key) &&
      !(button && (key === 'Enter' || key === ' '))) painter.skipSeat?.();
}
function isDialogOpen(){return [...document.querySelectorAll('dialog')].some(d=>d.open);}
function wake(){
  document.querySelectorAll('.chrome').forEach(e=>e.classList.remove('quiet'));
  clearTimeout(quietTimer);
  quietTimer=setTimeout(()=>{
    if(!painter.openingScope && !painter.sitting && !painter.chessStage && walkingInstructions.hidden && !isDialogOpen() && !study &&
       !pausedAt && connection==='live' && !document.querySelector('.chrome :focus-visible'))
      document.querySelectorAll('.chrome').forEach(e=>e.classList.add('quiet'));
  },12_000);
}
addEventListener('pointermove',wake,{passive:true});addEventListener('pointerdown',wake,{passive:true});addEventListener('keydown',wake);addEventListener('focusin',wake);
function openPanel(id: string){setWalkingHelp(false);painter.stopTapWalk?.();$<HTMLDialogElement>(id).showModal();wake();}
function showTree(x?: number, y?: number) {
  const pick = painter.readTree?.(x, y);
  if (!pick) return false;
  const {portrait, image, index} = pick;
  const canvas = $<HTMLCanvasElement>('#tree-dialog canvas');
  required(canvas.getContext('2d'), 'portrait canvas').drawImage(image, index % 4 * 512 + 44, Math.floor(index / 4) * 768 + 44,
    canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
  $('#tree-number').textContent = 'TREES OF THE WORLD  ·  ' + String(index + 1).padStart(2, '0');
  $('#tree-heading').textContent = portrait.name;
  $('#tree-species').textContent = portrait.species;
  $('#tree-region').textContent = 'Native range · ' + portrait.region;
  $('#tree-fact').textContent = portrait.fact;
  $('#tree-status').textContent = portrait.status + '  ·  ' + portrait.source + '  ·  As of 2026';
  $('#tree-credit').textContent = portrait.credit + '  ·  Public domain';
  openPanel('#tree-dialog');
  $('#tree-dialog').scrollTop = 0;
  return true;
}
$('#about-button').onclick=()=>openPanel('#about-dialog');
$('#notes-button').onclick=()=>{fieldNotes.hasMap=!!painter.explorer;fieldNotes.hasBag=!!painter.mementos?.everFound;fieldNotes.hasChess=!!painter.hasChess;openPanel('#notes-dialog');fieldNotes.open();};
document.querySelectorAll('dialog').forEach(dialog=>{
  required(dialog.querySelector<HTMLElement>('.close-panel'), 'panel close button').onclick=()=>dialog.close();dialog.addEventListener('close',wake);
  dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});
});
// A live sun crossing may have shaded the lens while the visitor wrote a note.
keepView.dialog.addEventListener('close',()=>{
  if(keepView.button.disabled && painter.observing)scopeButton.focus({preventScroll:true});
});
function updateFollow(){
  $('#follow-button').setAttribute('aria-pressed',String(followed));$('#follow-button').setAttribute('aria-label',followed?'Unfollow this place':'Follow this place');$('#follow-button').dataset.tip=followed?'Following this place':'Follow this place';
  $('#follow-button .tool-label').textContent=followed?'Following':'Follow';icon($('#follow-button .icon'),followed?'check':'bookmark');
}
$('#follow-button').onclick=()=>{followed=!followed;try{localStorage.setItem('a-view:follow:lakeside-cottage',String(followed));}catch{toast('Following for this visit. Storage is unavailable.');updateFollow();return;}updateFollow();toast(followed?'A place to return to. Saved on this device.':'This place has been unfollowed.');};updateFollow();
$('#sound-button').onclick=async()=>{
  const button=$<HTMLButtonElement>('#sound-button');button.disabled=true;
  try{const enabled=await audio.toggle();button.setAttribute('aria-pressed',String(enabled));button.setAttribute('aria-label',enabled?'Turn off sound':'Turn on sound');button.dataset.tip=enabled?'Sound on':'Sound off';icon($('#sound-button .icon'),enabled?'sound':'muted');toast(enabled?'A little closer to the water.':'Sound is off.');}
  catch(error){toast(error instanceof Error ? error.message : String(error));}
  finally{button.disabled=false;}
};
$('#pause-button').onclick=()=>{
  if(!snapshot)return;
  audio.hold();
  if(pausedAt===null){pausedAt=now();pausedSnapshot=structuredClone(snapshot);}else{pausedAt=null;pausedSnapshot=null;}
  $('#pause-button').setAttribute('aria-pressed',String(pausedAt!==null));$('#pause-button').setAttribute('aria-label',pausedAt!==null?'Resume this view':'Pause this view');$('#pause-button').dataset.tip=pausedAt!==null?'Resume this view':'Pause this view';icon($('#pause-button .icon'),pausedAt!==null?'play':'pause');
  toast(pausedAt!==null?'Your view is paused. The world carries on.':'Back in the present.');updateLabels();wake();
};
if(!document.fullscreenEnabled)$('#fullscreen-button').hidden=true;
$('#fullscreen-button').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{toast('Fullscreen is not available in this browser.');}};
document.addEventListener('fullscreenchange',()=>{$('#fullscreen-button').setAttribute('aria-label',document.fullscreenElement?'Leave fullscreen':'Enter fullscreen');});
document.querySelectorAll<HTMLElement>('[data-light]').forEach(button=>button.onclick=()=>{if(!snapshot)return;audio.hold();const name=button.dataset.light; if(!name || !hasKey(studyNames,name))return; study=name;$<HTMLDialogElement>('#about-dialog').close();document.querySelectorAll('[data-light]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));updateLabels();wake();});
$('#arrival-button').onclick=()=>painter.returnToArrival?.();
$('#return-live').onclick=()=>{study=null;document.querySelectorAll('[data-light]').forEach(b=>b.setAttribute('aria-pressed','false'));if(pausedAt!==null)$('#pause-button').click();updateLabels();wake();};

const setText=(selector: string,text: string)=>{if($(selector).textContent!==text)$(selector).textContent=text;};
const scene=new SceneDescriber({describe:text=>setText('#scene-description',text),announce:text=>setText('#scene-announcement',text)});
const nearby=()=>{let words='';painter.tellMementos?.(visit=>{words=visit.describe();});return words;};
const sceneOptions=()=>({things:nearby(),ship:painter.shipPreview?.describe(),chess:chessPage?.describe() ?? null,oak:painter.oakDescription,scope:painter.observing?(painter.scope?.shaded?'shaded':'open'):null,puzzle:painter.puzzlesShown??null,study,paused:pausedAt!==null,disconnected:client.isExpired(),staticCottage:!painter.cottageActive,reducedMotion:!painter.motion,birdUnavailable:!painter.birdRenderer.valid,coincidenceActive:painter.coincidenceActive,room:painter.room??null,lit:painter.lit??null,furnished:!!painter.furnished,pictureTitles:painter.pictureTitles??[],skippedPieces:painter.skippedPieces??[]});
function accept(data: ClientSnapshot){
  // WorldClient has checked ordering and anchored the shared clock before this callback.
  snapshot=data;connection='live';
  updateLabels();
}
function refresh(){return client.refresh();}
function updateLabels(){
  if(!snapshot)return;
  const shownSnapshot=pausedSnapshot??snapshot;
  const {calendar:c,weather:w}=viewConditions(shownSnapshot.world.epoch,now(),study);
  $('#season').textContent=c.dayOfYear>=120&&c.dayOfYear<172?'Late spring':c.season;
  $('#weather').textContent=study?studyNames[study]:w.name;
  $('#world-time').textContent=clockLabel(c.hour);$('#world-time').setAttribute('aria-label',`World time ${clockLabel(c.hour)}`);
  const stale=client.isExpired();
  $('#live-label').textContent=study?'Light study':pausedAt!==null?'View paused':stale?'Connection lost':connection==='live'?'A shared, living world':'Reconnecting';
  $('#live-dot').classList.toggle('offline',connection!=='live'||stale);$('#return-live').hidden=!study;
  if(stale)wake();
  $('#cottage-detail').textContent=cottageDescription(shownSnapshot.world.cottage)||'A quiet cottage beside the lake.';
  const nest=shownSnapshot.world.nest;
  $('#nest-detail').textContent=nest?.stage==='built'?'A completed nest rests in the oak.':`${nest?.materials ?? 0} strands gathered. The work continues.`;
  $('#bird-detail').textContent=study?'The bird is omitted from this private light study.':birdDescription(shownSnapshot.world.bird,shownSnapshot.world.action ?? null,now(),{reducedMotion:!painter.motion,unavailable:!painter.birdRenderer.valid});
  scene.update(shownSnapshot,now(),sceneOptions());
}
function frame(timestamp: number){
  requestAnimationFrame(frame);if(document.hidden)return;
  painter.drawTable?.();   // at every refresh, so that a dragged piece keeps up with the hand
  if(timestamp-lastRender<1000/30)return;
  // Retain the fractional interval so 60 Hz timestamp rounding cannot turn the
  // 30 fps cap into a recurring three-refresh (20 fps) schedule.
  lastRender=timestamp-(timestamp-lastRender)%(1000/30);
  let rendered=null;
  if(snapshot){
    painter.shipStale=client.isExpired();
    painter.shipPaused=pausedAt!==null || isDialogOpen();
    const displayedNow=now(),shown=pausedSnapshot??snapshot,result=painter.render(shown,displayedNow,study);
    rendered=result;
    syncScope();
    syncShip();
    syncChess();
    syncSeat();
    if (painter.shipError) { painter.shipError = false; toast('The Celestial is unavailable.'); }
    if (painter.shown && (painter.state?.place !== helpPlace || painter.insideFailed !== helpInsideFailed || painter.oakFailed !== helpOakFailed || !!painter.oakTreeArt !== helpPrints || painter.canObserve !== helpScope)) {
      refreshWalkingHelp();
      wake();
    }
    const returnButton=$('#arrival-button'), hideReturn=!painter.awayFromArrival;
    if(returnButton.hidden!==hideReturn){
      if(hideReturn && document.activeElement===returnButton) $('#follow-button').focus({preventScroll:true});
      returnButton.hidden=hideReturn;
    }
    // Ripple visibility follows the drawn frame, not the four-second label timer.
    scene.rendered(shown,displayedNow,sceneOptions());
    fieldNotes.update(shown,{live:pausedAt===null&&!study,valid:!client.needsRefresh(),study:!!study,paused:pausedAt!==null,visible:!document.hidden});
    if(result)audio.update(result.calendar.light,result.weather.rain,{ship:painter.shipPreview?.pose.surface,bird:shown.world.bird,cottage:shown.world.cottage,epoch:shown.world.epoch,now:displayedNow,
      active:pausedAt===null&&!study&&!client.isExpired(),waitingForCommit:client.needsRefresh(),
      birdActive:painter.birdActive,cottageActive:painter.cottageActive&&painter.motion,
      validUntil:Math.min(shown.validUntil,shown.nextCommitAt??Infinity)});
  }
  if(shipSounds.length) for(const name of shipSounds.splice(0)) audio.shipCue(name);
  const kind=painter.captureKind;
  setKeepDisabled(kind===null || (kind!=='painting' && !rendered));
  syncBag();
  syncMap();
  if(keepView.pending)keepView.rendered(painter,rendered,{study,paused:pausedAt!==null,disconnected:client.isExpired(),reconnecting:connection!=='live'});
  if(timestamp-lastLabels>4000){lastLabels=timestamp;updateLabels();}
}
const world = $('#world');
let gesture: {id:number; x:number; y:number; dragging:boolean; sitting?:SpaceView['sitting']; skipTap?:boolean} | null = null;
const shipSounds: string[]=[];
world.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) { gesture = null; return; }
  const dismissingHelp = !walkingInstructions.hidden;
  setWalkingHelp(false);
  painter.stopTapWalk?.();
  gesture = {id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false, sitting: painter.sitting, skipTap: dismissingHelp || painter.passage?.busy};
  world.setPointerCapture(event.pointerId);
});
world.addEventListener('pointermove', event => {
  if (gesture?.id !== event.pointerId) return;
  const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
  if (!gesture.dragging && Math.hypot(dx, dy) < (event.pointerType === 'mouse' ? 2 : 8)) return;
  gesture.dragging = true;
  if (gesture.sitting && !painter.sitting) return;   // it began on the way up from the desk
  if (painter.lookBy) painter.lookBy(dx, dy);
  else if (painter instanceof Painting) painter.panBy(dx);
  gesture.x = event.clientX;
  gesture.y = event.clientY;
});
world.addEventListener('pointerup', event => {
  if (gesture?.id !== event.pointerId) return;
  const tapped = !gesture.skipTap && !gesture.dragging && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 8, began = gesture.sitting;
  gesture = null;
  if (began && !painter.sitting || event.timeStamp - hurried < PRESSED_TWICE) return;
  if (painter.sitting) {
    if (tapped && event.timeStamp - seatPressed >= PRESSED_TWICE) { painter.skipSeat?.(); hurried = event.timeStamp; }
    return;
  }
  if(tapped && painter.tapBottle?.(event.clientX,event.clientY)) { setKeepDisabled(true); syncShip(); return; }
  if(tapped && (painter.openingShip || painter.chessStage)) return;
  if (tapped && painter.shipPreview) {
    if (!painter.walkToScreen?.(event.clientX,event.clientY)) toast('Choose a clear deck plank or stair tread within sight.');
    return;
  }
  if (tapped && showTree(event.clientX, event.clientY)) return;
  if (tapped && !painter.aboard && !painter.observing && !painter.openingScope && event.pointerType !== 'mouse' && painter.shown && !painter.passage?.busy && painter.walkToScreen) {
    if (!painter.walkToScreen?.(event.clientX, event.clientY)) {
      toast(painter.state?.place === 'treehouse' || painter.state?.surface
        ? 'Tap a clear floor or stair tread to walk there.' : painter.state?.place === 'cabin' ? 'Tap a clear spot on the floor to walk there.' : 'Tap a clear spot on the ground to walk there.');
    }
  }
});
world.addEventListener('lostpointercapture', event => { if (gesture?.id === event.pointerId) gesture = null; });
world.addEventListener('pointercancel', () => { gesture = null; });
document.addEventListener('visibilitychange',()=>{
  audio.visibility().catch(error=>console.warn('Audio visibility update failed',error));
  if(document.hidden){painter.flushPlace?.();fieldNotes.visible=false;fieldNotes.cancel();fieldNotes.memory.flush(true);}
  else refresh().catch(()=>{connection='reconnecting';updateLabels();});
});
addEventListener('storage',event=>{fieldNotes.storageChanged(event);painter.tellExplorer?.(map=>map.storageChanged(event.key));painter.tellMementos?.(visit=>visit.storageChanged(event.key));});

async function openSpace(){
  try{const {SpaceView}=await import('./space/space-view.ts');return new SpaceView($('#space'),{onFailure:()=>usePainting().catch(error=>console.error(error))});}
  catch(error){console.warn('The 3D view is unavailable; showing the painting.',error);return new Painting($('#painting'),$('#life'));}
}
let helpPlace: string | undefined, helpInsideFailed: boolean, helpOakFailed: boolean, helpPrints: boolean, helpScope: boolean, helpRequest = 0;
async function refreshWalkingHelp(announce = false) {
  if (painter instanceof Painting) return;
  const view = painter, place = view.state.place;
  const request = ++helpRequest;
  helpPlace = place; helpInsideFailed = view.insideFailed; helpOakFailed = view.oakFailed; helpPrints = !!view.oakTreeArt; helpScope = view.canObserve;
  const movement = await view.walkHint();
  const text = view.canObserve ? movement + ' Choose Look through telescope, then drag or use the arrow keys to aim.' : movement;
  if (request !== helpRequest || painter !== view || view.state.place !== place) return;
  const previous = walkingInstructions.textContent;
  $('#walk-help').textContent = walkingInstructions.textContent = text;
  if (announce && walkingInstructions.hidden) toast(text);
  else if (previous && $('#toast').classList.contains('show') && $('#toast').textContent === previous) {
    $('#toast').textContent = text;
  }
}
function showSpace(on: boolean){
  $('#space').hidden = !on;
  $('#arrival-button').hidden = !on || !painter.awayFromArrival;
  helpButton.hidden = $('#walk-help').hidden = !on;
  setWalkingHelp(false);
  $('#world').classList.toggle('walkable', on);
  fieldNotes.inYard = on;
  fieldNotes.render();
  if (on) refreshWalkingHelp(true);
  for (const id of ['#painting', '#life', '#fallback']) $(id).hidden = on;
}
function usePainting(){painter.dispose();showSpace(false);painter=new Painting($('#painting'),$('#life'));syncScope();syncShip();syncChess();syncSeat();syncBag();syncMap();return painter.init();}
async function startPainter(){
  if(painter instanceof Painting)return painter.init();
  const view=painter;
  view.shipCue=name=>shipSounds.push(name);
  view.puzzleCue=name=>audio.puzzleCue(name);
  view.cancelGesture=()=>{gesture=null;};
  view.shipChanged=wake;
  view.readyChess=readyChess;
  const ready=await view.init().catch(error=>{console.warn('The 3D view could not start; showing the painting.',error);return false;});
  if(painter!==view)return;
  if(ready)showSpace(true);else return usePainting();
}

// Displayed conditions can select the fallback while optional sky assets load.
requestAnimationFrame(frame);
try{await Promise.all([startPainter(),refresh()]);}catch(error){console.error(error);toast('The painting is here. Reconnecting to the world…');}
keepStream(()=>new EventSource('/api/stream'),{
  onMessage:event=>{try{client.accept(JSON.parse(event.data));}catch(error){console.error('Invalid world update',error);}},
  onError:()=>{connection='reconnecting';updateLabels();wake();}
});
setInterval(()=>{if(!document.hidden)client.recover(connection!=='live').catch(()=>{connection='reconnecting';updateLabels();});},1000);
wake();
// A bfcache suspension keeps the renderer; permanent navigation releases it.
addEventListener('pagehide',event=>{painter.flushPlace?.();fieldNotes.cancel();fieldNotes.memory.flush(true);if(!event.persisted){keepView.dispose();painter.dispose();}});
