import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { clampCamera, screenToWorld, zoomAt, parallaxOf } from '../public/board-camera.mjs';

test('zoom keeps the board point that sits under the cursor', () => {
  const camera = { x: 30, y: -12, scale: 1.2 };
  const before = screenToWorld(180, 90, 400, 300, camera);
  const zoomed = zoomAt(camera, 400, 300, 180, 90, 1.85);
  const after = screenToWorld(180, 90, 400, 300, zoomed);
  assert.ok(Math.abs(after.x - before.x) < 1e-9);
  assert.ok(Math.abs(after.y - before.y) < 1e-9);
  assert.ok(zoomed.scale > camera.scale);
});

test('the view scale and the pan stay inside the camera limits', () => {
  const low = clampCamera({ x: 0, y: 0, scale: 0.1 }, 400, 300);
  const high = clampCamera({ x: 9999, y: -9999, scale: 9 }, 400, 300);
  assert.equal(low.scale, 0.65);
  assert.equal(high.scale, 2.4);
  assert.ok(Math.abs(high.x) <= 400 * (2.4 - 0.4));
  assert.ok(Math.abs(high.y) <= 300 * (2.4 - 0.4));
  const center = screenToWorld(200, 150, 400, 300, { x: 0, y: 0, scale: 1 });
  assert.equal(center.x, 200);
  assert.equal(center.y, 150);
});

test('parallax follows a reduced share of the same camera', () => {
  const view = parallaxOf({ x: 100, y: -50, scale: 2 }, 0.4);
  assert.equal(view.x, 40);
  assert.equal(view.y, -20);
  assert.ok(Math.abs(view.scale - 1.4) < 1e-9);
});

test('the page zooms the view and still maps the pointer back to the board', async () => {
  const source = await readFile(new URL('../public/board-camera.mjs', import.meta.url), 'utf8');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const served = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.equal(served, html);
  assert.equal(source.includes('Body.setPosition'), false);
  assert.match(html, /from '\.\/board-camera\.mjs'/);
  assert.match(html, /screenToWorld\(/);
  assert.match(html, /zoomAt\(/);
  assert.match(html, /parallaxOf\(/);
  assert.match(html, /camera:\{x:0,y:0,scale:1\}/);
});
