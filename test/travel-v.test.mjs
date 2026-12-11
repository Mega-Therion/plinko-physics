import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inwardBias, bounceKick, travelMark } from '../public/travel-v.mjs';

test('a bounce bias points toward the center and a deeper row is stronger', () => {
  const left = inwardBias(100, 400, 2);
  const right = inwardBias(700, 400, 2);
  const deep = inwardBias(100, 400, 11);
  const center = inwardBias(400, 400, 11);
  assert.ok(left.x > 0);
  assert.ok(right.x < 0);
  assert.ok(Math.abs(deep.x) > Math.abs(left.x));
  assert.equal(center.x, 0);
  assert.equal(center.y, 0);
  assert.equal(left.y, 0);
  assert.equal(deep.y, 0);
  assert.equal(bounceKick(6, left.x), 0);
  assert.ok(bounceKick(-2, left.x) > 0);
  assert.ok(bounceKick(2, right.x) < 0);
  assert.equal(bounceKick(1, 0), 0);
});

test('the travel lines meet at an unclaimed mark and the rows stay level', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const served = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.equal(served, html);
  assert.match(html, /from '\.\/travel-v\.mjs'/);
  assert.match(html, /drawTravelV\(/);
  assert.match(html, /ctx\.moveTo\(18,y\);ctx\.lineTo\(w-18,y\)/);
  assert.match(html, /The rows stay level/);
  assert.match(html, /That mark is unclaimed/);
  assert.match(html, /UNCLAIMED/);
  assert.equal(html.includes('dataReceipt:true'), false);
  assert.equal(html.includes('dataReceipt: true'), false);
  const mark = travelMark(800, 600);
  assert.equal(mark.prize.x, 400);
  assert.equal(mark.prize.y, 584);
  assert.equal(mark.unclaimed, true);
  assert.ok(mark.left.x < mark.prize.x && mark.right.x > mark.prize.x);
  assert.ok(mark.left.y < mark.prize.y && mark.right.y < mark.prize.y);
  assert.equal(mark.left.y, mark.right.y);
});
