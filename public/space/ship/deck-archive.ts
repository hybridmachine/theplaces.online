import type {DeckBatch} from './model.ts';
import {isRecord, required, safeInteger} from '../../../shared/guards.ts';
// Generated from the recipes by scripts/prepare-ship-decks.ts. Pin both
// the cache key and the response so stale geometry cannot change a pick.
export const DECK_INTEGRITY='sha256-TjbxwI+N6XnKerGD7Zv4wtZoop/aiKrh/XDwqpP6eXs=';

export function loadDecks() {
  return loadArchive('decks.bin',DECK_INTEGRITY,unpack);
}

export async function loadArchive<T>(file: string,integrity: string,unpack: (data: ArrayBuffer) => T) {
  if(!globalThis.DecompressionStream) return null;
  try {
    const start=performance.now();
    // Integrity checking completes transfer before fetch resolves.
    const response=await fetch('/assets/lakeside-ship-v1/'+file+'?v='+integrity.slice(7,19),{integrity});
    if(!response.ok) return null;
    const source=await response.arrayBuffer(),begin=performance.now();
    // The pinned gzip stream declares its uncompressed length in the
    // trailer. Inflate straight into the transferable buffer, avoiding
    // an extra copy of the entire ship at the end of the stream.
    const size=new DataView(source).getUint32(source.byteLength-4,true);
    if(size>32*1024*1024) return null;
    const destination=new Uint8Array(size);
    let offset=0;
    const stream=required(new Response(source).body, 'archive stream').pipeThrough(new DecompressionStream('gzip'));
    for await(const chunk of stream) {
      destination.set(chunk,offset);
      offset+=chunk.length;
    }
    if(offset!==size) return null;
    const data=destination.buffer;
    const inflateMs=performance.now()-begin;
    const buffers=unpack(data),end=performance.now();
    const e=performance.getEntriesByType('resource').findLast(e=>e.name===response.url) as PerformanceResourceTiming;
    const timing=e&&{request:e.responseStart-e.requestStart,transfer:e.responseEnd-e.responseStart,network:e.transferSize};
    const bytes=e?.encodedBodySize||Number(response.headers.get('Content-Length'));
    return {buffers,ms:end-begin,begin,end,inflateMs,fetchMs:begin-start,bytes,timing};
  } catch {
    // A missing, stale or corrupt cache falls back to the same recipes.
    return null;
  }
}

export function restoreIndex(index: Uint16Array | Uint32Array) {
  let sum=0;
  for(let i=0;i<index.length;i++) index[i]=sum+=index[i];
}

type BatchHeader = Pick<DeckBatch,'room'|'finish'|'surface'|'part'|'key'> & {
  vertices: number; indices: number; bounds: number[];
};

// The header determines byte offsets into a single, transferred ArrayBuffer.
function isHeader(row: unknown): row is BatchHeader {
  return isRecord(row) && typeof row.key==='string' && typeof row.finish==='string' &&
    typeof row.part==='string' && (row.room===null || typeof row.room==='string') &&
    (row.surface===null || typeof row.surface==='string') &&
    safeInteger(row.vertices) && row.vertices>0 && safeInteger(row.indices) && row.indices>0 &&
    Array.isArray(row.bounds) && row.bounds.length===7 && row.bounds.every(Number.isFinite);
}

// Use views into a single backing store. Transfer it once to Three.js.
function unpack(data: ArrayBuffer) {
  const size=new Uint32Array(data,0,1)[0];
  const batches: unknown=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,size)));
  if(!Array.isArray(batches) || !batches.every(isHeader)) throw new TypeError('Invalid deck metadata');
  let offset=4+size+(4-size%4)%4;
  const buffers: DeckBatch[]=[];
  for(const {vertices,indices,...batch} of batches) {
    const Index=vertices>=65536?Uint32Array:Uint16Array;
    const index=new Index(data,offset,indices);
    offset+=index.byteLength+index.byteLength%4;
    restoreIndex(index);
    const attribute=(size: number)=>{
      const values=new Float32Array(data,offset,vertices*size);
      offset+=values.byteLength;
      return values;
    };
    buffers.push({...batch,index,position:attribute(3),normal:attribute(3),color:attribute(3),
      uv:attribute(2),light:attribute(4)});
  }
  const mask=new Uint8Array(data,offset);
  if(mask.length!==768*128*4) throw new RangeError('Incomplete deck template');
  required(buffers.find(b=>b.finish==='stencil'), 'stencil mask').mask=mask;
  return buffers;
}
