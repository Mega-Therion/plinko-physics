import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
test('physics and mathematics layers are independently navigable', () => {
  assert.match(html, /id="spectralBar"/);
  assert.match(html, /id="mathSpectrum"/);
  assert.match(html, /data-layer="physics"/);
  assert.match(html, /data-layer="math"/);
  assert.match(html, /data-layer="fusion"/);
});
test('trajectory history uses simulation coordinates and records interactions', async () => {
  assert.match(html, /trail:\[\]/);
  assert.match(html, /peg-collision/);
  assert.match(html, /disc-interaction/);
  assert.match(html, /id="trajectoryInspector"/);
  const exporter = await readFile(new URL('../public/trajectory-export.mjs', import.meta.url), 'utf8');
  assert.match(exporter, /spectral-plinko-trajectories\/v2/);
  assert.match(exporter, /board-canvas-pixels/);
  assert.match(html, /trajectoryExport\(/);
  assert.match(html, /spectral-plinko:trajectories:v1/);
  assert.match(html, /restoreTrajectories/);
});
test('taxonomy contains physics and mathematics concepts', () => {
  for (const name of ['Classical mechanics','General relativity','Quantum field theory','Euclidean geometry','Linear algebra','Differential geometry','Information geometry']) assert.ok(html.includes(name), name);
});
test('fusion links are typed and explicitly non-force based', () => {
  assert.match(html, /type:'uses'/);
  assert.match(html, /not equivalence classes/);
  assert.match(html, /not physical forces/);
});
test('a disk is caught on the row the fall rule assigns', () => {
  assert.match(html, /mask:1<<\(r\+1\)/);
  assert.match(html, /floor=state\.rowY\[d\.settleRow\]/);
  assert.equal(html.includes('mask:0x00001ffe'), false);
});
test('live disks cannot sleep-freeze and bridge state stays payload bounded', () => {
  assert.match(html, /enableSleeping:false/);
  assert.equal(html.includes('sleepThreshold:50'), false);
  assert.match(html, /STATE_PAYLOAD_TARGET_BYTES=24000/);
  assert.match(html, /sampleTrail\(d\.trail,sampleLimit\)/);
  assert.match(html, /moved=!lastSample/);
});
