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
test('trajectory history uses simulation coordinates and records interactions', () => {
  assert.match(html, /trail:\[\]/);
  assert.match(html, /peg-collision/);
  assert.match(html, /disc-interaction/);
  assert.match(html, /id="trajectoryInspector"/);
  assert.match(html, /spectral-plinko-trajectory\/v1/);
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
test('live disks pass every peg row and only the bottom floor can catch them', () => {
  assert.equal(html.includes('mask:1<<(r+1)'), false);
  assert.match(html, /state\.rowY\[11\]\+spacing\*\.44/);
  assert.match(html, /category:CAT_FLOOR,mask:0x00001ffe/);
  assert.match(html, /floor=state\.rowY\[11\]\+state\.spacing\*\.44/);
});
test('live disks cannot sleep-freeze and bridge state stays payload bounded', () => {
  assert.match(html, /enableSleeping:false/);
  assert.equal(html.includes('sleepThreshold:50'), false);
  assert.match(html, /STATE_PAYLOAD_TARGET_BYTES=24000/);
  assert.match(html, /sampleTrail\(d\.trail,sampleLimit\)/);
  assert.match(html, /moved=!lastSample/);
});
