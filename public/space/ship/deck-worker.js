import {deckBuffers} from './decks.js';

// Transfer ownership to Three.js without cloning the hull and every fitting.
const start=performance.now();
const buffers=deckBuffers();
const transfer=[];
for(const batch of buffers) {
  for(const value of Object.values(batch)) if(ArrayBuffer.isView(value)) transfer.push(value.buffer);
}
self.postMessage({buffers,ms:performance.now()-start},transfer);
