import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
test('requested interactive controls are wired into the existing app', () => {
  for (const id of ['exportAllTrace','createDisk','runSpotter','savePrediction','predictionRow','claimStatusBadge','rowEvidence']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(html, /DROP ENTIRE FAMILY/);
  assert.match(html, /DROP LINKED PAIR/);
  assert.match(html, /showRowEvidence\(nearest\)/);
  assert.match(html, /does not itself change the physics fall rule/);
});
test('row evidence boundary is explicit in the UI and not fabricated', async () => {
  const guidance = await readFile(new URL('../public/row-guidance.mjs', import.meta.url), 'utf8');
  assert.match(guidance, /No source-backed measurements or experimental records are attached/);
  assert.match(html, /user assertion, not an independently verified dataset/);
});
