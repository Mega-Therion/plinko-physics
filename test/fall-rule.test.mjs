import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { settleRow } from '../public/fall-rule.mjs';

test('a pure-math disk stops at the first row that demands physics and data', () => {
  const stop = settleRow({ math: true, physics: false, data: false });
  assert.equal(stop.row, 2);
  assert.equal(stop.passedAll, false);
  assert.deepEqual(stop.missing, ['physics', 'data']);
});

test('a physics disk with no data receipt cannot reach the bottom', () => {
  const stop = settleRow({ math: false, physics: true, data: false });
  assert.equal(stop.row, 2);
  assert.ok(stop.missing.includes('data'));
  assert.equal(stop.passedAll, false);
});

test('a disk with math, physics, and a data receipt may reach row 11', () => {
  const stop = settleRow({ math: true, physics: true, data: true });
  assert.equal(stop.row, 11);
  assert.equal(stop.passedAll, true);
  assert.deepEqual(stop.missing, []);
});

test('the board stops a disk on the row the fall rule names', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const served = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.equal(served, html);
  assert.match(html, /from '\.\/fall-rule\.mjs'/);
  assert.match(html, /settleRow\(/);
  assert.match(html, /floor=state\.rowY\[d\.settleRow\]/);
  assert.equal(html.includes('floor=state.rowY[11]'), false);
});
