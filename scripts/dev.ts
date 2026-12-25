import { spawn } from 'node:child_process';
import { cpSync, watch } from 'node:fs';
import { join } from 'node:path';

// predev has staged the initial files. TypeScript watches the module graph,
// and Node restarts the server when a compiled server import changes.
const compiler = spawn(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.build.json', '--watch'], {stdio: 'inherit'});
const server = spawn(process.execPath, ['--watch', 'dist/src/server.js'], {stdio: 'inherit'});
const assets = watch('public', {recursive: true}, (_, file) => {
  if (!file || file.endsWith('.ts')) return;
  try {
    // Windows also reports the folder that holds an edited file. Leave its TypeScript sources behind, as stage-assets.ts does.
    cpSync(join('public', file), join('dist/public', file), {recursive: true, filter: source => !source.endsWith('.ts')});
  } catch (error) {
    // Editors may replace a file between the notification and the copy.
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
  }
});

function stop(code: number | null) {
  assets.close();
  compiler.kill();
  server.kill();
  process.exitCode ??= code ?? 0;
}

compiler.once('exit', stop);
server.once('exit', stop);
process.once('SIGINT', () => stop(0));
process.once('SIGTERM', () => stop(0));
