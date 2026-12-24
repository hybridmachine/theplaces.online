import {required} from '../../shared/guards.ts';
import {Ambience} from '../sound.ts';
import {soundStudyFrame} from './sound-fixtures.ts';
import {distantReply} from '../ambient-score.ts';

// Render isolated production voices with native Web Audio. No audible playback,
// server writes, or OfflineAudioContext.suspend dependency (including Firefox).
export async function measureSoundMix(){
  const stems: Record<string, {peak: number; rms: number; maxWindowRms: number}>={};
  for(const name of ['water','lake','reply','breeze','cottage','rain']){
    const ctx=new OfflineAudioContext(2,24000*4,24000);
    const wrapper: import('../sound.ts').SoundContext={
      get currentTime(){return ctx.currentTime;},
      state:'running',destination:ctx.destination,sampleRate:ctx.sampleRate,
      createBuffer:ctx.createBuffer.bind(ctx),createBufferSource:()=>ctx.createBufferSource(),
      createOscillator:()=>ctx.createOscillator(),createGain:()=>ctx.createGain(),
      createBiquadFilter:()=>ctx.createBiquadFilter(),createStereoPanner:()=>ctx.createStereoPanner(),
      async resume(){},async suspend(){}
    };
    const audio=new Ambience({createContext:()=>wrapper,isHidden:()=>false,background:name==='water'});await audio.toggle();
    if(name==='reply'){
      const sample=soundStudyFrame('lake',1.8);const pending=required(sample.display.bird.pending,'study call');
      if(pending.kind!=='call') throw new Error('Expected a bird call');
      audio.pendingReply=required(distantReply({id:pending.id,phraseStart:required(pending.phraseStart,'phrase start')}),'reply');
      audio.syncReply({...sample.display,now:audio.pendingReply.start-200},1,0);
    }else{
      const sample=soundStudyFrame(name,1.8);audio.update(sample.light,sample.rain,sample.display);
    }
    const rendered=await ctx.startRendering(),data=rendered.getChannelData(0);let peak=0,squares=0,maxWindowRms=0,window=0;
    for(let i=0;i<data.length;i++){
      peak=Math.max(peak,Math.abs(data[i]));squares+=data[i]**2;window+=data[i]**2;
      if((i+1)%480===0){maxWindowRms=Math.max(maxWindowRms,Math.sqrt(window/480));window=0;}
    }
    audio.hold();stems[name]={peak,rms:Math.sqrt(squares/data.length),maxWindowRms};
  }
  return stems;
}

export function soundMixChecks(stems: Awaited<ReturnType<typeof measureSoundMix>>){
  return ['lake','reply','cottage','breeze','rain'].map(name=>{
    const ratio=stems[name].maxWindowRms/stems.water.maxWindowRms;
    return {name:`${name} detail stands above the lake background`,pass:ratio>(name==='breeze'?1.5:3),
      detail:{...stems[name],backgroundRms:stems.water.maxWindowRms,marginDb:20*Math.log10(ratio)}};
  });
}
