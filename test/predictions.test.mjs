import test from 'node:test';
import assert from 'node:assert/strict';
import { createPrediction, resolvePrediction } from '../public/predictions.mjs';

test('prediction requires a subject, falsifiable claim, test, and expected result', () => {
  assert.throws(() => createPrediction({}), /requires an id/);
  const p = createPrediction({id:'P1',subjectId:'theory:1',claim:'X increases with Y',test:'Measure X across Y',expectedResult:'Positive slope'});
  assert.equal(p.outcome, 'pending');
  assert.equal(p.result, null);
  assert.equal(createPrediction({id:'P2',subjectId:'S2',claim:'claim',test:'test',expectedResult:'expected',targetRow:8}).targetRow,8);
  assert.throws(() => createPrediction({id:'P3',subjectId:'S3',claim:'claim',test:'test',expectedResult:'expected',targetRow:12}), /target row/);
});

test('prediction resolution records outcome but never alters external fall rules', () => {
  const p = createPrediction({id:'P1',subjectId:'S1',claim:'claim',test:'test',expectedResult:'expected'});
  const r = resolvePrediction(p,{result:'Observed slope 0.2',outcome:'supported'});
  assert.equal(r.outcome, 'supported');
  assert.equal(r.result, 'Observed slope 0.2');
  assert.equal(p.outcome, 'pending');
  assert.throws(() => resolvePrediction(p,{result:'',outcome:'supported'}), /result is required/);
});
