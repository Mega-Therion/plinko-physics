import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { rowCounts } from '../public/row-counts.mjs';

test('settled disks are counted on their stop row', () => {
  const tally = rowCounts([
    { name: 'Euclid', settled: true, settleRow: 2 },
    { name: 'Newton', settled: true, settleRow: 2 },
    { name: 'Moving', settled: false, settleRow: 2 },
  ]);
  assert.equal(tally.total, 2);
  assert.equal(tally.peakRow, 2);
  assert.equal(tally.counts[1].count, 2);
  assert.match(tally.text, /highest count is 2 on R02/);
  assert.match(tally.text, /Not a likelihood/);
  assert.equal(/likely|probability/i.test(tally.text), false);
  const empty = rowCounts([]);
  assert.equal(empty.peakRow, null);
  assert.match(empty.text, /No settled disks/);
});

test('the page shows the count and does not say a row is most likely', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const served = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.equal(served, html);
  assert.match(html, /from '\.\/row-counts\.mjs'/);
  assert.match(html, /id="rowCountText"/);
  assert.match(html, /id="rowCountBars"/);
  assert.equal(html.toLowerCase().includes('most likely'), false);
  assert.equal(html.includes('/api/lean'), false);
});
