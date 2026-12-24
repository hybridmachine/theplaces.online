import {required} from '../../shared/guards.ts';
import {measureSoundMix,soundMixChecks} from './sound-mix-check.ts';
try{
  const results=soundMixChecks(await measureSoundMix());
  required(document.querySelector('#results'), '#results').textContent=(results.every(r=>r.pass)?'PASS':'FAIL')+'\n'+navigator.userAgent+'\n\n'+results.map(r=>`${r.pass?'PASS':'FAIL'} ${r.name}\n  Peak: ${r.detail.peak.toFixed(4)} · Detail margin: ${r.detail.marginDb.toFixed(1)} dB`).join('\n\n');
}catch(error){required(document.querySelector('#results'), '#results').textContent='FAIL\n'+(error instanceof Error ? error.stack : String(error));}
