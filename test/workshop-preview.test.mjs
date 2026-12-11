import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { workshopPreview } from '../public/workshop-preview.mjs';

test('the workshop starts with no legs and does not invent a receipt or a prediction', () => {
  const preview = workshopPreview({});
  assert.equal(preview.name, 'Workshop disk');
  assert.deepEqual(preview.legs, { math: false, physics: false, data: false });
  assert.equal(preview.stop.row, 2);
  assert.deepEqual(preview.stop.missing, ['math', 'physics', 'data']);
  assert.equal(preview.prediction, null);
  assert.equal(preview.catalogReceipt, false);
  assert.match(preview.text, /data box is unchecked/);
  assert.match(preview.text, /does not attach a receipt/);
  assert.match(preview.text, /does not state a measurement/);
});

test('a checked data box is the viewer claim and still not a prediction', () => {
  const partial = workshopPreview({ name: 'Pair', math: true, physics: true, data: false });
  assert.equal(partial.stop.row, 2);
  assert.deepEqual(partial.stop.missing, ['data']);
  assert.equal(partial.prediction, null);
  const claimed = workshopPreview({ math: true, physics: true, data: true });
  assert.equal(claimed.legs.data, true);
  assert.equal(claimed.stop.row, 11);
  assert.equal(claimed.stop.passedAll, true);
  assert.equal(claimed.prediction, null);
  assert.equal(claimed.catalogReceipt, false);
  assert.match(claimed.text, /viewer saying they have a receipt/);
  assert.match(claimed.text, /did not invent one/);
});

test('the page previews the workshop and does not pre-check a receipt', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const served = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.equal(served, html);
  assert.match(html, /from '\.\/workshop-preview\.mjs'/);
  assert.match(html, /id="workshopMath"/);
  assert.match(html, /id="workshopPhysics"/);
  assert.match(html, /id="workshopData"/);
  assert.match(html, /id="workshopPreviewText"/);
  assert.match(html, /kind:'workshop'/);
  assert.equal(html.includes('id="workshopData" checked'), false);
  assert.equal(html.includes('dataReceipt:true'), false);
  assert.equal(html.includes('dataReceipt: true'), false);
  assert.equal(html.includes('/api/lean'), false);
  assert.equal(html.includes('/api/verify'), false);
});
