import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

const [rootHtml, publicHtml, rootEngine, publicEngine, rootLicense, publicLicense] = await Promise.all([
  read('../index.html'),
  read('../public/index.html'),
  read('../vendor/matter.min.js'),
  read('../public/vendor/matter.min.js'),
  read('../vendor/matter-js.LICENSE.txt'),
  read('../public/vendor/matter-js.LICENSE.txt'),
]);

test('hosted and local board entrypoints remain byte-identical', () => {
  assert.equal(rootHtml, publicHtml);
});

test('both board entrypoints load the local Matter.js engine', () => {
  assert.match(rootHtml, /<script src="\.\/vendor\/matter\.min\.js"><\/script>/);
  assert.doesNotMatch(rootHtml, /cdnjs\.cloudflare\.com\/ajax\/libs\/matter-js/);
});

test('the mirrored engine assets are the pinned MIT-licensed Matter.js 0.20.0 release', () => {
  assert.equal(rootEngine, publicEngine);
  assert.match(rootEngine, /matter-js 0\.20\.0/);
  assert.match(rootEngine, /License MIT/);
  assert.equal(rootLicense, publicLicense);
  assert.match(rootLicense, /MIT License \(MIT\)/);
  assert.match(rootLicense, /Copyright \(c\) Liam Brummitt and contributors/);
});
