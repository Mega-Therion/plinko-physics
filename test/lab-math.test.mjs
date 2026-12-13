import test from 'node:test';
import assert from 'node:assert/strict';
import * as mathjs from 'mathjs';

// The browser page loads math.js from /vendor/math.js as a UMD bundle; the
// module under test reads it from the global scope.
globalThis.math = mathjs;
const { ENGINE, rowStats, kineticEnergy, energyLabel } = await import('../public/lab-math.mjs');

test('rowStats reports sample size, mean row and population deviation', () => {
  const stats = rowStats([
    { row: 2, count: 1 },
    { row: 3, count: 0 },
    { row: 4, count: 3 },
  ]);
  assert.equal(stats.n, 4);
  assert.equal(stats.mean, 3.5);
  assert.ok(Math.abs(stats.deviation - Math.sqrt(0.75)) < 1e-12);
});

test('rowStats returns an empty reading when no disk has settled', () => {
  assert.deepEqual(rowStats([{ row: 2, count: 0 }]), { n: 0, mean: null, deviation: null });
  assert.deepEqual(rowStats([]), { n: 0, mean: null, deviation: null });
});

test('kineticEnergy sums 1/2 m v^2 for moving disks only', () => {
  const moving = { settled: false, body: { mass: 2, velocity: { x: 3, y: 4 } } };
  const resting = { settled: true, body: { mass: 9, velocity: { x: 8, y: 6 } } };
  assert.equal(kineticEnergy([moving, resting]), 25);
  assert.equal(kineticEnergy([]), 0);
});

test('energyLabel keeps the readout compact', () => {
  assert.equal(energyLabel(0), '0.0');
  assert.equal(energyLabel(12.34), '12.3');
  assert.equal(energyLabel(1234), '12.3k');
  assert.equal(energyLabel(150000), '150k');
});

test('engine credits name the pinned libraries', () => {
  assert.equal(ENGINE.physics, 'Matter.js 0.20.0');
  assert.match(ENGINE.math, /^math\.js 14/);
});
