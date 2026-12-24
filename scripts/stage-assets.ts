import { cpSync, lstatSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Only this generated tree is disposable. Keep the database outside it and
// start clean so a deleted module cannot survive in a production archive.
const output = fileURLToPath(new URL('../dist/', import.meta.url));
rmSync(output, { recursive: true, force: true });
cpSync(new URL('../public/', import.meta.url), new URL('../dist/public/', import.meta.url), {
  recursive: true,
  filter(source) {
    if (lstatSync(source).isSymbolicLink()) throw new Error(`Unexpected asset link at ${source}`);
    return !source.endsWith('.ts');
  }
});
