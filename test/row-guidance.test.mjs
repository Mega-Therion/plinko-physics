import test from 'node:test';
import assert from 'node:assert/strict';
import { rowGuidance, ROW_GUIDANCE } from '../public/row-guidance.mjs';

test('each of eleven rows has a teaching question and explicit evidence boundary', () => {
  assert.equal(ROW_GUIDANCE.length,11);
  for(let row=1;row<=11;row++) {
    const guidance=rowGuidance(row);
    assert.equal(guidance.row,row);
    assert.ok(guidance.question.length>20);
    assert.match(guidance.evidenceStatus,/No source-backed measurements/);
    assert.deepEqual(guidance.evidence,[]);
  }
  assert.throws(()=>rowGuidance(12),/1 through 11/);
});
