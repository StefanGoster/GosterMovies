import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// A hidden browser without the stand-in from browser.mjs traps the real mouse.
test('only the shared launcher opens a browser', () => {
  const root = join(import.meta.dirname, '..');
  for (const folder of ['test', 'tools']) {
    for (const name of readdirSync(join(root, folder))) {
      if (!/\.m?js$/.test(name) || name === 'browser.mjs' || name === 'browser.test.mjs') continue;
      assert.doesNotMatch(readFileSync(join(root, folder, name), 'utf8'), /playwright-core/, `${folder}/${name} must take chromium from test/browser.mjs`);
    }
  }
});
