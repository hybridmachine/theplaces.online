import {required} from '../shared/guards.ts';
import type {LayerFrame, Scene, SkyFrame, Preview, CottagePose} from './painting-types.ts';
import type {Calendar as Cal, Weather as Wind} from '../shared/world.ts';
import type {WorldState} from '../shared/world-state.ts';
import type {Surface} from '../shared/surface-weather.ts';

import { birdPose, clamp, hash, mix, mod, SCENES, viewConditions } from '/shared/world.js';
import { loadImage, loadSkyAssets, SkyRenderer } from './sky-renderer.ts';
import { FoliageRenderer, loadFoliageAssets } from './foliage-renderer.ts';
import { sampleFoliage } from '/shared/foliage.js';
import {loadWeatherAssets, WeatherRenderer} from './weather-renderer.ts';
import {sampleSurface, surfaceFixture, dripPose} from '/shared/surface-weather.js';
import {loadCottageAssets, CottageRenderer} from './cottage-renderer.ts';
import {sampleCottage, cottageFixture, smokePuffs} from '/shared/cottage.js';
import {sampleBird} from '/shared/bird.js';
import {BirdRenderer} from './bird-renderer.ts';
import {sampleCoincidence} from '/shared/coincidences.js';

export class Painting {
  scene: Scene;
  canvas: HTMLCanvasElement;
  lifeCanvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  pan: number;
  fallback: HTMLImageElement | null;
  ready: boolean;
  generation: number;
  disposed: boolean;
  birdRenderer: BirdRenderer;
  birdActive: boolean;
  media: MediaQueryList;
  motion: boolean;
  frozenMotion: number | null;
  lastMotion: number | null;
  frozenCelestial: number | null;
  lastCelestial: number | null;
  celestialStudy: string | null;
  motionChanged: (e:MediaQueryListEvent) => void;
  resize: () => void;
  declare width: number;
  declare height: number;
  declare dpr: number;
  declare artWidth: number;
  declare artHeight: number;
  declare scale: number;
  declare crop: number[];
  contextLost: (e:Event) => void;
  declare weatherRenderer: WeatherRenderer | null;
  declare pendingWeather: HTMLImageElement[] | null;
  declare surfaceState: Surface | null;
  declare cottageRenderer: CottageRenderer | null;
  declare pendingCottage: HTMLImageElement[] | null;
  declare cottageActive: boolean;
  declare renderer: SkyRenderer | null;
  declare foliageRenderer: FoliageRenderer | null;
  declare intactForeground: HTMLImageElement[] | null;
  declare pendingFoliage: HTMLImageElement[] | null;
  declare foliageState: ReturnType<FoliageRenderer['draw']> | null;
  contextRestored: () => void;
  declare offset: number[];
  declare foliageFailure: string | null;
  declare completeFrame: boolean;
  declare foliageTask: Promise<void>;
  declare weatherFailure: string | null;
  declare weatherTask: Promise<void>;
  declare cottageFailure: string | null;
  declare cottageTask: Promise<void>;
  declare fallbackImages: Promise<PromiseSettledResult<HTMLImageElement>[]> | null;
  declare gl: WebGLRenderingContext | null;
  declare failure: string | null;
  declare coincidenceActive: boolean;
  declare cottagePose: CottagePose | null;
  declare cloudState: ReturnType<SkyRenderer['draw']>;
  declare celestialState: SkyRenderer['celestialPose'];
  declare birdPose: ReturnType<typeof sampleBird>;

  get captureKind() { return 'painting'; }
  get captureScene() { return this.scene; }
  constructor(canvas: HTMLCanvasElement, lifeCanvas: HTMLCanvasElement, { scene = SCENES[0], fallback = document.querySelector<HTMLImageElement>('#fallback') }: {scene?:Scene; fallback?:HTMLImageElement | null} = {}) {
    this.canvas=canvas;this.lifeCanvas=lifeCanvas;this.ctx=required(lifeCanvas.getContext('2d'), 'bird painting context');this.pan=.38;
    this.scene=scene;this.fallback=fallback;this.ready=false;this.generation=0;this.disposed=false;
    this.birdRenderer=new BirdRenderer(scene.birdLife??null);this.birdActive=false;
    this.media=matchMedia('(prefers-reduced-motion: reduce)');this.motion=!this.media.matches;
    this.frozenMotion=null;this.lastMotion=null;
    this.frozenCelestial=null;this.lastCelestial=null;this.celestialStudy=null;
    this.motionChanged=event=>{
      this.motion=!event.matches;
      this.frozenMotion=this.motion?null:this.lastMotion;
      this.frozenCelestial=this.motion?null:this.lastCelestial;
    };
    this.media.addEventListener('change',this.motionChanged);
    this.resize=()=>{
      this.width=innerWidth;this.height=innerHeight;
      const dpr=Math.min(devicePixelRatio||1,1.6);
      for(const c of [canvas,lifeCanvas]) { c.width=Math.round(this.width*dpr);c.height=Math.round(this.height*dpr); }
      this.dpr=dpr;this.ctx.setTransform(dpr,0,0,dpr,0,0);
      const scale=Math.max(this.width/this.scene.width,this.height/this.scene.height);
      this.artWidth=this.scene.width*scale;this.artHeight=this.scene.height*scale;this.scale=scale;
      this.crop=[this.width/this.artWidth,this.height/this.artHeight];this.updateCrop();
    };
    this.contextLost=event=>{
      event.preventDefault();this.generation++;this.ready=false;
      this.hideGPU();this.ctx.clearRect(0,0,this.width,this.height);
      this.weatherRenderer?.dispose();this.weatherRenderer=null;this.pendingWeather=null;this.surfaceState=null;
      this.cottageRenderer?.dispose();this.cottageRenderer=null;this.pendingCottage=null;this.cottageActive=false;
      this.renderer?.dispose();this.renderer=null;this.foliageRenderer?.dispose();this.foliageRenderer=null;this.intactForeground=null;this.pendingFoliage=null;this.foliageState=null;
    };
    this.contextRestored=()=>{if(!this.disposed)this.init();};
    addEventListener('resize',this.resize);
    canvas.addEventListener('webglcontextlost',this.contextLost);
    canvas.addEventListener('webglcontextrestored',this.contextRestored);
    this.resize();
  }
  hideGPU(){this.canvas.classList.remove('ready');this.canvas.style.visibility='hidden';}
  updateCrop(){this.offset=[(1-this.crop[0])*this.pan,(1-this.crop[1])*.5];if(this.fallback)this.fallback.style.objectPosition=`${this.pan*100}% 50%`;}
  panBy(dx: number){if(this.artWidth>this.width+10){this.pan=clamp(this.pan-dx/(this.artWidth-this.width));this.updateCrop();}}
  point(x: number,y: number): [number, number]{return [(x-this.offset[0])*this.artWidth,(y-this.offset[1])*this.artHeight];}
  async init(){
    if(this.disposed)return;
    const generation=++this.generation;
    this.ready=false;this.hideGPU();this.renderer?.dispose();this.renderer=null;
    this.foliageRenderer?.dispose();this.foliageRenderer=null;this.intactForeground=null;this.foliageFailure=null;this.completeFrame=false;
    this.pendingFoliage=null;this.foliageState=null;this.foliageTask=Promise.resolve();
    this.weatherRenderer?.dispose();this.weatherRenderer=null;this.pendingWeather=null;this.surfaceState=null;this.weatherFailure=null;this.weatherTask=Promise.resolve();
    this.cottageRenderer?.dispose();this.cottageRenderer=null;this.pendingCottage=null;this.cottageFailure=null;this.cottageActive=false;this.cottageTask=Promise.resolve();
    // Original plates load independently; sky failure cannot reject this fallback.
    this.fallbackImages??=Promise.allSettled([loadImage(this.scene.assets.day),loadImage(this.scene.assets.night)]);
    try{
      const gl=this.canvas.getContext('webgl',{alpha:false,antialias:false,powerPreference:'low-power'});this.gl=gl;
      if(!gl||gl.isContextLost())return;
      // Start both loads, but optional foliage must never delay the intact sky.
      // Catch immediately: foliage may reject before the sky has finished.
      const foliageLoad=loadFoliageAssets(this.scene).then(images=>({images,error:undefined}),(error: unknown)=>({error,images:undefined}));
      const weatherLoad=loadWeatherAssets(this.scene).then(images=>({images,error:undefined}),(error: unknown)=>({error,images:undefined}));
      const cottageLoad=loadCottageAssets(this.scene).then(images=>({images,error:undefined}),(error: unknown)=>({error,images:undefined}));
      const images=await loadSkyAssets(this.scene);
      if(this.disposed||generation!==this.generation||gl.isContextLost())return;
      this.intactForeground=images.slice(0,2);
      this.renderer=new SkyRenderer(gl,this.scene,images);
      this.ready=true;this.failure=null;
      this.cottageTask=cottageLoad.then(({images,error})=>{
        if(this.disposed||generation!==this.generation||gl.isContextLost()||!this.ready)return;
        if(error)this.cottageFailure=error instanceof Error ? error.message : String(error);else if(images)this.pendingCottage=images;
      });
      this.weatherTask=weatherLoad.then(({images,error})=>{
        if(this.disposed||generation!==this.generation||gl.isContextLost()||!this.ready)return;
        if(error)this.weatherFailure=error instanceof Error ? error.message : String(error);
        else if(images)this.pendingWeather=images;
      });
      this.foliageTask=foliageLoad.then(({images,error})=>{
        if(this.disposed||generation!==this.generation||gl.isContextLost()||!this.ready)return;
        if(error)this.foliageFailure=error instanceof Error ? error.message : String(error);
        // Stage CPU assets only. The repaired base and foliage are activated
        // together inside the next complete render, never between frames.
        else if(images)this.pendingFoliage=images;
      });
      // Visibility is committed only by the first successful complete render.
    }catch(error){
      if(generation===this.generation&&!this.disposed){this.renderer?.dispose();this.renderer=null;this.dropFoliage();this.failure=error instanceof Error ? error.message : String(error);this.hideGPU();console.warn('Dynamic sky unavailable; using original painting.',error);}
    }
  }
  dropFoliage(){this.foliageRenderer?.dispose();this.foliageRenderer=null;this.intactForeground=null;}
  restoreIntactForeground(error: unknown){
    this.foliageFailure=error instanceof Error ? error.message : String(error);this.foliageRenderer?.dispose();this.foliageRenderer=null;this.foliageState=null;
    if (this.renderer && this.intactForeground) this.renderer.replaceForeground(this.intactForeground);
  }
  render(snapshot: {world: Partial<Pick<WorldState, 'action'|'environment'|'bird'|'cottage'|'coincidences'>> & {epoch:number; nest?:Partial<WorldState['nest']>}} | null,now: number,study: string | null=null,preview: Preview | null=null){
    if(this.disposed||!snapshot)return;
    this.coincidenceActive=false;
    const epoch=snapshot.world.epoch;
    const {calendar:c,weather:w}=preview?.conditions??viewConditions(epoch,now,study);
    // A deliberate study selection may choose a new still sky in reduced motion.
    if(study!==this.celestialStudy){this.frozenCelestial=null;this.celestialStudy=study;}
    if(!this.motion&&this.frozenCelestial===null)this.frozenCelestial=c.total;
    const celestialTime=preview?.celestialTime??(this.motion?c.total:this.frozenCelestial ?? c.total);
    this.lastCelestial=celestialTime;
    const realSeconds=preview?.realSeconds??(now-epoch)/1000;
    if(!this.motion&&this.frozenMotion===null)this.frozenMotion=realSeconds;
    const motionSeconds=preview?.motionSeconds??(this.motion?realSeconds:this.frozenMotion ?? realSeconds);
    this.lastMotion=motionSeconds;
    this.surfaceState=preview?.surface??(study?surfaceFixture(study):snapshot.world.environment ? sampleSurface(snapshot.world.environment,epoch,now) : null);
    this.cottagePose=preview?.cottagePose??(study?cottageFixture(study):sampleCottage(snapshot.world.cottage,now,{reducedMotion:!this.motion}));
    this.cottageActive=false;
    // Keep fallback illumination current during startup, failures and context loss.
    const url=c.light>.5?this.scene.assets.day:this.scene.assets.night;
    if(this.fallback&&this.fallback.getAttribute('src')!==url)this.fallback.src=url;
    if(this.ready&&this.renderer&&this.gl&&!this.gl.isContextLost()){
      if(this.pendingFoliage&&!preview?.debug){
        const images=this.pendingFoliage;this.pendingFoliage=null;
        try{
          this.foliageRenderer=new FoliageRenderer(this.gl,this.scene,images.slice(2));
          this.renderer.replaceForeground(images.slice(0,2));
          if(this.gl.getError()!==this.gl.NO_ERROR)throw new Error('Foliage foreground upload failed');
          this.completeFrame=false;
        }catch(error){this.restoreIntactForeground(error);}
      }
      const skyOptions={calendar:c,weather:w,realSeconds,motionSeconds,crop:this.crop,offset:this.offset,
        ripple:this.motion&&this.scene.coincidences?sampleCoincidence(preview?.coincidence?.state??(!study?snapshot.world.coincidences:null),preview?.coincidence?.now??now,this.scene.coincidences):null,
        celestialTime,camera:preview?.camera,moon:preview?.moon,debug:preview?.debug,visibleLayers:preview?.visibleLayers};
      this.cloudState=this.renderer.draw(skyOptions);
      this.celestialState=this.renderer.celestialPose;
      if(this.pendingWeather&&!preview?.debug){
        const images=this.pendingWeather;this.pendingWeather=null;
        try{this.weatherRenderer=new WeatherRenderer(this.gl,this.scene,images);}
        catch(error){this.weatherFailure=error instanceof Error ? error.message : String(error);}
      }
      if(this.pendingCottage&&!preview?.debug){
        const images=this.pendingCottage;this.pendingCottage=null;
        try{this.cottageRenderer=new CottageRenderer(this.gl,this.scene,images);}
        catch(error){this.cottageFailure=error instanceof Error ? error.message : String(error);}
      }
      if(!preview?.debug)this.drawDetails(skyOptions);
      if(this.foliageRenderer&&!preview?.debug){
        try{
          this.foliageState=this.foliageRenderer.draw({calendar:c,weather:w,motionSeconds,crop:this.crop,offset:this.offset,
            windOverride:preview?.foliageWind,rest:preview?.foliageRest,only:preview?.foliageOnly});
          if(!this.completeFrame&&this.gl.getError()!==this.gl.NO_ERROR)throw new Error('Foliage frame failed');
        }catch(error){
          this.restoreIntactForeground(error);
          this.cloudState=this.renderer.draw(skyOptions);
          this.drawDetails(skyOptions);
        }
      }
      if(!preview?.debug)this.completeFrame=true;
      this.canvas.style.visibility='visible';this.canvas.classList.add('ready');
      this.coincidenceActive=!!this.renderer.rippleActive;
    }
    const seconds=motionSeconds;
    this.ctx.clearRect(0,0,this.width,this.height);
    this.birdActive=false;
    this.birdPose=null;
    if(!preview?.debug){
      if(this.motion){
        if(this.cottageActive&&!study)this.drawHearthSmoke(snapshot.world.cottage,epoch,now,c);
        this.drawReeds(c,w,seconds);
      }
      if (snapshot.world.nest) this.drawNest(snapshot.world.nest,c);
      const bird=preview?.bird??(!study&&snapshot.world.bird?{state:snapshot.world.bird,now}:null);
      if(bird){
        this.birdPose=sampleBird(bird.state,snapshot.world.action ?? null,bird.now,{reducedMotion:!this.motion});
        if(!(this.birdPose && 'legacy' in this.birdPose && this.birdPose.legacy&&c.elevation<-.12))this.birdActive=this.birdRenderer.draw(this.ctx,this.birdPose,c.light,(x,y)=>this.point(x,y),this.scale,{motion:this.motion});
      }else if(!study)this.drawBird(snapshot.world.action ?? null,now,c,seconds);
      if(this.motion&&!study)this.drawDistantBirds(c,seconds);
      if(w.rain>.05)this.drawRain(w,seconds,c);
      if(this.motion&&this.weatherRenderer&&this.surfaceState)this.drawDrips(this.surfaceState,w,seconds,c);
    }
    return {calendar:c,weather:w};
  }
  dispose(){
    if(this.disposed)return;
    this.disposed=true;this.generation++;this.ready=false;this.hideGPU();
    removeEventListener('resize',this.resize);this.media.removeEventListener('change',this.motionChanged);
    this.canvas.removeEventListener('webglcontextlost',this.contextLost);this.canvas.removeEventListener('webglcontextrestored',this.contextRestored);
    this.renderer?.dispose();this.renderer=null;this.foliageRenderer?.dispose();this.foliageRenderer=null;this.intactForeground=null;this.fallbackImages=null;this.pendingFoliage=null;this.foliageState=null;
    this.weatherRenderer?.dispose();this.weatherRenderer=null;this.pendingWeather=null;this.surfaceState=null;
    this.cottageRenderer?.dispose();this.cottageRenderer=null;this.pendingCottage=null;this.cottageActive=false;
    this.ctx.clearRect(0,0,this.width,this.height);
  }
  drawNest(nest: Partial<WorldState['nest']>,c: Cal){
    if(nest.materials === undefined) return;
    const ctx=this.ctx,[x,y]=this.point(this.scene.nest.x,this.scene.nest.y+.006),s=this.scale;
    ctx.save();ctx.translate(x,y);ctx.scale(s,s);ctx.globalAlpha=.75;ctx.lineWidth=.85;
    for(let i=0;i<nest.materials*3;i++){
      ctx.strokeStyle=i%3===0?'#b2a079':'#5f5940';ctx.globalAlpha=mix(.25,.85,c.light);ctx.beginPath();
      const a=hash(i+1),b=hash(i+99);ctx.moveTo(-10+a*8,-2+b*4);ctx.quadraticCurveTo(0,8+hash(i)*3,4+a*7,-1+b*3);ctx.stroke();
    }ctx.restore();
  }
  drawBird(action: WorldState['action'],now: number,c: Cal,seconds: number){
    if(c.elevation<-.12)return;
    const pose=birdPose(action,now);const [x,y]=this.point(pose.x,pose.y);
    const ctx=this.ctx;const size=this.scale*(pose.y>.5?.85:1);
    ctx.save();ctx.translate(x,y);ctx.scale(size*pose.direction,size);ctx.globalAlpha=mix(.55,.9,c.light);
    ctx.fillStyle='#4a4b3b';ctx.beginPath();ctx.ellipse(0,-2,5.3,3.1,-.1,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#736750';ctx.beginPath();ctx.ellipse(1,-1.4,3.6,2.3,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#393e32';ctx.beginPath();ctx.arc(4,-4,2.6,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.moveTo(5,-4.3);ctx.lineTo(8,-3.5);ctx.lineTo(5,-2.9);ctx.fill();
    ctx.beginPath();ctx.moveTo(-4,-2);ctx.lineTo(-10,-5);ctx.lineTo(-8,0);ctx.closePath();ctx.fill();
    if(pose.flying&&this.motion){
      const flap=Math.sin(seconds*37);ctx.fillStyle='#4b5041';ctx.beginPath();ctx.moveTo(-2,-3);ctx.quadraticCurveTo(-5,-8-flap*6,2,-12-flap*5);ctx.lineTo(4,-4);ctx.closePath();ctx.fill();
      ctx.globalAlpha*=.65;ctx.beginPath();ctx.moveTo(-1,-2);ctx.quadraticCurveTo(0,2+flap*7,6,5+flap*7);ctx.lineTo(3,-2);ctx.fill();
    }else{ctx.strokeStyle='#62573f';ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(0,1);ctx.lineTo(0,4);ctx.moveTo(3,1);ctx.lineTo(2,4);ctx.stroke();}
    ctx.fillStyle='#d9d5b7';ctx.beginPath();ctx.arc(5,-4.6,.6,0,Math.PI*2);ctx.fill();
    if(pose.carrying){ctx.strokeStyle='#a88e63';ctx.lineWidth=.6;ctx.beginPath();ctx.moveTo(7,-4);ctx.lineTo(13,1);ctx.stroke();}ctx.restore();
  }
  drawDistantBirds(c: Cal,seconds: number){
    if(c.light<.4)return;
    const cycle=Math.floor(seconds/135),t=mod(seconds,135);
    if(t>23)return;
    const ctx=this.ctx;
    for(let i=0;i<3;i++){
      const x=.52+t/23*.53-i*.035,y=.28+hash(cycle+20)*.1+i*.009+Math.sin(t*.3+i)*.008;
      const [px,py]=this.point(x,y);const wing=Math.sin(t*12+i)*3.5*this.scale;
      ctx.strokeStyle='#424b4899';ctx.lineWidth=.85*this.scale;ctx.beginPath();ctx.moveTo(px-4*this.scale,py-wing);ctx.quadraticCurveTo(px-2*this.scale,py,px,py+1);ctx.quadraticCurveTo(px+2*this.scale,py,px+4*this.scale,py-wing);ctx.stroke();
    }
  }
  drawDetails(skyOptions: SkyFrame & LayerFrame & {motionSeconds:number}){
    // If a pass partially draws and fails, repaint the intact base and retry
    // only the surviving layers. At most two optional passes can be removed.
    this.cottageActive=false;
    if(!this.renderer)return;
    for(const name of ['weather','cottage'] as const){
      const renderer=this[`${name}Renderer`];if(!renderer)continue;
      try{
        if (name==='weather') this.weatherRenderer?.draw({...skyOptions,surface:this.surfaceState});
        else {
          this.cottageRenderer?.draw({...skyOptions,pose:this.cottagePose});
          this.cottageActive=!!this.cottagePose;
        }
      }
      catch(error){
        this[`${name}Failure`]=error instanceof Error ? error.message : String(error);renderer.dispose();this[`${name}Renderer`]=null;
        this.cloudState=this.renderer.draw(skyOptions);this.drawDetails(skyOptions);return;
      }
    }
  }
  drawHearthSmoke(cottage: unknown,epoch: number,now: number,c: Cal){
    const ctx=this.ctx,[x,y]=this.point(this.scene.cottage.chimney[0], this.scene.cottage.chimney[1]);
    for(const puff of smokePuffs(cottage,epoch,now)){
      const px=x+puff.x*this.scale,py=y+puff.y*this.scale,r=puff.r*this.scale;
      const g=ctx.createRadialGradient(px,py,0,px,py,r);
      g.addColorStop(0,`rgba(209,206,188,${puff.alpha*(.3+.7*c.light)})`);g.addColorStop(1,'rgba(209,206,188,0)');ctx.fillStyle=g;ctx.fillRect(px-r,py-r,r*2,r*2);
    }
  }
  drawReeds(c: Cal,w: Wind,seconds: number){
    const ctx=this.ctx;
    for(let i=0;i<24;i++){
      const ux=.69+hash(i+132)*.24,uy=.92+hash(i+31)*.1;
      const [x,y]=this.point(ux,uy),height=(28+hash(i+63)*53)*this.scale;
      // Painted shore tufts now occupy this range; retain only the sparse reeds
      // farther east, driven by the same deterministic passing breeze.
      if(this.foliageRenderer&&ux<.865)continue;
      const bend=sampleFoliage(seconds,{id:`reed-${i}`,type:'grass',bounds:[ux*this.scene.width,uy*this.scene.height],maxDisplacement:3,exposure:.9},this.scene.foliage?.seed).bend*this.scale;
      ctx.strokeStyle=`rgba(${Math.round(55*c.light+21)},${Math.round(66*c.light+27)},${Math.round(33*c.light+20)},.42)`;ctx.lineWidth=.7*this.scale;ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+5*this.scale+bend,y-height*.5,x+8*this.scale+bend*2,y-height);ctx.stroke();
    }
  }
  drawRain(w: Wind,seconds: number,c: Cal){
    const ctx=this.ctx;ctx.lineWidth=.65;ctx.strokeStyle=`rgba(223,230,224,${.10+w.rain*.13})`;
    const count=Math.round(230*w.rain);
    ctx.beginPath();for(let i=0;i<count;i++){
      const x=mod(hash(i+811)*this.width+seconds*(11+hash(i)*8),this.width),y=mod(hash(i+328)*this.height+seconds*(240+hash(i+21)*160),this.height);
      ctx.moveTo(x,y);ctx.lineTo(x+2,y+7+hash(i)*5);
    }ctx.stroke();
  }
  drawDrips(surface: Surface,w: Wind,seconds: number,c: Cal){
    const ctx=this.ctx;
    for(const source of this.scene.surfaceWeather.drips){
      const pose=dripPose(seconds,source,surface.canopyStorage,w.rain);
      if(!pose)continue;
      const [x,y]=this.point(pose.x/this.scene.width,pose.y/this.scene.height);
      ctx.strokeStyle=`rgba(202,210,200,${pose.alpha*(.25+.75*c.light)})`;ctx.lineWidth=.7*this.scale;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+2.5*this.scale);ctx.stroke();
    }
  }
}
