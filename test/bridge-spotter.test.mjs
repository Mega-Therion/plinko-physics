import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { suggestBridge, spotterLine } from '../public/bridge-spotter.mjs';

const math = {
  id: 'm',
  name: 'Euclidean geometry',
  settled: true,
  legs: { math: true, physics: false, data: false },
};
const physics = {
  id: 'p',
  name: 'Newton',
  settled: true,
  legs: { math: false, physics: true, data: false },
};

test('a math disk beside a physics disk still stops where the data receipt is missing', () => {
  const before = JSON.stringify(math);
  const suggestion = suggestBridge(math, [physics]);
  assert.equal(JSON.stringify(math), before);
  assert.equal(suggestion.label, 'Bridge spotter');
  assert.equal(suggestion.combined.math, true);
  assert.equal(suggestion.combined.physics, true);
  assert.equal(suggestion.combined.data, false);
  assert.equal(suggestion.stop.row, 2);
  assert.deepEqual(suggestion.stop.missing, ['data']);
  assert.equal(suggestion.grantsData, false);
  assert.equal(suggestion.decides, false);
  assert.equal(suggestion.status, 'suggestion');
  assert.equal(Object.hasOwn(suggestion, 'proved'), false);
  assert.equal(Object.hasOwn(suggestion, 'link'), false);
  assert.match(suggestion.text, /does not create a data receipt/);
  assert.match(suggestion.text, /does not call a model, drop a disk, decide a combination, or add a fusion link/);
});

test('a caller status cannot turn the suggestion into a proved verdict', () => {
  const suggestion = suggestBridge(math, [{ ...physics, status: 'proved', proved: true }]);
  assert.equal(suggestion.status, 'suggestion');
  assert.equal(Object.hasOwn(suggestion, 'proved'), false);
  assert.equal(suggestion.combined.data, false);
});

test('board disks are read from their missing-leg lists and still lack a receipt', () => {
  const suggestion = suggestBridge(
    { id: 'b', name: 'Euclid', settled: true, missingLegs: ['physics', 'data'] },
    [{ id: 'n', name: 'Newton', settled: true, missingLegs: ['math', 'data'] }],
  );
  assert.deepEqual(suggestion.supplied, ['physics']);
  assert.equal(suggestion.combined.data, false);
  assert.equal(suggestion.stop.row, 2);
  assert.equal(suggestion.grantsData, false);
});

test('an existing receipt is kept and is not described as created by the spotter', () => {
  const suggestion = suggestBridge(
    { id: 'b', name: 'Euclid', settled: true, legs: { math: true, physics: false, data: false } },
    [{ id: 'r', name: 'Receipt', settled: true, legs: { math: false, physics: true, data: true } }],
  );
  assert.equal(suggestion.combined.data, true);
  assert.equal(suggestion.grantsData, false);
  assert.equal(suggestion.stop.row, 11);
  assert.equal(suggestion.stop.passedAll, true);
  assert.match(suggestion.text, /did not create it/);
  assert.match(suggestion.text, /does not place that disk/);
});

test('two disks with the same missing legs produce no suggestion', () => {
  const line = spotterLine([math, { ...math, id: 'm2', name: 'Algebra' }]);
  assert.equal(line.key, null);
  assert.match(line.text, /No settled disk is missing a leg/);
  assert.match(line.text, /does not call a model/);
  assert.equal(Object.hasOwn(line, 'proved'), false);
});

test('a moving disk is not a partner, and a dismiss hides the pair', () => {
  assert.equal(suggestBridge(math, [{ ...physics, settled: false }]), null);
  const line = spotterLine([math, physics], []);
  assert.ok(line.key);
  const hidden = spotterLine([math, physics], [line.key]);
  assert.equal(hidden.key, null);
  assert.match(hidden.text, /No settled disk is missing a leg/);
});

test('the page shows the spotter and does not call a prover', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const served = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  const source = await readFile(new URL('../public/bridge-spotter.mjs', import.meta.url), 'utf8');
  assert.equal(served, html);
  assert.match(html, /from '\.\/bridge-spotter\.mjs'/);
  assert.match(html, /id="spotterText"/);
  assert.match(html, /id="dismissSpotter"/);
  assert.match(source, /grantsData: false/);
  assert.equal(source.includes('fetch('), false);
  assert.equal(html.includes('/api/lean'), false);
  assert.equal(html.includes('/api/verify'), false);
  assert.equal(html.includes("status:'proved'"), false);
  assert.equal(html.includes('proved:true'), false);
});
