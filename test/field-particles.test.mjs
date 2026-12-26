import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fieldParticles } from '../public/field-particles.mjs';

test('ambient dots drift with time and lean toward a pointer', () => {
  const still = fieldParticles(8, 400, 600, 1, null);
  const again = fieldParticles(8, 400, 600, 1, null);
  assert.equal(still.length, 8);
  assert.deepEqual(still, again);
  const moved = fieldParticles(8, 400, 600, 1, { x: still[0].x + 30, y: still[0].y });
  assert.ok(moved[0].x > still[0].x);
});

test('the field is a drawing and the page does not call it a body', async () => {
  const source = await readFile(new URL('../public/field-particles.mjs', import.meta.url), 'utf8');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const served = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.equal(served, html);
  assert.equal(source.includes('World.add'), false);
  assert.equal(source.includes('Matter'), false);
  assert.match(html, /from '\.\/field-particles\.mjs'/);
  assert.match(html, /fieldParticles\(/);
  assert.match(html, /class="aurora"/);
});

test('ambient dots stay calm and smaller than the active drop', () => {
  const dots = fieldParticles(6, 400, 600, 0, null);
  for (const dot of dots) {
    assert.ok(dot.r <= 1.2);
    assert.equal(dot.alpha, 0.16);
  }
});
