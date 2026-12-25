import {isRecord} from '../shared/guards.ts';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url)),directory=resolve(root,process.env.SOUND_VALIDATION_DIR||'docs/sound-validation');
await mkdir(directory,{recursive:true});
const profile=await mkdtemp(join(tmpdir(),'a-view-sound-firefox-'));
type FirefoxCheck = ReturnType<typeof import('../public/dev/sound-mix-check.ts').soundMixChecks>[number];
function isFirefoxCheck(value: unknown): value is FirefoxCheck {
  if (!isRecord(value) || typeof value.name !== 'string' || typeof value.pass !== 'boolean') return false;
  const {detail} = value;
  return isRecord(detail) && ['peak','rms','maxWindowRms','backgroundRms','marginDb'].every(k=>typeof detail[k]==='number');
}
const holds=new Set<import('node:http').ServerResponse>();
const response: {result?: {error: string} | {results: FirefoxCheck[]}}={};
const pixel=Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64');
const release=(res: import('node:http').ServerResponse)=>{res.writeHead(200,{'Content-Type':'image/gif'});res.end(pixel);};
const server=createServer(async(req,res)=>{
  try{
    const pathname=new URL(req.url ?? '/','http://localhost').pathname;
    if(pathname==='/result'&&req.method==='POST'){
      let body='';for await(const chunk of req){body+=chunk;if(body.length>20000)throw new Error('Oversized test result');}
      const result: unknown=JSON.parse(body);
      if (!result || typeof result !== 'object') throw new Error('Invalid report');
      if ('error' in result && typeof result.error === 'string') response.result = {error: result.error};
      else if ('results' in result && Array.isArray(result.results) && result.results.every(isFirefoxCheck)) response.result = {results: result.results};
      else throw new Error('Missing check results');await writeFile(join(directory,'firefox-results.json'),JSON.stringify(result,null,2)+'\n');
      res.end('ok');for(const waiting of holds)release(waiting);holds.clear();return;
    }
    if(req.method!=='GET'){res.writeHead(405);res.end();return;}
    if(pathname==='/wait.gif'){
      // Firefox's screenshot CLI waits for window.load, but not module awaits.
      // Hold a tiny image until the offline-rendered results have been saved.
      if(response.result)release(res);else holds.add(res);return;
    }
    if(pathname==='/'){
      res.writeHead(200,{'Content-Type':'text/html'});res.end(`<!doctype html><html><meta charset="utf-8"><title>Firefox sound check</title>
<style>body{margin:32px;background:#18281e;color:#edf0dc;font:16px/1.5 monospace}pre{white-space:pre-wrap}</style>
<h1>Firefox sound signal checks</h1><img src="/wait.gif" hidden><pre id="results">Rendering…</pre>
<script type="module" src="/dev/firefox-sound-check.js"></script></html>`);return;
    }
    const folder=resolve(root,'dist',pathname.startsWith('/shared/')?'shared':'public');
    const path=resolve(folder,decodeURIComponent(pathname.slice(pathname.startsWith('/shared/')?8:1)));
    if(!path.startsWith(folder+sep)){res.writeHead(403);res.end();return;}
    const body=await readFile(path);res.writeHead(200,{'Content-Type':'text/javascript'});res.end(body);
  }catch(error){res.writeHead(500);res.end(error instanceof Error ? error.message : String(error));}
});
await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
const address=server.address();
if(!address || typeof address==='string') throw new Error('Missing Firefox test server address');
const child=spawn(process.env.FIREFOX_EXECUTABLE||'C:\\Program Files\\Mozilla Firefox\\firefox.exe',[
  '--headless','--no-remote','--profile',profile,'--screenshot',join(directory,'firefox-signal-check.png'),'--window-size','1200,1200',`http://127.0.0.1:${address.port}/`
],{windowsHide:true,stdio:['ignore','pipe','pipe']});
let log='';child.stdout.on('data',chunk=>{log+=chunk;});child.stderr.on('data',chunk=>{log+=chunk;});
const timer=setTimeout(()=>{child.kill();server.closeAllConnections();},45000);
try{
  const code=await new Promise((resolve,reject)=>{child.once('exit',resolve);child.once('error',reject);});
  const {result} = response;
  if (result && 'error' in result) throw new Error(result.error);
  if (code !== 0 || !result) throw new Error(log || 'Firefox did not finish rendering');
  for(const check of result.results)console.log(`${check.pass?'PASS':'FAIL'} Firefox: ${check.name} (${check.detail.marginDb.toFixed(1)} dB)`);
  if(result.results.some(check=>!check.pass))process.exitCode=1;
}finally{clearTimeout(timer);server.closeAllConnections();server.close();}
