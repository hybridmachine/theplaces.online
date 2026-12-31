import {required} from '../../../shared/guards.ts';
import type {ShipState} from '../../../shared/ship-actions.ts';
import {cargoNames} from '../../../shared/ship-hold.ts';
import {stopDepth,maxDepth} from '../../../shared/ship-sounding.ts';
import {TRIM_MARKS} from '../../../shared/ship-actions.ts';
import {livingPanel,updateLivingPanel} from './living-panel.ts';
// The captain's entries, marginal hand and pen drawings are authored here.
// All interpolated markup is local. Neither tab storage nor world text is HTML.
export const logEntries=[
  {
    title:'The Little Moon', ribbon:'Moon', folio:'17',
    entry:'Made the noon sight by the small crescent over the main top. The sun went west as usual. The moon held fast.',
    note:'A bubble in the glass, sir. I saw the seam.',
    drawing:'A crescent clings to the glass above the mainmast.',
    ink:`<path d="M15 77 Q119 -26 257 62 M20 79 Q130 -21 252 63" opacity=".53"/>
      <path d="M111 23 Q92 64 145 61 Q100 81 91 40Z" fill="#bf913f"/>
      <path d="M146 96l-3-63 -1 63 M140 49l-27 10 28-3M145 46l44 14-44-7M109 73l81 6 M98 92q44-27 99 5M118 60l-19 32M173 57l28 36"/>
      <path d="M143 37q25-18 47-3l-13 2 6 6q-19-6-40 0Z" fill="#a43c32"/>
      <path d="M63 30v14m-7-7h14m93-24v14m-7-7h14m45 38v12m-6-6h12" stroke="#967239"/>`
  },
  {
    title:'Second sounding', ribbon:'Lead', folio:'26',
    entry:'On the last passage the lead struck glass at seven fathoms. Its reflection paid out another nine. Marked the deeper water in blue.',
    note:'I hauled it in myself. The last knot was wet.',
    drawing:'A knotted sounding line and its reflection continue below the keel.',
    ink:`<path d="M20 44Q58 48 82 44T144 44T217 44T255 43M29 51q9-4 26-1t33 2m61-1l29 2m15-3q11-4 33 0"/>
      <path d="M37 14Q56 31 100 21L90 37L55 37Z" fill="#7d472c"/>
      <path d="M72 6L72 23M69 6L44 20 69 20Z" fill="#fff4bf"/>
      <path d="M97 18Q130 4 125 28L125 43M122 24h6m-6 6h6m-6 5h6M120 43l5-8 5 8Z" fill="none"/>
      <g stroke="#23647a"><path d="M125 45v38m-3-25h6m-6 11h6m-6 9h6M120 86l5-8 5 8Z" stroke-dasharray="3 2"/>
      <path d="M42 83q32-24 65 0M153 82l39-13 19 6 27-10m-77 23l23-7m18 4l32-6"/></g>
      <path d="M145 27h20m-17-6l7 15 7-15M149 60h23m-23-5l14 15m0-15l-14 15M167 54v13"/>`
  },
  {
    title:'The night crossing', ribbon:'Light', folio:'41',
    entry:'We saw our own stern light in the western weather again. I had the boy cover it. The other light stayed on.',
    note:'Two short lights from the port window. One long answer.',
    drawing:'A painted ship in the storm and two short signal marks followed by a long one.',
    ink:`<path d="M26 58q19-11 33-6t26-1l40-2q33-13 77-4l39-5M16 69l32-8 44 6 33-7 39 2 21-6 44 2M43 74l49 5 42-8 25 3 19-7"/>
      <path d="M89 41q37 5 73-5l-8 14-48 8Z" fill="#443b36"/>
      <path d="M104 21v23m21-38v39m20-32v27m-53-15l24-2m-9-6l33-4m-4 8l20-4M117 15l-6 20 23-4-4-16m8 7l-1 10 18-3-4-9" fill="#f8dc98"/>
      <path d="M15 42l56-23m-39 25l44-18M183 37l47-21m-34 21l42-18M66 25l12-14-2 9 9-2-19 16"/>
      <circle cx="101" cy="46" r="4" stroke="#eab547" fill="#fff1aa"/>
      <path d="M109 87h5m13 0h5m13 0h24" stroke="#9a3b2c" stroke-width="4" stroke-linecap="round"/>`
  }
];

const island='M-25 2l7-9 2-12 14 6 9-7 9 8 7 1-3 14 8 7-18 4-7 10-11-8-15 2Z';
function plate(page: number) {
  const e=logEntries[page];
  return `<svg viewBox="0 0 270 100" fill="none" stroke="#3d4841" stroke-width="1.4" role="img" aria-label="${e.drawing}">${e.ink}</svg>`;
}
function chart() {
  return `<svg class="ship-chart" viewBox="0 0 280 236" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A sounding chart. Turn the glass over to match the island.">
    <defs>
      <pattern id="ship-grid" patternUnits="userSpaceOnUse" width="22" height="22">
        <path d="M0 22V0H22" fill="none" stroke="#9e734e" stroke-opacity=".36" stroke-width=".8"/>
      </pattern>
      <pattern id="ship-hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(36)">
        <rect width="4" height="4" fill="#e8c687"/><path d="M0 0V4" stroke="#986a3c" stroke-width=".8"/>
      </pattern>
      <linearGradient id="ship-shard" x2=".6" y2="1">
        <stop stop-color="#adf3ef"/><stop offset=".34" stop-color="#388fa7"/><stop offset="1" stop-color="#0c376e"/>
      </linearGradient>
    </defs>
    <rect x="5" y="5" width="270" height="226" fill="url(#ship-grid)" stroke="#8a693d"/>
    <rect x="9" y="9" width="262" height="218" fill="none" stroke="#8a693d" stroke-width=".6"/>
    <g fill="url(#ship-hatch)" stroke="#785636" stroke-linejoin="round" stroke-width="1.3">
      <path d="M10 135l23-19 4-18 13-3 21-32 24 11 15-14 22 8 19-10 7-18 19-7 32-23H10Z"/>
      <path d="M123 226l7-13 28-7 2-17 18-4 7-12 17 3 16-7 6-22 21-7 9-14 16-7V226Z"/>
      <path d="M70 108l-6-12 6-4 17 6-3 9Zm45-18l15-7 8 4-7 8Z"/>
    </g>
    <g stroke="#516973" stroke-width=".8" fill="none">
      <path d="M10 145L45 118 49 105M57 87l17-16 23 10 14-13 18 6 28-10 8-17 11-5 45-32M135 226l5-10 27-7 4-11 11-3 9-11 14 1 24-10 4-21 24-12 13-16"/>
      <path d="M146 117l3-15 17 5 14-13 25 14 7 14-2 19-22 10-13 9-19-10-22 1-3-23Z" stroke-dasharray="2 3"/>
      <circle cx="230" cy="54" r="20"/><circle cx="230" cy="54" r="15"/>
      <path d="M230 24v59M202 54h56m-42-14l28 28m0-28l-28 28"/>
      <path d="M230 27l5 27-5 26-5-26Z" fill="#ac5030"/>
      <path d="M27 197Q117 199 176 127T270 79" stroke="#99351d" stroke-dasharray="6 3"/>
    </g>
    <g fill="#675033" font-family="Georgia,serif" font-size="11" font-style="italic">
      <text x="27" y="40">The Western Reach</text><text x="201" y="208">S. Head</text>
      <text x="226" y="22">N</text><text x="83" y="128">7</text><text x="114" y="148">16</text>
      <text x="96" y="182">6</text><text x="141" y="175">9</text><text x="204" y="93">5</text>
    </g>
    <path d="${island}" transform="translate(175 128)" fill="#e6c892" stroke="#843f29" stroke-dasharray="3 2"/>
    <g class="ship-shard">
      <path d="${island}" fill="#002c3c" opacity=".42" transform="translate(1 3)"/>
      <path d="${island}" fill="url(#ship-shard)" stroke="#184966" stroke-width="1.6"/>
      <path d="M-23 2L-16-8-15-16-3-11 7-18 17-10" fill="none" stroke="#e0ffff" stroke-width="2"/>
      <path d="M-15 8L7-18 12-14-6 10Z" fill="#cff" opacity=".45"/>
    </g>
  </svg>`;
}

const labels: Record<string,string>={
  workshop:'Turn the model wheel',cargo:'Slide the lantern hood',sounding:'Lower the lead',
  trace:'Lay a tracing',lens:'Inspect specimens',mess:'Take the empty place',tea:'Brew watch tea',rest:'Rest in the hammock',
  helm:'Take the helm',wake:'Sit at the stern',port:'Port',starboard:'Starboard',center:'Center rudder',
  trim:'Trim the mainsail',windlass:'Work the windlass',lower:'Pay out',haul:'Haul home',
  globe:'Globe',eye:'Eye',wave:'Wave',home:'Ring twice and return',bell:'Ring the watch bell',log:'Read the log',chess:'Open the chess set',seat:'Sit at the windows',
  lantern:'Signal lantern',aim:'View storm painting',closed:'Closed',steady:'Steady',pair:'Two short flashes',back:'Back'};
const button=(id: string,text=labels[id])=>`<button type="button" data-ship-action="${id}">${text}</button>`;
const row=(names: readonly string[])=>names.map(name=>button(name)).join('');
function book() {
  return `<article aria-label="The Celestial’s log" class="ship-book">
    <div class="ship-book-pages">
      <div class="ship-leaf"><div class="ship-folio"></div><h2></h2>
        <div class="ship-ink"></div><p></p><p class="ship-note"></p>
      </div>
      <div class="ship-leaf">
        <div class="ship-ribbons">${logEntries.map((e,i)=>button('page-'+(i+1),e.ribbon)).join('')}</div>
        ${chart()}
        ${button('glass','Turn the blue glass')}
      </div>
    </div>
    <div class="ship-book-foot"><span role="status"></span>${button('back')}</div>
  </article>`;
}

function content(mode: string,choices: readonly string[],aloft: boolean,sights: readonly string[]) {
  if(mode==='inspection') return book();
  let controls=livingPanel(mode,button);
  if(mode==='walking') controls=aloft?button('aim','Raise the spyglass'):row(choices);
  if(mode==='workshop') controls=button('model-1','Port')+button('model-2','Centre')+button('model-3','Starboard')+
    button('cover','Lift board')+button('star','Open star box')+button('back');
  if(mode==='cargo') controls=cargoNames.map((name,i)=>button('stencil-'+(i+1),name)).join('')+
    cargoNames.map((name,i)=>button('crate-'+(i+1),'Open '+name.toLowerCase())).join('')+button('back');
  if(mode==='sounding') controls=button('cast','Lower')+button('brake','Hold')+button('heave','Haul')+
    button('notch-1','Previous mark')+button('notch-2','Next mark')+button('disc','Look through glass')+button('back');
  if(mode==='helm') controls=row(['port','center','starboard'])+button('view','Watch wake')+button('back','Release');
  if(mode==='wake') controls=button('back','Stand up');
  if(mode==='trim') controls=['Ease','Make fast','Draw in'].map((v,i)=>button('mark-'+(i+1),v)).join('')+
    button('view','Look up')+button('back');
  if(mode==='windlass') controls=row(['lower','haul'])+button('view','Watch anchor')+button('back');
  if(mode==='seated') {
    controls=`<div class="ship-shutters" role="group" aria-label="Window shutters">${['I','II','III','IV','V'].map((v,i)=>button('shutter-'+(i+1),v)).join('')}</div>`+row(['lantern','aim','back']);
  }
  if(mode==='operating') controls=row(['closed','steady','pair','seat','aim','back']);
  if(mode==='aiming') controls=(aloft?row(sights):'')+
    [1,2,3].map(n=>button('zoom-'+n,n+'×')).join('')+button('aim',aloft?'Free aim':'Centre')+button('back');
  return `<div class="ship-tools"><div role="status"></div><div class="ship-buttons">${controls}</div></div>`;
}

export function shipPanel(activate: (name: string, angle?: number) => boolean,sights: readonly string[]) {
  const storm=sights.includes('wave');
  const panel=globalThis.document?.querySelector<HTMLElement>('#ship-actions');
  if(!panel) return {show(){},dispose(){}};
  const host=panel;
  if(!document.querySelector('link[data-ship-css]')) {
    const link=document.createElement('link');
    link.rel='stylesheet';link.href='/space/ship/actions.css';link.dataset.shipCss='';
    document.head.append(link);
  }
  // The cottage footer reflows for narrow phones, long location names
  // and zoom. Leave room for the actual controls, including home.
  const footer=required(document.querySelector('.scene-footer'), 'scene footer');
  const resize=new ResizeObserver(()=>{
    host.style.setProperty('--footer-room',Math.ceil(footer.getBoundingClientRect().height)+12+'px');
  });
  resize.observe(footer);
  const select=<T extends HTMLElement | SVGElement = HTMLElement>(q: string)=>required(host.querySelector<T>(q),q);
  const findControl=(name: string)=>host.querySelector<HTMLButtonElement>('[data-ship-action="'+name+'"]');
  const control=(name: string)=>required(findControl(name),name);
  const pressed=(id: string,value: boolean)=>control(id).setAttribute('aria-pressed',String(value));
  let layout='', mode='', page=-1, signature='', trigger='';
  const click=(event: MouseEvent)=>{
    if(!(event.target instanceof Element)) return;
    const action=event.target.closest<HTMLElement>('[data-ship-action]')?.dataset.shipAction;
    if(!action) return;
    if(mode==='walking') trigger=action;
    activate(action);
  };
  function show(state: ShipState,choices: readonly string[],active: boolean,aloft: boolean) {
    if(!active) {host.hidden=true;return;}
    if(!storm && !aloft) choices=choices.filter(c=>c!=='aim');
    const key=state.mode+aloft+(state.mode==='walking'?choices.join(''):'');
    const next=[key,state.view,state.mark,state.chain,state.sight,state.page,state.glass,state.zoom,state.signal,state.status,
      state.modelMark,state.coverOpen,state.starOpen,state.stencil,...state.lids,state.cast,state.depth===0,state.depth===maxDepth,
      state.chart,state.chartAngle,state.chartLift,state.chartDetail,state.specimen,state.specimenBack,state.specimenZoom,
      state.specimenLamp,state.flat,state.leafOpen,state.leaf===1,state.drawerOpen,state.drawer===1,state.drawer===0,
      state.cup,state.returned,state.heard,state.serving,state.brew,state.pouring,state.pour>0,state.still,state.restReduced,...state.targets].join('/');
    host.hidden=state.mode==='walking' && !choices.length && !state.status && !state.heard;
    if(signature===next) return;
    signature=next;
    if(layout!==key) {
      const focus=host.contains(document.activeElement);
      const was=mode;
      layout=key;mode=state.mode;page=-1;
      host.dataset.mode=mode;
      host.onclick=click;
      host.innerHTML=content(mode,choices,aloft,sights);
      const angle=host.querySelector<HTMLInputElement>('.ship-rotation input');
      if(angle) {
        angle.oninput=()=>{signature='';activate('rotate',angle.valueAsNumber);};
        angle.onkeydown=e=>{
          if(!e.key.startsWith('Arrow')) return;
          e.stopPropagation();
          // A single native step from zero falls back inside the pin tolerance.
          if(!angle.valueAsNumber) {
            e.preventDefault();
            activate('rotate',e.key==='ArrowUp'||e.key==='ArrowRight'?3:-3);
          }
        };
      }
      if(!storm && !aloft) findControl('aim')?.remove();
      if(focus || (was==='walking' && mode!=='walking')) {
        const target=mode==='walking'?findControl(trigger)||host.querySelector('button')||document.querySelector<HTMLElement>('#ship-button'):host.querySelector('button');
        target?.focus({preventScroll:true});
      }
    }
    select('[role=status]').textContent=state.status || (mode==='walking'?state.heard:'');
    updateLivingPanel(state,select,control,pressed);
    if(mode==='workshop') {
      for(let i=1;i<=3;i++) pressed('model-'+i,state.modelMark===i-2);
      control('cover').textContent=state.coverOpen?'Replace board':'Lift board';
      control('star').textContent=state.starOpen?'Close star box':'Open star box';
    }
    if(mode==='cargo') cargoNames.forEach((name,i)=>{
      pressed('stencil-'+(i+1),!state.view && state.stencil===i);
      const lid=control('crate-'+(i+1));
      lid.textContent=(state.lids[i]?'Close ':'Open ')+name.toLowerCase();
      lid.setAttribute('aria-expanded',String(state.lids[i]));
    });
    if(mode==='sounding') {
      control('cast').textContent=state.depth>=stopDepth?'Go deeper':'Lower';
      control('disc').textContent=state.view?'Reel view':'Look through glass';
      control('brake').disabled=!state.cast;
      control('cast').disabled=control('notch-2').disabled=state.depth===maxDepth;
      control('heave').disabled=control('notch-1').disabled=!state.depth;
      pressed('cast',state.cast===1);pressed('heave',state.cast===-1);
    }
    if(mode==='helm') control('view').textContent=state.view?'Wheel':'Watch wake';
    if(mode==='trim') {
      control('view').textContent=state.view?'Pin rail':'Look up';
      TRIM_MARKS.forEach((value,i)=>pressed('mark-'+(i+1),state.mark===value));
    }
    if(mode==='windlass') {
      control('view').textContent=state.view?'Windlass':'Watch anchor';
      pressed('lower',!!state.chain);pressed('haul',!state.chain);
    }
    if(mode==='aiming' && aloft) for(const sight of ['globe','eye','wave'])
      if(findControl(sight)) pressed(sight,state.sight===sight && !state.yaw && !state.pitch);
    if(mode==='seated') state.targets.forEach((v,i)=>{
      const id='shutter-'+(i+1);
      pressed(id,!!v);
      control(id).setAttribute('aria-label',(v?'Close':'Open')+' shutter '+(i+1));
    });
    if(mode==='operating') for(const id of ['closed','steady','pair']) pressed(id,id===state.signal);
    if(mode==='aiming') for(const n of [1,2,3]) pressed('zoom-'+n,n===state.zoom);
    if(mode==='inspection') {
      if(page!==state.page) {
        page=state.page;
        const entry=logEntries[page];
        select('.ship-folio').textContent='CELESTIAL   ·   LOG   /   '+entry.folio;
        select('h2').textContent=entry.title;
        select('.ship-ink').innerHTML=plate(page);
        select('.ship-leaf p').textContent=entry.entry;
        select('.ship-note').textContent=entry.note;
        for(let i=0;i<3;i++) pressed('page-'+(i+1),page===i);
      }
      pressed('glass',state.glass);
      select('.ship-book').classList.toggle('glass-set',state.glass);
      control('glass').textContent=state.glass?'Lift the blue glass':'Turn the blue glass';
    }
  }
  return {show,dispose(){
    resize.disconnect();
    if(host.onclick!==click) return;
    host.onclick=null;host.hidden=true;
    host.replaceChildren();delete host.dataset.mode;
  }};
}
