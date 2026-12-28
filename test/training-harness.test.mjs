import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

test('training roster386.json matches production 385 discs in chat-matrix.html plus R.W. Yett #386', async () => {
  const rosterData = JSON.parse(await readFile(path.join(ROOT, 'training/roster386.json'), 'utf8'));
  assert.equal(rosterData.thinkers.length, 386);
  assert.equal(rosterData.thinkers[0].name, 'Galileo');
  assert.equal(rosterData.thinkers[385].name, 'R.W. Yett');
  assert.equal(rosterData.thinkers[385].provisional, true);

  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'plinko-roster-'));
  try {
    const outPath = path.join(tmpDir, 'extracted.json');
    const res = spawnSync(
      process.execPath,
      [path.join(ROOT, 'training/extract_roster.mjs'), path.join(ROOT, 'public/chat-matrix.html'), outPath],
      { encoding: 'utf8' }
    );
    assert.equal(res.status, 0, res.stderr);
    const extracted = JSON.parse(await readFile(outPath, 'utf8')).thinkers;
    assert.equal(extracted.length, 385);
    for (let i = 0; i < 385; i += 1) {
      assert.equal(extracted[i].name, rosterData.thinkers[i].name, `mismatch at index ${i}`);
      assert.deepEqual(extracted[i].p, rosterData.thinkers[i].p, `strength mismatch for ${extracted[i].name}`);
    }
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test('CI workflow uses self-hosted runners only (zero hosted runs-on)', async () => {
  const ci = await readFile(path.join(ROOT, '.github/workflows/plinko-ci.yml'), 'utf8');
  const runsOnLines = ci.split('\n').filter((line) => /^\s*runs-on\s*:/.test(line));
  assert.ok(runsOnLines.length >= 1, 'expected at least one runs-on entry');
  for (const line of runsOnLines) {
    assert.match(line, /self-hosted/, `non-self-hosted runner found: ${line}`);
    assert.doesNotMatch(line, /ubuntu-latest|macos-latest|windows-latest/, `hosted label found: ${line}`);
  }
});
