import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORKSHOP_COPY, EARNED_DEFINITION, earnedStatus, DISK_PROPOSAL_FIELDS,
  BRIDGE_PROPOSAL_FIELDS, missingRequiredFields, validateProposal,
  proposalSubmission, createProposalFlow, advanceProposalFlow, retreatProposalFlow,
} from '../public/workshop-proposals.mjs';

test('exact workshop copy is verbatim from the spec', () => {
  assert.equal(WORKSHOP_COPY.panelTitle, 'Workshop');
  assert.equal(WORKSHOP_COPY.proposalOnly, 'Proposal only — not an earned disk or bridge.');
  assert.equal(WORKSHOP_COPY.earnedHelpAction, 'What counts as earned?');
  assert.equal(WORKSHOP_COPY.earnedNotConfigured, 'Earned rule not configured. Ask Ryan before marking a disk earned.');
  assert.equal(WORKSHOP_COPY.noChanges, 'Nothing has changed on the board.');
  assert.equal(WORKSHOP_COPY.cancelAction, 'Cancel');
  assert.equal(WORKSHOP_COPY.backAction, 'Back to workshop');
  assert.equal(WORKSHOP_COPY.notConfigured, 'Proposal fields are not configured.');
  assert.equal(WORKSHOP_COPY.disk.entryAction, 'Propose a disk');
  assert.equal(WORKSHOP_COPY.disk.step1Title, 'Describe the disk');
  assert.equal(WORKSHOP_COPY.disk.submitAction, 'Submit disk proposal');
  assert.equal(WORKSHOP_COPY.disk.confirmation, 'Disk proposal submitted. It has not been marked earned.');
  assert.equal(WORKSHOP_COPY.disk.validation, 'Complete the required fields shown here.');
  assert.equal(WORKSHOP_COPY.disk.error, 'The proposal could not be submitted. Nothing has changed on the board.');
  assert.equal(WORKSHOP_COPY.bridge.entryAction, 'Propose a bridge');
  assert.equal(WORKSHOP_COPY.bridge.step1Title, 'Describe the bridge proposal');
  assert.equal(WORKSHOP_COPY.bridge.submitAction, 'Submit bridge proposal');
  assert.equal(WORKSHOP_COPY.bridge.confirmation, 'Bridge proposal submitted. No bridge was added to the board.');
  assert.equal(WORKSHOP_COPY.bridge.error, 'The proposal could not be submitted. No bridge was added to the board.');
});

test('the earned definition is shown verbatim and no disk is ever marked earned', () => {
  assert.match(EARNED_DEFINITION, /A disk is earned only when the existing Ryan-approved rule says it is earned/);
  assert.match(EARNED_DEFINITION, /A proposal, a visual landing, or a replay by itself does not make a disk earned/);
  assert.match(EARNED_DEFINITION, /If the rule or the run record is missing, the disk is not marked earned/);
  const status = earnedStatus();
  assert.equal(status.configured, false);
  assert.equal(status.earned, false);
  assert.equal(status.message, 'Earned rule not configured. Ask Ryan before marking a disk earned.');
  assert.equal(status.definition, EARNED_DEFINITION);
});

test('proposal fields are the existing fields — nothing invented', () => {
  assert.deepEqual(DISK_PROPOSAL_FIELDS.map((f) => f.key), ['name', 'kind', 'spectrum', 'category', 'mathLeg', 'physicsLeg', 'dataLeg']);
  assert.deepEqual(BRIDGE_PROPOSAL_FIELDS.map((f) => f.key), ['source', 'type', 'target']);
});

test('validation names the missing required fields', () => {
  assert.deepEqual(missingRequiredFields('disk', {}), ['name', 'kind', 'spectrum']);
  assert.deepEqual(missingRequiredFields('disk', { name: 'X', kind: 'physics', spectrum: 50 }), []);
  assert.deepEqual(missingRequiredFields('bridge', { source: 'A' }), ['type', 'target']);
  assert.equal(validateProposal('disk', {}).valid, false);
  assert.equal(validateProposal('disk', {}).message, 'Complete the required fields shown here.');
  assert.equal(validateProposal('bridge', { source: 'A', type: 'uses', target: 'B' }).valid, true);
});

test('submission is disabled: no authorized destination exists', () => {
  const submission = proposalSubmission();
  assert.equal(submission.available, false);
  assert.equal(submission.submitEnabled, false);
  assert.equal(submission.reason, 'Proposal fields are not configured.');
});

test('proposal flows have describe then review, keep values, and discard on cancel', () => {
  const flow = createProposalFlow('disk');
  assert.equal(flow.step, 1);
  assert.equal(flow.stepLabel, 'Step 1 of 2');
  assert.equal(flow.title, 'Describe the disk');
  assert.equal(flow.submission.submitEnabled, false);
  const blocked = advanceProposalFlow(flow, { name: '' });
  assert.equal(blocked.step, 1);
  assert.equal(blocked.validationError, 'Complete the required fields shown here.');
  const review = advanceProposalFlow(flow, { name: 'Test', kind: 'math', spectrum: 42 });
  assert.equal(review.step, 2);
  assert.equal(review.stepLabel, 'Step 2 of 2');
  assert.equal(review.title, 'Review the proposal');
  assert.equal(review.values.name, 'Test');
  const back = retreatProposalFlow(review);
  assert.equal(back.step, 1);
  assert.equal(back.values.name, 'Test', 'values are preserved moving back within a flow');
  assert.throws(() => createProposalFlow('prize'), RangeError);
  assert.throws(() => advanceProposalFlow(review, {}), /Only step 1/);
});
