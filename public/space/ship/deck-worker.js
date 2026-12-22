import {loadDecks} from './deck-archive.js';
import {loadStudy} from './study-archive.js';

async function prepare() {
  const cached=await loadDecks();
  if(cached) return cached;
  const {deckBuffers}=await import('./decks.js');
  const begin=performance.now();
  const buffers=deckBuffers(),end=performance.now();
  return {buffers,ms:end-begin,begin,end,inflateMs:0,fetchMs:0,bytes:0};
}

// Transfer each backing store once, including shared views into the cache.
const [decks,study]=await Promise.all([prepare(),loadStudy()]);
const transfer=new Set();
for(const batch of decks.buffers) {
  for(const value of Object.values(batch)) if(ArrayBuffer.isView(value)) transfer.add(value.buffer);
}
if(study) transfer.add(study.buffers);
self.postMessage({...decks,study},[...transfer]);
