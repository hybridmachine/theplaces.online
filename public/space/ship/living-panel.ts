import type {ShipState} from '../../../shared/ship-actions.ts';
// The large print copies use the physical instruments' marks and orientation.
import {CHART} from './chart.ts';
import {SHEETS,SAMPLES,TUNE,noteIndex} from '../../../shared/ship-living.ts';

const fieldNotes: Record<string,string[]>={
  thread:['I  ·  Red filament','Three strands, each laid to the left. I followed their twist all the way back to the red bell pull.','A rope long enough to tie the room to the sky.'],
  gilt:['II  ·  Gilt scale','One edge is burnished. Under the lamp a streak of painted sea gives away the frame it came from.','A small fish wearing the weather on its back.'],
  water:['III  ·  Bottle water','At dusk three lights swim across the drop. Each leaves a line that closes behind it.','Stars practising for the night watch.']
};
const sampleInk: Record<string,string>={
  thread:`<path d="M-100 50Q-10 44 22 0T111-51" stroke="#562720" stroke-width="32" fill="none"/>
    ${Array.from({length:17},(_,i)=>`<path d="M-9-11Q7 -3 8 11" transform="translate(${(i-8)*12} ${-48*Math.tanh((i-9)*.23)}) rotate(-22)" stroke="${i%2?'#df5940':'#ad302a'}" stroke-width="9" stroke-linecap="round" fill="none"/>`).join('')}`,
  gilt:`<path d="M-88-15L-30-57 8-44 30-56 87 9 31 65 -17 50 -69 57Z" fill="#bf7b28" stroke="#784b29"/>
    <path d="M-88-15L-30-57 8-44 30-56 87 9 31 53 -17 41 -69 46Z" fill="#e5b346"/>
    <path d="M-69-15L-27-49 -37-28 1-41 57-14 -35-2Z" fill="#fff0a0"/>
    <path class="ship-paint-stroke" d="M-59 29Q-31-19 4 3T74 4Q44 33 5 19T-59 29" fill="#286180"/>`,
  water:`<circle r="87" fill="#194458"/><path d="M-74 -12A76 76 0 0 1 -30 -69" fill="none" stroke="#9aceca" stroke-width="4"/>
    ${[0,115,230].map((a,i)=>`<g transform="rotate(${a}) translate(${i*12} -43)" stroke="#7ee5d5"><path d="M0 8Q-49-12-42 39Q-38 7-6 12" fill="#428392"/><ellipse rx="20" ry="10" fill="#a5ede0" transform="rotate(-16)"/><circle cx="9" cy="-4" r="4" fill="#fffbb0"/></g>`).join('')}`
};

export function fieldNote(s: ShipState) {
  const [heading,found,imagined]=fieldNotes[s.specimen];
  return s.specimenBack?[heading,found,imagined].join(' '):'';
}

function specimenPlate(s: ShipState) {
  const [heading,found,imagined]=fieldNotes[s.specimen];
  return `<h2>${heading}</h2>`+(s.specimenBack?
    `<p>${found}</p><p><i>${imagined}</i></p>`:
    `<svg viewBox="-128 -99 256 198" role="img" aria-label="${found}"><g transform="scale(${s.specimenZoom?1.18:.87})">${sampleInk[s.specimen]}</g></svg>`);
}
const line=(points: readonly (readonly number[])[])=>points.map(p=>p.join(',')).join(' ');
function tracing() {
  const {pins,coast,eye,stool,route,depths,bottle}=CHART;
  const pinMarks=(radius: number,fill: string)=>pins.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="${radius}" stroke="#693e20" fill="${fill}"/>`).join('');
  const quilt=`<polyline points="${line(coast)}"/>`;
  return `<svg viewBox="-500 -500 1000 1000" role="img" aria-label="Tracing the quilt, the telescope and the route through the bottle">
    <g fill="none" stroke="#95794d" stroke-width="3">
      ${[462,442,310,170].map(r=>`<circle r="${r}"/>`).join('')}
      ${Array.from({length:12},(_,i)=>`<path d="M0 -442V442" transform="rotate(${i*15})" opacity=".37"/>`).join('')}
      <path d="M-464 0H464 M0 -464V464"/>
      <g stroke-width="13" opacity=".55">${quilt}</g>
      <circle cx="${eye[0]}" cy="${eye[1]}" r="34"/><circle cx="${stool[0]}" cy="${stool[1]}" r="15"/>
      <polyline points="${line(bottle)}" stroke-width="6"/>${pinMarks(14,'#c08b2c')}
      <g class="ship-overlay" stroke-width="7" stroke="#244c56" font-size="51" fill="none">
        <circle r="439" fill="#fffde9" fill-opacity=".17"/>${pinMarks(21,'none')}
        <g data-sheet="coast">${quilt}<g transform="translate(0 -14)" stroke-width="2">${quilt}</g>
          <path d="M-248 200l35-40 50 30m-8 1-39-13-30 27" fill="#bb7b32"/>
          <text x="-92" y="242">Brass Eye</text><text y="-213" text-anchor="middle">Quilt ridge</text>
        </g>
        <g data-sheet="depth">${depths.map(([x,y,n])=>`<text x="${x}" y="${y}">${n}</text>`).join('')}
          <text y="-242" text-anchor="middle">Fathoms</text></g>
        <g data-sheet="night"><polyline points="${line(route)}" stroke="#9b3928" stroke-dasharray="20 13" stroke-width="10"/>
          <text y="300" text-anchor="middle">Night passage</text></g>
        <circle cx="${eye[0]}" cy="${eye[1]}" r="33"/><circle cx="${stool[0]}" cy="${stool[1]}" r="15"/>
      </g>
    </g>
  </svg>`;
}

export function livingPanel(mode: string,button: (id: string, text?: string) => string) {
  const group=(prefix: string,names: readonly string[])=>names.map((name,i)=>button(prefix+'-'+(i+1),name)).join('');
  const pad='<article class="ship-study" hidden></article>';
  const back=button('back');
  switch(mode) {
    case 'trace': return pad+group('sheet',['Coast','Depths','Night'])+
      `<div class="ship-rotation">${button('turn-1','−5°')}<input aria-label="Tracing angle in degrees" type="range" min="-180" max="180">${button('turn-2','+5°')}</div>`+
      button('lift','Lift sheet')+button('detail','Large print')+back;
    case 'lens': return pad+group('sample',['Thread','Gilt','Water'])+button('mirror','Lamp')+
      button('enlarge','Magnify')+button('card','Turn card')+button('flat','Drawing')+back;
    case 'mess': return `<div class="ship-score" hidden><svg viewBox="0 0 132 40" role="img" aria-label="Six-note music strip">${TUNE.map((n,i)=>`<circle cx="${16+20*i}" cy="${29-2*n}" r="4"/>`).join('')}</svg></div>`+
      button('leaf','Open leaf')+button('cup','Set cup')+button('drawer','Open drawer')+button('wind','Wind music box')+button('back','Stand up');
    case 'tea': return button('orange','Orange peel')+button('mint','Mint')+button('pour','Pour')+button('serve','Serve')+button('refill','Refill')+back;
    case 'rest': return button('still','Still hammock')+button('back','Stand up');
  }
}

export function updateLivingPanel(s: ShipState,select: <T extends HTMLElement | SVGElement = HTMLElement>(q: string) => T,control: (name: string) => HTMLButtonElement,pressed: (name: string, on: boolean) => void) {
  const plate=()=>select('.ship-study');
  if(s.mode==='trace') {
    SHEETS.forEach((sheet,i)=>pressed('sheet-'+(i+1),s.chart===sheet));
    const slider=select<HTMLInputElement>('.ship-rotation input');
    slider.valueAsNumber=s.chartAngle;
    slider.disabled=control('turn-1').disabled=control('turn-2').disabled=s.chartLift;
    control('lift').textContent=s.chartLift?'Lay tracing':'Lift sheet';
    control('detail').textContent=s.chartDetail?'Table view':'Large print';
    plate().hidden=!s.chartDetail;
    if(s.chartDetail) {
      if(!plate().firstChild) plate().innerHTML=tracing();
      const overlay=select<SVGElement>('.ship-overlay');
      overlay.setAttribute('transform','rotate('+s.chartAngle+')');
      overlay.style.display=s.chartLift?'none':'';
      for(const sheet of overlay.querySelectorAll<SVGElement>('[data-sheet]')) sheet.style.display=sheet.dataset.sheet===s.chart?'':'none';
    }
  }
  if(s.mode==='lens') {
    SAMPLES.forEach((sample,i)=>pressed('sample-'+(i+1),s.specimen===sample));
    control('mirror').textContent=s.specimenLamp?'Use daylight':'Use lamp';
    control('enlarge').textContent=s.specimenZoom?'True size':'Magnify';
    control('card').textContent=s.specimenBack?'Card front':'Turn card';
    control('flat').textContent=s.flat?'Lens view':'Drawing';
    plate().hidden=!s.flat&&!s.specimenBack;
    if(!plate().hidden) {
      plate().classList.toggle('lit',s.specimenLamp);
      plate().innerHTML=specimenPlate(s);
    }
  }
  if(s.mode==='mess') {
    const ready=s.leaf===1 && s.leafOpen;
    control('leaf').textContent=s.leafOpen?'Fold leaf':'Open leaf';
    control('leaf').disabled=s.cup || !!s.drawer || s.drawerOpen;
    control('cup').textContent=s.cup?'Hang cup':'Set cup';
    control('cup').disabled=!ready || s.serving;
    control('drawer').textContent=s.drawerOpen?'Shut drawer':'Open drawer';
    control('drawer').disabled=!ready || s.music>=0;
    control('wind').disabled=!s.drawerOpen || s.drawer!==1 || s.music>=0;
    const score=select('.ship-score');
    score.hidden=!s.drawerOpen;
    [...score.querySelectorAll('circle')].forEach((n,i)=>n.classList.toggle('playing',i===noteIndex(s)));
  }
  if(s.mode==='tea') {
    for(const brew of ['mint','orange']) {
      pressed(brew,s.brew===brew);
      control(brew).disabled=s.returned || !!s.pour || s.pouring;
    }
    control('pour').disabled=s.returned || !!s.pour || s.pouring;
    control('serve').disabled=s.pour!==1 || s.serving || s.tray===1;
    control('refill').disabled=s.serving || (!s.pour && !s.pouring && !s.returned);
  }
  if(s.mode==='rest') {
    control('still').hidden=s.restReduced;
    control('still').textContent=s.still?'Allow sway':'Still hammock';
  }
}
