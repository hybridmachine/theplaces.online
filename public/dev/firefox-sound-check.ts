import {required} from '../../shared/guards.ts';
import {measureSoundMix,soundMixChecks} from './sound-mix-check.ts';
let report;
try{report={browser:navigator.userAgent,results:soundMixChecks(await measureSoundMix())};}
catch(error){report={browser:navigator.userAgent,error:(error instanceof Error ? error.stack : String(error))};}
required(document.querySelector('#results'), '#results').textContent=JSON.stringify(report,null,2);
await fetch('/result',{method:'POST',body:JSON.stringify(report)});
