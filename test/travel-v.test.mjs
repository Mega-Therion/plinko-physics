import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { travelMark } from '../public/travel-v.mjs';

test('the travel guide carries no custom bounce or motion logic', async () => {
  const source = await readFile(new URL('../public/travel-v.mjs', import.meta.url), 'utf8');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  for (const forbidden of ['inwardBias', 'bounceKick', 'ROW_KICK', 'travelQueue']) {
    assert.equal(source.includes(forbidden), false, `${forbidden} must not remain in the guide module`);
    assert.equal(html.includes(forbidden), false, `${forbidden} must not remain in the app`);
  }
  assert.match(source, /Matter\.js owns disk motion and bounce/);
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
