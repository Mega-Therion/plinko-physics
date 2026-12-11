import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { rowEvidence, stallLesson } from '../public/row-evidence.mjs';

test('every board row states its demand and carries no measurement', () => {
  for (let row = 1; row <= 11; row += 1) {
    const evidence = rowEvidence(row);
    assert.equal(evidence.row, row);
    assert.equal(evidence.measurement, null);
    assert.match(evidence.text, /No measurement is attached to this row/);
  }
  assert.deepEqual(rowEvidence(1).demanded, []);
  assert.match(rowEvidence(1).text, /asks for no legs/);
  assert.deepEqual(rowEvidence(2).demanded, ['math', 'physics', 'data']);
  assert.match(rowEvidence(7).text, /a math leg, a physics leg, a data receipt/);
  const unknown = rowEvidence(99);
  assert.equal(unknown.measurement, null);
  assert.match(unknown.text, /No measurement is attached to this row/);
});

test('a stall is explained from the missing-leg list', () => {
  assert.match(stallLesson(null), /not a measured score/);
  const moving = stallLesson({ name: 'Newton', settled: false, missingLegs: ['math', 'data'] });
  assert.match(moving, /still moving/);
  assert.match(moving, /not a measured score/);
  const stopped = stallLesson({ name: 'Newton', settled: true, missingLegs: ['math', 'data'] });
  assert.match(stopped, /Newton stopped because a math leg and a data receipt are missing/);
  assert.match(stopped, /not a measured score/);
  const reached = stallLesson({ name: 'Workshop disk', settled: true, passedAll: true, missingLegs: [] });
  assert.match(reached, /bottom floor/);
  assert.match(reached, /not a measured score/);
});

test('the page shows the row evidence and the stall line', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const served = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.equal(served, html);
  assert.match(html, /from '\.\/row-evidence\.mjs'/);
  assert.match(html, /id="rowEvidenceText"/);
  assert.match(html, /id="stallLessonText"/);
  assert.match(html, /rowEvidence\(/);
  assert.match(html, /stallLesson\(/);
});
