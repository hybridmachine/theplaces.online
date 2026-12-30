import {hasKey, required} from '../shared/guards.ts';
import type {Channel, Phrase, Sample, SoundContext, SoundDisplay, Strike, Voice, VoiceOptions} from './sound-types.ts';
export type {SoundContext, SoundDisplay} from './sound-types.ts';

// Entirely synthesized ambience. Audio only starts after a deliberate user gesture.
import {validBirdState} from '../shared/bird.ts';
import {validCottageState} from '../shared/cottage.ts';
import {rustleLevel,distantReply} from './ambient-score.ts';

// Triggered by local actions or accepted strides, never by a repeating timer.
// Each partial gives delay, length, initial and final Hz, and gain.
// The home pull strikes twice. The higher watch bell gets a quieter neck echo.
const homeStrike=[[0,.84,639,636,.104],[0,.39,1542,1537,.064],[0,.14,2182,2181,.038]];
const shipNotes: Record<string, number[][]> = {
  lead:[[0,.41,1190,1162,.078],[0,.24,2844,2822,.034],[.04,.13,250,132,.071]],
  spoon:[[0,.33,1989,1971,.031],[.04,.19,2740,2723,.012]],
  footfall:[[0,.17,134,66,.067],[.03,.08,218,135,.027]],
  step:[[0,.095,148,68,.14],[.052,.063,282,190,.036]],
  rope:[[0,.13,344,176,.11],[.23,.12,318,167,.09]],
  shutter:[[0,.22,230,337,.055],[.18,.069,192,105,.11]],
  page:[[0,.12,710,420,.033],[.09,.095,548,225,.04]],
  glass:[[0,.21,1640,1628,.045],[0,.12,2270,2260,.03]],
  seat:[[0,.26,204,152,.047],[.012,.11,120,66,.11]],
  lantern:[[0,.08,902,854,.056],[.074,.096,602,597,.041]],
  reply:[[0,.6,781,782,.029],[.012,.42,1571,1572,.022]],
  home:[...homeStrike,...homeStrike.map(([delay,...note])=>[delay+.32,...note])],
  bell:[[0,1.25,844,841,.103],[0,.47,1980,1975,.056],[.43,.91,842,840,.027],[.43,.24,1976,1973,.011]]
};
// Each pin on the music-box cylinder plucks a single tine. The local
// watch sends the pitch as it reaches each hole, with no audio look-ahead.
for(let semitone=0;semitone<=12;semitone++){
  const hz=523.25*2**(semitone/12);
  shipNotes['knock'+semitone]=[[0,.115,hz/2,hz*.47,.034],[0,.067,hz*1.5,hz*1.47,.013]];
  shipNotes['chime'+semitone]=[[0,.62,hz,hz*.999,.076],[0,.19,hz*2.01,hz*2,.024]];
}

// The jigsaw. A note is [delay, length, initial and final Hz, gain, rise], a brush of noise [delay, length, middle Hz, Q, gain, rise, 'noise'].
// All of it stays under the rain and the bird's call.
const PIECE_GAP=.06; // seconds in which two sounds of pieces are one
const puzzleSounds: Record<string, Strike[]> = {
  join:[[0,.1,452,408,.034,.003],[0,.055,1180,1096,.02,.002],[0,.026,2500,.9,.06,.0015,'noise']],
  rest:[[0,.075,196,134,.036,.004],[0,.024,980,.8,.034,.002,'noise']],
  // Card sliding on card, and then the pieces settling.
  tip:[[0,.13,1500,.11],[.09,.1,980,.085],[.2,.14,1750,.12],[.3,.09,1150,.075],[.37,.13,1420,.1],[.48,.08,900,.065],[.55,.11,1300,.07],[.64,.09,1020,.045]]
    .map(([delay,length,hz,gain]): Strike =>[delay,length,hz,.9,gain,length*.35,'noise']),
  // Four notes that come down and rest on the lowest.
  finish:[[0,440,.03],[.3,587.33,.026],[.62,493.88,.024],[.98,293.66,.026]]
    .flatMap(([delay,hz,gain]): Strike[] =>[[delay,1.02,hz,hz*.999,gain,.035],[delay,.5,hz*2,hz*1.998,gain*.2,.03]])
};

// The bag. Something is lifted, or it meets the floor.
const bagSounds: Record<'take' | 'set', Strike[]> = {
  take:[[0,.09,248,318,.022,.02]],
  set:[[0,.11,172,104,.04,.004],[0,.03,820,.8,.026,.002,'noise']]
};

// The captain's chess set. A piece is turned wood on wood, and one that has been taken goes into velvet. The bell is the watch bell, two strokes
// of it and quieter than the one on deck. Sand is a few grains at a time, asked for again and again while it runs.
export type ChessSound='move' | 'capture' | 'chirp' | 'bell' | 'sand';
const SAND_AT_ONCE=3;
const chessSounds: Record<ChessSound, Strike[]> = {
  move:[[0,.095,268,212,.04,.002],[0,.05,731,668,.017,.0015],[0,.02,1650,.8,.05,.001,'noise']],
  capture:[[0,.15,142,94,.034,.007],[0,.09,287,214,.013,.008],[0,.07,520,.6,.034,.009,'noise']],
  // Three quick notes, the last one falling.
  chirp:[[0,.075,2150,2780,.012,.014],[.095,.065,2350,3050,.011,.012],[.185,.13,2900,2050,.012,.014]],
  bell:[[0,844,.029],[.36,842,.025]].flatMap(([delay,hz,gain]): Strike[] =>[[delay,1.5,hz,hz*.997,gain,.003],[delay,.62,hz*2.346,hz*2.34,gain*.45,.002],[delay,.2,hz*3.28,hz*3.27,gain*.22,.002]]),
  // As one fades the next has come, so that it never quite stops.
  sand:[[0,.5,4300,.7,.0115,.12,'noise'],[.125,.5,3400,.8,.011,.12,'noise']]
};

// Even noise, two seconds of it, for the envelopes of all of them to shape.
function plainNoise(ctx: SoundContext){
  const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),data=buffer.getChannelData(0);let seed=2711;
  for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;data[i]=seed/2147483648-1;}
  return buffer;
}
function texturedNoise(ctx: SoundContext,kind: 'leaves' | 'rain'){
  const buffer=ctx.createBuffer(1,ctx.sampleRate*11,ctx.sampleRate),data=buffer.getChannelData(0);
  let seed=kind==='leaves'?941:173,until=0,age=0,length=1,level=0;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<data.length;i++){
    if(i>=until){
      age=0;length=ctx.sampleRate*(kind==='leaves'?.025+random()*.045:.012+random()*.025);
      until=i+length+ctx.sampleRate*(kind==='leaves'?random()*.025:.025+random()*.085);level=.35+random()*.65;
    }
    const envelope=age<length?Math.sin(Math.PI*age/length)**(kind==='leaves'?2:4):0;
    data[i]=(random()*2-1)*level*envelope;age++;
  }
  return buffer;
}
export class Ambience {
  enabled: boolean;
  context: SoundContext | null;
  transition: Promise<boolean> | null;
  createContext: () => SoundContext;
  isHidden: () => boolean;
  phraseNodes: Set<Phrase>;
  lastPhraseId: string | null;
  replyNodes: Set<Voice>;
  cottageNodes: Set<Voice>;
  pendingReply: ReturnType<typeof distantReply>;
  lastCottageId: string | null;
  shipNodes: Set<Voice>;
  ship: string | false;
  lastShipCue: Map<string, number>;
  puzzleNodes: Set<Voice>;
  sand: Voice[];
  lastPiece: {name: string; voices: Voice[]; time: number} | null;
  puzzleNoise: Sample | null;
  lastRustleAt: number;
  rustleTarget: number;
  lastGainAt: number;
  gainTarget: number | null;
  background: boolean;
  waterTarget: number | null;
  rainTarget: number;
  lastRainAt: number;
  declare master: Channel | undefined;
  declare water: Channel | undefined;
  declare rustle: Channel | undefined;
  declare rain: Channel | undefined;
  declare light: number | undefined;
  replyCallEndsAt: number;
  replyEnd: number;

  constructor({createContext=()=>{
    const AudioContext=globalThis.AudioContext||window.webkitAudioContext;
    if(!AudioContext)throw new Error('Audio is unavailable in this browser.');
    return new AudioContext();
  },isHidden=()=>document.hidden,background=true}: {createContext?: () => SoundContext; isHidden?: () => boolean; background?: boolean}={}){
    this.replyCallEndsAt=0;this.replyEnd=0;
    this.enabled=false;this.context=null;this.transition=null;
    this.createContext=createContext;this.isHidden=isHidden;
    this.phraseNodes=new Set();this.lastPhraseId=null;
    this.replyNodes=new Set();this.cottageNodes=new Set();this.pendingReply=null;this.lastCottageId=null;
    this.shipNodes=new Set();this.ship=false;this.lastShipCue=new Map();
    this.puzzleNodes=new Set();this.sand=[];this.lastPiece=null;this.puzzleNoise=null;
    this.lastRustleAt=-Infinity;this.rustleTarget=0;
    this.lastGainAt=-Infinity;this.gainTarget=null;
    this.background=background;this.waterTarget=null;this.rainTarget=0;this.lastRainAt=-Infinity;
  }
  toggle(){
    if(this.transition)return this.transition;
    // Coalesce repeated clicks while the browser is resuming or suspending audio.
    this.transition=this.applyToggle().finally(()=>{this.transition=null;});
    return this.transition;
  }
  async applyToggle(){
    if(this.enabled && this.context){
      this.hold();this.cancelVoices(this.puzzleNodes);await this.context.suspend();this.enabled=false;return false;
    }
    if(!this.context){
      const ctx=this.context=this.createContext();this.master=ctx.createGain();this.master.gain.value=.24;this.master.connect(ctx.destination);
      const buffer=ctx.createBuffer(1,ctx.sampleRate*7,ctx.sampleRate);const data=buffer.getChannelData(0);let previous=0,waterSeed=3829;
      for(let i=0;i<data.length;i++){
        waterSeed=(Math.imul(waterSeed,1664525)+1013904223)>>>0;
        previous=(previous+(waterSeed/2147483648-1)*.025)/1.025;
        const phase=i/data.length;
        data[i]=previous*3*(.25+.75*Math.sin(Math.PI*phase)**2);
      }
      const source=ctx.createBufferSource();source.buffer=buffer;source.loop=true;
      this.water=ctx.createGain();this.waterTarget=this.background ? .025 : 0;this.water.gain.value=this.waterTarget;
      const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=500;
      source.connect(filter);filter.connect(this.water);this.water.connect(this.master);source.start();
      // Short grains give leaves a crinkling texture and rain a light patter.
      const leafSource=ctx.createBufferSource(),leafFilter=ctx.createBiquadFilter();
      leafSource.buffer=texturedNoise(ctx,'leaves');leafSource.loop=true;leafFilter.type='bandpass';leafFilter.frequency.value=2400;leafFilter.Q.value=.65;
      this.rustle=ctx.createGain();this.rustle.gain.value=0;
      leafSource.connect(leafFilter);leafFilter.connect(this.rustle);this.connectAt(this.rustle,-.4);leafSource.start();
      const rainSource=ctx.createBufferSource(),rainFilter=ctx.createBiquadFilter();
      rainSource.buffer=texturedNoise(ctx,'rain');rainSource.loop=true;rainFilter.type='bandpass';rainFilter.frequency.value=3300;rainFilter.Q.value=.8;
      this.rain=ctx.createGain();this.rain.gain.value=0;
      rainSource.connect(rainFilter);rainFilter.connect(this.rain);this.connectAt(this.rain,.15);rainSource.start();
    }
    await this.context.resume();this.enabled=true;if(this.isHidden())await this.context.suspend();return true;
  }
  update(light: number,rain: number,display: SoundDisplay | null=null){
    this.light=light;
    const ship=display?.ship||false;
    if(!this.enabled||this.transition||this.context?.state!=='running'||this.isHidden()||!display?.active||
      !Number.isFinite(display.now)||!Number.isFinite(display.validUntil)||display.now>=display.validUntil)this.hold();
    // A live visit can briefly wait at a commit boundary while its lease is valid.
    // Keep only an already-heard call's candidate; no details play on held time.
    else if(display.waitingForCommit)this.hold({preserveReply:true});
    else if(ship){
      if(!this.ship)this.hold();
      this.ship=ship;
    }else{
      if(this.ship)this.silenceShip();
      this.syncBird(display);
      this.syncCottage(display);
      this.syncReply(display,light,rain);
      this.syncRustle(display,rain);
    }
    if(!this.enabled||this.context?.state!=='running')return;
    const time=this.context.currentTime,wet=Number.isFinite(rain)?Math.max(0,Math.min(1,rain)):0,target=.24+wet*.06;
    const outside=!ship?1:ship==='weather'||ship==='lookout'?.42:.14;
    for(const [name,value]of [['water',this.background ? .025*outside : 0],['rain',.6*wet*wet*outside]] as const){
      if(value===this[`${name}Target`])continue;
      if(name==='rain'&&(time-this.lastRainAt<.5||(value!==0&&Math.abs(value-this.rainTarget)<.001)))continue;
      const gain=required(this[name], name + ' gain').gain,current=gain.value;gain.cancelScheduledValues(0);gain.setValueAtTime(current,time);gain.setTargetAtTime(value,time,.15);this[`${name}Target`]=value;
      if(name==='rain')this.lastRainAt=time;
    }
    if(time-this.lastGainAt<.5||(this.gainTarget!==null&&Math.abs(target-this.gainTarget)<.001))return;
    const gain=required(this.master,'master gain').gain,current=gain.value;
    // Retain the current audible value, but replace the automation history.
    // Only one starting value and one target remain, even after hours of rendering.
    gain.cancelScheduledValues(0);gain.setValueAtTime(current,time);gain.setTargetAtTime(target,time,2);
    this.lastGainAt=time;this.gainTarget=target;
  }
  hold({preserveReply=false}={}){
    this.silenceShip();
    this.cancelBird();if(!preserveReply)this.pendingReply=null;
    this.cancelVoices(this.replyNodes);this.cancelVoices(this.cottageNodes);
    if(this.context&&this.rustle&&(this.rustleTarget!==0||this.rustle.gain.value!==0)){
      this.rustle.gain.cancelScheduledValues(0);this.rustle.gain.setValueAtTime(0,this.context.currentTime);
      this.rustleTarget=0;this.lastRustleAt=-Infinity;
    }
  }
  silenceShip(){
    this.ship=false;
    this.cancelVoices(this.shipNodes);
    this.lastShipCue.clear();
  }
  shipCue(name: string){
    if(!this.ship||!this.enabled||this.transition||this.context?.state!=='running'||this.isHidden()||
      !hasKey(shipNotes,name))return;
    const time=this.context.currentTime, last=this.lastShipCue.get(name)??-Infinity;
    if(time-last<(name==='step'?.19:.08)||this.shipNodes.size+shipNotes[name].length>16)return;
    this.lastShipCue.set(name,time);
    const bright=this.ship==='weather'||this.ship==='lookout';
    const wood=name.startsWith('knock')||['footfall','rope','step','page','seat','shutter'].includes(name);
    for(const [delay,duration,frequency,endFrequency,peak] of shipNotes[name]){
      this.voice(this.shipNodes,{time:time+delay,duration,frequency,endFrequency,peak,position:0,
        type:wood?'triangle':'sine',cutoff:wood?(bright?1400:750):3300});
    }
  }
  get canStrike(){return this.enabled&&!this.transition&&this.context?.state==='running'&&!this.isHidden();}
  // The visitor's own hands, not the world's: they sound in a paused view and a light study too, so hold() leaves them alone.
  puzzleCue(name?: string){
    if (!name) return;
    if(!this.canStrike||!this.context||!Object.hasOwn(puzzleSounds,name))return;
    const time=this.context.currentTime,piece=name==='join'||name==='rest',last=this.lastPiece,sounds=puzzleSounds[name],voices: Voice[]=[];
    const together=piece&&last&&time-last.time<PIECE_GAP;
    if(together&&(name==='rest'||last.name==='join')||this.puzzleNodes.size+sounds.length>24)return;
    const pitch=name==='join'?.981+Math.random()*.038:1;
    try{
      if(together)last.voices.forEach(voice=>this.hush(voice));
      for(const sound of sounds)voices.push(this.strike(time,sound,pitch));
      if(piece)this.lastPiece={name,time,voices};
    }catch{for(const voice of voices)this.releaseVoice(this.puzzleNodes,voice,true);}
  }
  // Their hands again, and so among the same voices.
  mementoCue(name: 'take' | 'set'){
    const sounds=bagSounds[name],voices: Voice[]=[];
    if(!this.canStrike||!this.context||this.puzzleNodes.size+sounds.length>24)return;
    try{for(const sound of sounds)voices.push(this.strike(this.context.currentTime,sound,1));}
    catch{for(const voice of voices)this.releaseVoice(this.puzzleNodes,voice,true);}
  }
  // The chess set is in their hands too. 'still' ends the sand at once.
  chessCue(name: ChessSound | 'still'){
    this.sand=this.sand.filter(voice=>this.puzzleNodes.has(voice));
    if(name==='still'){for(const voice of this.sand.splice(0))this.hush(voice);return;}
    const sounds=chessSounds[name],voices: Voice[]=[],isSand=name==='sand';
    if(!this.canStrike||!this.context||this.puzzleNodes.size+sounds.length>24||isSand&&this.sand.length>=SAND_AT_ONCE*sounds.length)return;
    const time=this.context.currentTime,pitch=name==='move'||name==='capture'?.97+Math.random()*.06:1;
    try{for(const sound of sounds)voices.push(this.strike(time,sound,pitch,isSand?Math.random()*1.5:undefined));if(isSand)this.sand.push(...voices);}
    catch{for(const voice of voices)this.releaseVoice(this.puzzleNodes,voice,true);}
  }
  // One sound that rises quickly and dies away, from nothing and back to nothing, so that neither end clicks.
  // `begin` is where in the noise it begins, or two alike would sound the same.
  strike(start: number,[delay,length,...sound]: Strike,pitch: number,begin=delay%1){
    const ctx=required(this.context,'audio context'),time=start+delay,noise=sound[4]==='noise',[from,to,peak,rise]=sound;
    const osc=noise?ctx.createBufferSource():ctx.createOscillator(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();
    if(!('frequency' in osc)){osc.buffer=this.puzzleNoise??=plainNoise(ctx);filter.type='bandpass';filter.frequency.value=from;filter.Q.value=to;}
    else{
      osc.type='sine';osc.frequency.setValueAtTime(from*pitch,time);osc.frequency.exponentialRampToValueAtTime(to*pitch,time+length);
      filter.type='lowpass';filter.frequency.value=3000;filter.Q.value=.5;
    }
    gain.gain.value=0;   // for hush(), in a browser that gives this back wherever the ramps have got to
    gain.gain.setValueAtTime(0,time);gain.gain.linearRampToValueAtTime(peak,time+rise);
    gain.gain.exponentialRampToValueAtTime(.0001,time+length*.96);gain.gain.linearRampToValueAtTime(0,time+length);
    osc.connect(filter);filter.connect(gain);gain.connect(required(this.master,'master gain'));
    if(!('frequency' in osc))osc.start(time,begin,length);else{osc.start(time);osc.stop(time+length);}
    const voice={osc,gain,filter};
    this.puzzleNodes.add(voice);osc.onended=()=>this.releaseVoice(this.puzzleNodes,voice);
    return voice;
  }
  hush(voice: Voice){
    if(!this.context||!this.puzzleNodes.delete(voice))return;
    const {osc,filter,gain}=voice,time=this.context.currentTime,level=gain.gain.value;
    gain.gain.cancelScheduledValues(0);gain.gain.setValueAtTime(level,time);gain.gain.linearRampToValueAtTime(0,time+.008);
    osc.onended=()=>{for(const node of [osc,filter,gain])node.disconnect();};
  }
  cancelBird(){
    // A canceled look-ahead must not leave an answer to an unheard call.
    if(this.context&&this.pendingReply&&this.context.currentTime<this.replyCallEndsAt)this.pendingReply=null;
    for(const nodes of this.phraseNodes)this.releasePhrase(nodes,true);
  }
  releasePhrase(nodes: Phrase,stop=false){
    if(!this.phraseNodes.delete(nodes))return;
    const {osc,gain}=nodes;osc.onended=null;
    if(stop){try{osc.stop();}catch{}}
    try{osc.disconnect();}catch{}
    try{gain.disconnect();}catch{}
  }
  syncBird(display: SoundDisplay){
    const action=display?.bird?.pending;
    if(!this.enabled||this.transition||this.context?.state!=='running'||this.isHidden()||!display?.active||
      display.birdActive===false||!display.bird||!validBirdState(display.bird)||action?.kind!=='call'||!Number.isFinite(display.now)||
      !Number.isFinite(display.validUntil)||action.end>display.validUntil){this.cancelBird();return;}
    if(action.id===this.lastPhraseId)return;
    this.cancelBird();
    const delay=(action.phraseStart-display.now)/1000;
    if(delay<0){this.lastPhraseId=action.id;return;}
    if(delay>.25)return; // Small look-ahead; never queue minutes of sound.
    this.lastPhraseId=action.id;
    this.phrase(this.context.currentTime+delay);
    this.replyCallEndsAt=this.context.currentTime+delay+.42;
    this.pendingReply=distantReply(action);
  }
  connectAt(node: Channel,position: number){
    // Older Web Audio implementations can safely render the same voice in mono.
    if(!this.context || !this.master) return null;
    if(!this.context.createStereoPanner){node.connect(this.master);return null;}
    const pan=this.context.createStereoPanner();pan.pan.value=position;node.connect(pan);pan.connect(this.master);return pan;
  }
  releaseVoice(set: Set<Voice>,voice: Voice,stop=false){
    if(!set.delete(voice))return;
    voice.osc.onended=null;
    if(stop){try{voice.osc.stop?.();}catch{}}
    for(const node of [voice.osc,voice.gain,voice.filter,voice.pan]){try{node?.disconnect();}catch{}}
  }
  cancelVoices(set: Set<Voice>){for(const voice of set)this.releaseVoice(set,voice,true);}
  voice(set: Set<Voice>,{time,duration,frequency,endFrequency,peak,position,cutoff,type='sine'}: VoiceOptions){
    const ctx=required(this.context,'audio context'),osc=ctx.createOscillator(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();
    osc.type=type;osc.frequency.setValueAtTime(frequency,time);osc.frequency.exponentialRampToValueAtTime(endFrequency,time+duration*.8);
    filter.type='lowpass';filter.frequency.value=cutoff;filter.Q.value=.5;
    gain.gain.setValueAtTime(0,time);gain.gain.linearRampToValueAtTime(peak,time+duration*.18);gain.gain.setValueAtTime(peak,time+duration*.5);gain.gain.exponentialRampToValueAtTime(.0001,time+duration*.95);gain.gain.linearRampToValueAtTime(0,time+duration);
    osc.connect(filter);filter.connect(gain);const pan=this.connectAt(gain,position),voice={osc,gain,filter,pan};
    set.add(voice);osc.onended=()=>this.releaseVoice(set,voice);osc.start(time);osc.stop(time+duration);
  }
  syncRustle(display: SoundDisplay,rain: number){
    if(!this.context || !this.rustle)return;
    const time=this.context.currentTime,target=rustleLevel(display.epoch,display.now,rain);
    if(time-this.lastRustleAt<.5||target===this.rustleTarget||(target!==0&&Math.abs(target-this.rustleTarget)<.001))return;
    const gain=this.rustle.gain,current=gain.value;
    gain.cancelScheduledValues(0);gain.setValueAtTime(current,time);gain.setTargetAtTime(target,time,.3);
    this.lastRustleAt=time;this.rustleTarget=target;
  }
  syncReply(display: SoundDisplay,light: number,rain: number){
    if(!this.context)return;
    if(this.replyNodes.size&&this.replyEnd>display.validUntil)this.cancelVoices(this.replyNodes);
    if(!Number.isFinite(light)||!Number.isFinite(rain)||light<.45||rain>.12){
      this.pendingReply=null;this.cancelVoices(this.replyNodes);return;
    }
    const reply=this.pendingReply;if(!reply)return;
    const delay=(reply.start-display.now)/1000;
    if(delay<0){this.pendingReply=null;return;}
    if(delay>.25||reply.end>display.validUntil)return;
    this.pendingReply=null;
    this.replyEnd=reply.end;
    const time=this.context.currentTime+delay;
    for(let i=0;i<2;i++)this.voice(this.replyNodes,{time:time+i*.27,duration:.21,frequency:1650+i*130,endFrequency:2200-i*100,peak:.13,position:.55,cutoff:3000});
  }
  syncCottage(display: SoundDisplay){
    if (!this.context) return;
    const action=display.cottage?.pending;
    if(display.cottageActive!==true||!display.cottage||!validCottageState(display.cottage)||action?.kind!=='casement'||action.end>display.validUntil){this.cancelVoices(this.cottageNodes);return;}
    if(action.id===this.lastCottageId)return;
    this.cancelVoices(this.cottageNodes);
    const delay=(action.motionStart-display.now)/1000;
    if(delay<0){this.lastCottageId=action.id;return;}
    if(delay>.25)return;
    this.lastCottageId=action.id;
    this.voice(this.cottageNodes,{time:this.context.currentTime+delay,duration:Math.min(1.1,(action.end-action.motionStart)/1000),
      frequency:action.target?320:440,endFrequency:action.target?470:285,peak:.18,position:.25,cutoff:1200,type:'triangle'});
  }
  phrase(time: number){
    const ctx=required(this.context,'audio context');
    for(let i=0;i<3;i++){
      const start=time+i*.13,osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='sine';
      osc.frequency.setValueAtTime(2000+i*220,start);osc.frequency.exponentialRampToValueAtTime(3200-i*200,start+.07);osc.frequency.exponentialRampToValueAtTime(2400,start+.12);
      gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(.16,start+.02);gain.gain.setValueAtTime(.16,start+.065);gain.gain.exponentialRampToValueAtTime(.0001,start+.15);
      const nodes={osc,gain};this.phraseNodes.add(nodes);
      osc.onended=()=>this.releasePhrase(nodes);
      osc.connect(gain);gain.connect(required(this.master,'master gain'));osc.start(start);osc.stop(start+.16);
    }
  }
  async visibility(){this.hold();if(this.isHidden())this.cancelVoices(this.puzzleNodes);if(this.transition)await this.transition;if(!this.context||!this.enabled)return;if(this.isHidden())await this.context.suspend();else await this.context.resume();}
}
