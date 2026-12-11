import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { bridgeWaypoints, waypointExplanation } from '../public/bridge-waypoints.mjs';

test('the connector has a waypoint on every peg row', () => {
  const rowY = [0, 40, 80, 120, 160, 200, 240, 280, 320, 360, 400, 440];
  const points = bridgeWaypoints(100, rowY, 400, 18, 500);
  assert.equal(points.length, 13);
  assert.equal(points[0].y, 18);
  assert.equal(points[7].row, 7);
  assert.equal(points[7].y, 280);
  assert.equal(points[7].x, 100 + (400 - 100) * (7 / 12));
  assert.equal(points[12].x, 400);
  assert.equal(points[12].y, 500);
  const map = Object.fromEntries(rowY.map((y, row) => [row, y]).filter(([row]) => row > 0));
  const fromMap = bridgeWaypoints(100, map, 400, 18, 500);
  assert.equal(fromMap[7].y, 280);
  assert.throws(() => bridgeWaypoints(100, { 1: 40 }, 400, 18, 500), /rows 1 through 11/);
});

test('a waypoint explanation restates the row role and adds no link', () => {
  const text = waypointExplanation(7, 'transit', 'Semi-Riemannian curvature');
  assert.match(text, /R07 · Semi-Riemannian curvature/);
  assert.match(text, /drawing stop/);
  assert.match(text, /Not a force and not a new fusion link/);
  assert.equal(text.includes('equivalent'), false);
  assert.equal(waypointExplanation(2, 'anchor-a').includes('Theory A names this row'), true);
});

test('the board draws those waypoints and shows the explanation', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const served = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.equal(served, html);
  assert.match(html, /from '\.\/bridge-waypoints\.mjs'/);
  assert.match(html, /bridgeWaypoints\(/);
  assert.match(html, /id="waypointText"/);
  assert.match(html, /waypointExplanation\(/);
});
