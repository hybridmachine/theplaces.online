import type {Page} from 'playwright';

// Draws one frame now (through the painterly pass where the tier has it) and reads pixels back from the canvas before it
// is presented. points: [[x, y], ...] in CSS pixels from the top left. Returns [r, g, b, a] per point and the backing size.
export const drawAndRead=(page: Page,points: number[][])=>page.evaluate(points=>{const s=window.__space,g=window.spaceFeature('renderer').getContext();
  if(s.passMode==='off'||!s.pass)window.spaceFeature('renderer').render(s.scene,s.camera);else s.pass.render(s.scene,s.camera);
  const k=g.drawingBufferWidth/innerWidth,read=([x,y]: number[])=>{const b=new Uint8Array(4);g.readPixels(Math.round(x*k),Math.round(g.drawingBufferHeight-1-y*k),1,1,g.RGBA,g.UNSIGNED_BYTE,b);return [...b];};
  return {pixels:points.map(read),width:g.drawingBufferWidth,height:g.drawingBufferHeight};},points);
export const luminance=([r,g,b]: number[])=>(.2126*r+.7152*g+.0722*b)/255;
export const differ=(a: number[],b: number[])=>a.some((v,i)=>Math.abs(v-b[i])>2);

// World points [x, y, z] → CSS pixels through the camera as it now stands (world → three is (x, z, −y)).
export const project=(page: Page,points: number[][])=>page.evaluate(points=>{const c=window.__space.camera;c.updateMatrixWorld();
  const e=c.matrixWorldInverse.elements,p=c.projectionMatrix.elements,m=(M: number[],a: number[])=>[0,1,2,3].map(r=>M[r]*a[0]+M[r+4]*a[1]+M[r+8]*a[2]+M[r+12]*a[3]);
  return points.map(([x,y,z])=>{const q=m(p,m(e,[x,z,-y,1]));return [(q[0]/q[3]+1)/2*innerWidth,(1-q[1]/q[3])/2*innerHeight];});},points);
// The living things are looked at in 1440 × 810 windows.
export const SHOT={width:1440,height:810};
export const onScreen=([x,y]: number[],margin=0)=>Number.isFinite(x)&&Number.isFinite(y)&&x>=margin&&y>=margin&&x<=SHOT.width-margin&&y<=SHOT.height-margin;
// Draws one frame and reads a square of pixels (side 2·half+1) round each CSS-pixel centre. With `hide` (names of objects in the
// scene) it draws again with them hidden, in the same call so the world has not moved, and returns that too; with `unripple` the
// lake's ring is taken away for the second draw (the next frame puts it back).
export const patchRead=(page: Page,centres: number[][],half: number,{hide=[],unripple=false}: {hide?: string[]; unripple?: boolean}={})=>page.evaluate(({centres,half,hide,unripple})=>{
  const s=window.__space,g=window.spaceFeature('renderer').getContext(),W=g.drawingBufferWidth,H=g.drawingBufferHeight,k=W/innerWidth;
  const draw=()=>{if(s.passMode==='off'||!s.pass)window.spaceFeature('renderer').render(s.scene,s.camera);else s.pass.render(s.scene,s.camera);};
  const read=()=>centres.map(([cx,cy])=>{const x0=Math.max(0,Math.round(cx*k)-half),y0=Math.max(0,Math.round(H-1-cy*k)-half),w=Math.min(W-x0,2*half+1),h=Math.min(H-y0,2*half+1);
    if(w<=0||h<=0)return null;const b=new Uint8Array(w*h*4);g.readPixels(x0,y0,w,h,g.RGBA,g.UNSIGNED_BYTE,b);return [...b];});
  draw();const on=read();let off=null;
  if(hide.length||unripple){const objects=hide.map(n=>s.scene.getObjectByName(n)).filter(o=>o!==undefined),was=objects.map(o=>o.visible);
    objects.forEach(o=>{o.visible=false;});if(unripple)window.spaceFeature('yard').setRipple(null);draw();off=read();objects.forEach((o,i)=>{o.visible=was[i];});}
  return {on,off,found:hide.map(n=>!!s.scene.getObjectByName(n))};},{centres,half,hide,unripple});
// How many pixels of two patches differ by more than 2 in any channel, and of how many.
export const changed=(a: number[] | null,b: number[] | null)=>{if(!a||!b)return {n:0,of:0};let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])>2||Math.abs(a[i+1]-b[i+1])>2||Math.abs(a[i+2]-b[i+2])>2)n++;return {n,of:a.length/4};};
export const changedAll=(as: (number[] | null)[],bs: (number[] | null)[])=>as.reduce((t,a,i)=>{const c=changed(a,bs[i]);return {n:t.n+c.n,of:t.of+c.of};},{n:0,of:0});
export const meanRgb=(a: number[] | null)=>{if (!a) throw new Error('Expected an on-screen pixel patch');const t=[0,0,0];for(let i=0;i<a.length;i+=4)for(let c=0;c<3;c++)t[c]+=a[i+c];return t.map(v=>v/(a.length/4));};
export const meanLuminance=(patches: (number[] | null)[])=>patches.reduce((t,a)=>t+luminance(meanRgb(a)),0)/patches.length;

// Draws one frame with SpaceView's own indoor draw (drawIndoors, which render calls: openWindows, then the rooms and the live
// views) and reads each box's pixels; with `flat` the views are left out (the shell's flat glass), with `hide` those named objects
// of the yard (or, failing that, of the rooms) are hidden for a second draw of the same frame.
export const indoorRead=(page: Page,boxes: number[][],{flat=false,hide=[]}: {flat?: boolean; hide?: string[]}={})=>page.evaluate(({boxes,flat,hide})=>{
  const s=window.__space,g=window.spaceFeature('renderer').getContext(),W=g.drawingBufferWidth,H=g.drawingBufferHeight,k=W/innerWidth;
  const draw=()=>s.drawIndoors({flat});
  const read=()=>boxes.map(([x0,y0,x1,y1])=>{const X=Math.round(x0*k),Y=Math.round(H-y1*k),w=Math.round((x1-x0)*k),h=Math.round((y1-y0)*k),p=new Uint8Array(w*h*4);g.readPixels(X,Y,w,h,g.RGBA,g.UNSIGNED_BYTE,p);return [...p];});
  const ids=draw(),on=read();let off=null;
  if(hide.length){const objects=hide.map(n=>s.scene.getObjectByName(n)??s.inside?.scene.getObjectByName(n)).filter(o=>o!==undefined),was=objects.map(o=>o.visible);objects.forEach(o=>{o.visible=false;});draw();off=read();objects.forEach((o,i)=>{o.visible=was[i];});}
  return {ids,on,off};},{boxes,flat,hide});

// Draws one indoor frame and reads one pixel at each CSS-pixel point (the grid for a frame's mean and for comparing two frames).
export const indoorPixels=(page: Page,points: number[][])=>page.evaluate(points=>{const s=window.__space,g=window.spaceFeature('renderer').getContext(),W=g.drawingBufferWidth,H=g.drawingBufferHeight,k=W/innerWidth;s.drawIndoors();
  return points.map(([x,y])=>{const b=new Uint8Array(4);g.readPixels(Math.min(W-1,Math.round(x*k)),Math.min(H-1,Math.max(0,Math.round(H-1-y*k))),1,1,g.RGBA,g.UNSIGNED_BYTE,b);return [...b];});},points);
