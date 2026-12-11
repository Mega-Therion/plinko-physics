import test from 'node:test';
import assert from 'node:assert/strict';
import { formatSimulationCounts, pathCounts, pathState } from '../public/path-state.mjs';

test('each disk has exactly one path state and archived wins over settled', () => {
  assert.equal(pathState({}), 'active');
  assert.equal(pathState({ settled: false }), 'active');
  assert.equal(pathState({ settled: true }), 'settled');
  assert.equal(pathState({ settled: true, archived: true }), 'archived');
  assert.deepEqual(pathCounts([{}, { settled: true }, { settled: true, archived: true }]), {
    active: 1,
    settled: 1,
    archived: 1,
  });
});

test('the simulation status line uses the required count format', () => {
  assert.equal(
    formatSimulationCounts({ active: 1, settled: 0, archived: 1 }),
    'SIMULATION — 1 active · 0 settled · 1 archived',
  );
});
