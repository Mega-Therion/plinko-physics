// Prediction cards are hypotheses, not evidence or automatic changes to the fall rule.
export function createPrediction({ id, subjectId, claim, test, expectedResult, targetRow = null, createdAt = new Date().toISOString() }) {
  const clean = v => String(v ?? '').trim();
  const prediction = { id: clean(id), subjectId: clean(subjectId), claim: clean(claim), test: clean(test), expectedResult: clean(expectedResult), targetRow: targetRow == null ? null : Number(targetRow), result: null, outcome: 'pending', createdAt, resolvedAt: null };
  if (!prediction.id || !prediction.subjectId || !prediction.claim || !prediction.test || !prediction.expectedResult) throw new Error('Prediction requires an id, subject, claim, test, and expected result.');
  if (prediction.targetRow !== null && (!Number.isInteger(prediction.targetRow) || prediction.targetRow < 1 || prediction.targetRow > 11)) throw new Error('Prediction target row must be from 1 through 11.');
  return prediction;
}
export function resolvePrediction(prediction, { result, outcome, resolvedAt = new Date().toISOString() }) {
  if (!prediction || !['supported','not-supported','inconclusive'].includes(outcome)) throw new Error('A prediction and a supported, not-supported, or inconclusive outcome are required.');
  const text = String(result ?? '').trim(); if (!text) throw new Error('A recorded result is required.');
  return { ...prediction, result: text, outcome, resolvedAt };
}
