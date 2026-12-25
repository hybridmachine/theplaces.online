import {loadDecks} from './deck-archive.ts';
import {loadStudy} from './study-archive.ts';

async function prepare() {
  const cached=await loadDecks();
  if(cached) return cached;
  const {deckBuffers}=await import('./decks.ts');
  const begin=performance.now();
  const buffers=deckBuffers(),end=performance.now();
  return {buffers,ms:end-begin,begin,end,inflateMs:0,fetchMs:0,bytes:0};
}

// Transfer each backing store once, including shared views into the cache.
const [decks,study]=await Promise.all([prepare(),loadStudy()]);
const transfer=new Set<Transferable>();
for(const batch of decks.buffers) {
  for(const value of Object.values(batch)) if(ArrayBuffer.isView(value) && value.buffer instanceof ArrayBuffer) transfer.add(value.buffer);
}
if(study) transfer.add(study.buffers);
self.postMessage({...decks,study},{transfer:[...transfer]});
