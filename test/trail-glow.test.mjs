import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { depthFraction, trailBrightness } from '../public/trail-glow.mjs';

test('a deeper trail is brighter, and the ends of the board stay clamped', () => {
  const shallow = trailBrightness(depthFraction(40, 680));
  const deep = trailBrightness(depthFraction(600, 680));
  assert.ok(deep.alpha > shallow.alpha);
  assert.ok(deep.blur > shallow.blur);
  assert.ok(deep.widthScale > shallow.widthScale);
  const top = trailBrightness(0);
  const bottom = trailBrightness(1);
  assert.equal(top.alpha, 0.22);
  assert.equal(top.blur, 2);
  assert.equal(bottom.alpha, 0.95);
  assert.equal(bottom.blur, 18);
  assert.deepEqual(trailBrightness(4), bottom);
  assert.deepEqual(trailBrightness(-2), top);
  assert.equal(depthFraction(10, 0), 0);
  assert.equal(depthFraction(Number.NaN, 680), 0);
});

test('the board paints trails from the deepest point a disk has reached', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const served = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.equal(served, html);
  assert.match(html, /from '\.\/trail-glow\.mjs'/);
  assert.match(html, /maxDepthY/);
  assert.match(html, /trailBrightness\(depthFraction/);
});

import { PATHWAY_NEON } from '../public/trail-glow.mjs';

test('the active pathway neon is cyan and distinct from antique gold', () => {
  assert.equal(PATHWAY_NEON, '#35E7F2');
});
