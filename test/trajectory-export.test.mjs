import test from 'node:test';
import assert from 'node:assert/strict';
import { trajectoryExport, trajectoryRecord } from '../public/trajectory-export.mjs';

test('export contains complete coordinates, events, stop reason, and leg verdict', () => {
  const disk = { id: 4, uid: 'SP-4', name: 'Newton', kind: 'physics', category: 'mechanics', domain: 'classical', spectrum: .2, maxTier: 4, settleRow: 2, missingLegs: ['math','data'], passedAll: false, settled: true, trail: [{x:1,y:2,step:3}], history: [{type:'settled',row:2}], stopReason:'missing math and data' };
  const out = trajectoryExport([disk], '2026-01-01T00:00:00.000Z');
  assert.equal(out.schema, 'spectral-plinko-trajectories/v2');
  assert.equal(out.count, 1);
  assert.deepEqual(out.disks[0].coordinates, [{x:1,y:2,step:3}]);
  assert.equal(out.disks[0].events[0].type, 'settled');
  assert.deepEqual(out.disks[0].missingLegs, ['math','data']);
  assert.equal(out.disks[0].stopReason, 'missing math and data');
});

test('export rejects malformed trajectory inputs', () => {
  assert.throws(() => trajectoryRecord({}), /trail and history/);
  assert.throws(() => trajectoryExport({}), /array/);
});
