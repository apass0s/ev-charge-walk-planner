import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const site = new URL('../site/', import.meta.url);
const read = (path) => readFileSync(new URL(path, site), 'utf8');
const files = readdirSync(site, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => `${f.parentPath}/${f.name}`.replaceAll('\\', '/').replaceAll('//', '/').split('/site/').pop());

test('the service worker caches every deployed file', () => {
  const assets = [...read('sw.js').matchAll(/^ {2}'\.\/(.*)',\r?$/gm)].map((m) => m[1]).filter(Boolean);
  assert.deepEqual(assets.sort(), files.filter((f) => f !== 'sw.js').sort());
});

test('all references are relative, so a repository subpath works', () => {
  for (const file of files) {
    const source = read(file);
    assert.doesNotMatch(source, /(?:href|src|start_url|scope)"?\s*[=:]\s*"(?:\/|https?:)/, file);
    assert.doesNotMatch(source, /from\s+'(?!\.)/, file);
  }
});
