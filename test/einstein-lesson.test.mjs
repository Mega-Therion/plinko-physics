import test from 'node:test';
import assert from 'node:assert/strict';
import { EINSTEIN_R02_LESSON } from '../public/einstein-lesson.mjs';

test('the Einstein lesson is bound to R02 and preserves the R07 reconciliation question', () => {
  assert.equal(EINSTEIN_R02_LESSON.sourceRow, 'R02');
  assert.equal(EINSTEIN_R02_LESSON.steps.length, 5);
  assert.match(EINSTEIN_R02_LESSON.reconciliationNote, /R07-vs-R02 reconciliation/);
  assert.match(EINSTEIN_R02_LESSON.completion, /R02 remains the source row/);
  assert.equal(EINSTEIN_R02_LESSON.steps.some((step) => step.prompt.includes('R07')), false);
  assert.match(EINSTEIN_R02_LESSON.steps[4].helper, /One drop does not count as a complete theory/);
});
