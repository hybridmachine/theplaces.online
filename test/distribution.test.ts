import assert from 'node:assert/strict';
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {join, relative} from 'node:path';
import test from 'node:test';

// Dev tools and tests run from TypeScript. A release contains only the
// emitted modules and the same static asset URLs as the local server.
test('the build emits every runtime module and keeps TypeScript sources private', () => {
  for (const dir of ['src', 'shared', 'public']) {
    for (const file of readdirSync(dir, {recursive: true, withFileTypes: true})) {
      if (!file.isFile() || !file.name.endsWith('.ts') || file.name.endsWith('.d.ts')) continue;
      const source = join(file.parentPath, file.name);
      const output = join('dist', source.replace(/\.ts$/, '.js'));
      assert.ok(existsSync(output), output);
      assert.ok(!existsSync(join('dist', source)), source);
      // Native Node imports include their extensions. The browser must
      // never be asked to fetch one of those source filenames.
      const module = readFileSync(output, 'utf8');
      assert.doesNotMatch(module, /(?:from\s+|(?:import|new\s+URL)\s*\(?\s*)['"][^'"]+\.ts['"]/, output);
    }
  }
});

test('every page loads checked entry modules from the compiled tree', () => {
  const root = join('dist', 'public');
  for (const file of readdirSync(root, {recursive: true, withFileTypes: true})) {
    if (!file.isFile() || !file.name.endsWith('.html')) continue;
    const path = join(file.parentPath, file.name);
    const page = new URL(relative(root, path).replaceAll('\\', '/'), 'http://localhost/');
    const html = readFileSync(path, 'utf8');
    for (const tag of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      const src = tag[1].match(/\bsrc=["']([^"']+)["']/)?.[1];
      assert.ok(src, `Inline script in ${path}`);
      const url = new URL(src, page);
      assert.equal(url.origin, page.origin);
      assert.ok(existsSync(join(root, url.pathname)), `${path} loads ${src}`);
    }
  }
});
