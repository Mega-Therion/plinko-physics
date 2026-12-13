// Phase 2 spec 2 — Workshop flows: disk and bridge proposals.
// Copy is verbatim from the spec. These flows collect and display
// proposals; Ryan's existing rules remain the only authority for whether a
// proposal is accepted or a disk is earned. The fall rule and gate are
// untouched. A proposal never places a disk or bridge on the active board.

export const WORKSHOP_COPY = Object.freeze({
  panelTitle: 'Workshop',
  proposalOnly: 'Proposal only — not an earned disk or bridge.',
  earnedHelpAction: 'What counts as earned?',
  earnedNotConfigured: 'Earned rule not configured. Ask Ryan before marking a disk earned.',
  noChanges: 'Nothing has changed on the board.',
  cancelAction: 'Cancel',
  backAction: 'Back to workshop',
  disk: Object.freeze({
    entryAction: 'Propose a disk',
    step1Title: 'Describe the disk',
    step1Helper: 'Enter only details requested by the existing disk proposal fields. A proposal does not change how a disk falls.',
    step2Title: 'Review the proposal',
    reviewHelper: 'Check the details before submitting. This is a proposal, not an earned disk.',
    submitAction: 'Submit disk proposal',
    confirmation: 'Disk proposal submitted. It has not been marked earned.',
    validation: 'Complete the required fields shown here.',
    error: 'The proposal could not be submitted. Nothing has changed on the board.',
  }),
  bridge: Object.freeze({
    entryAction: 'Propose a bridge',
    step1Title: 'Describe the bridge proposal',
    step1Helper: 'Use the existing bridge proposal fields. This flow does not add a connection or change disk motion.',
    step2Title: 'Review the proposal',
    reviewHelper: 'Check the details before submitting. A proposal is not an approved bridge.',
    submitAction: 'Submit bridge proposal',
    confirmation: 'Bridge proposal submitted. No bridge was added to the board.',
    validation: 'Complete the required fields shown here.',
    error: 'The proposal could not be submitted. No bridge was added to the board.',
  }),
  notConfigured: 'Proposal fields are not configured.',
});

export const EARNED_DEFINITION =
  'A disk is earned only when the existing Ryan-approved rule says it is earned and the recorded run meets that rule using its row data and the existing gate/fall rule. ' +
  'A proposal, a visual landing, or a replay by itself does not make a disk earned. ' +
  'If the rule or the run record is missing, the disk is not marked earned.';

// There is no authoritative earned predicate in this repository.
// claim-verdicts.mjs reports claim status (unbound/proved/...); it is not
// an earned predicate and must not be used as one. So no disk is ever
// labeled earned by this UI.
export function earnedStatus() {
  return {
    configured: false,
    earned: false,
    message: WORKSHOP_COPY.earnedNotConfigured,
    definition: EARNED_DEFINITION,
  };
}

// The existing disk proposal fields are the custom composer's fields.
// They describe a disk; they do not submit one anywhere.
export const DISK_PROPOSAL_FIELDS = Object.freeze([
  { key: 'name', label: 'Concept or theory name', required: true, kind: 'text' },
  { key: 'kind', label: 'Disk kind', required: true, kind: 'select', options: ['physics', 'math'] },
  { key: 'spectrum', label: 'Spectrum percent', required: true, kind: 'number' },
  { key: 'category', label: 'Family / category', required: false, kind: 'text' },
  { key: 'mathLeg', label: 'Math leg', required: false, kind: 'checkbox' },
  { key: 'physicsLeg', label: 'Physics leg', required: false, kind: 'checkbox' },
  { key: 'dataLeg', label: 'Data receipt attached', required: false, kind: 'checkbox' },
]);

// The existing bridge proposal fields are the spotter's typed-bridge
// fields. A spotter suggestion is a proposal only.
export const BRIDGE_PROPOSAL_FIELDS = Object.freeze([
  { key: 'source', label: 'Source theory', required: true, kind: 'text' },
  { key: 'type', label: 'Relationship type', required: true, kind: 'text' },
  { key: 'target', label: 'Target theory', required: true, kind: 'text' },
]);

export function missingRequiredFields(type, values) {
  const fields = type === 'bridge' ? BRIDGE_PROPOSAL_FIELDS : DISK_PROPOSAL_FIELDS;
  return fields
    .filter((field) => field.required)
    .filter((field) => {
      const value = values?.[field.key];
      if (field.kind === 'number') return !Number.isFinite(Number(value));
      return value === undefined || value === null || String(value).trim() === '';
    })
    .map((field) => field.key);
}

export function validateProposal(type, values) {
  const missing = missingRequiredFields(type, values);
  return {
    valid: missing.length === 0,
    missing,
    message: missing.length ? WORKSHOP_COPY[type === 'bridge' ? 'bridge' : 'disk'].validation : null,
  };
}

// There is no authorized submission destination in this product (no
// proposals endpoint, no approval workflow). Submission is disabled and
// reports the spec's unconfigured state — no destination, schema,
// workflow, or privilege is invented here.
export function proposalSubmission() {
  return {
    available: false,
    reason: WORKSHOP_COPY.notConfigured,
    submitEnabled: false,
  };
}

// A proposal flow has exactly two stages: describe, then review. The flow
// holds entered values only; it cannot write simulation, board, gate,
// earned, or prize state.
export function createProposalFlow(type) {
  if (type !== 'disk' && type !== 'bridge') throw new RangeError("proposal type must be 'disk' or 'bridge'");
  const copy = WORKSHOP_COPY[type];
  return {
    type,
    step: 1,
    values: {},
    stepLabel: 'Step 1 of 2',
    title: copy.step1Title,
    helper: copy.step1Helper,
    submission: proposalSubmission(),
  };
}

export function advanceProposalFlow(flow, values) {
  if (flow.step !== 1) throw new Error('Only step 1 can advance to review.');
  const check = validateProposal(flow.type, values);
  if (!check.valid) return { ...flow, values: { ...values }, validationError: check.message };
  const copy = WORKSHOP_COPY[flow.type];
  return {
    ...flow,
    step: 2,
    values: { ...values },
    stepLabel: 'Step 2 of 2',
    title: copy.step2Title,
    helper: copy.reviewHelper,
    validationError: null,
  };
}

export function retreatProposalFlow(flow) {
  if (flow.step !== 2) throw new Error('Only step 2 can return to describe.');
  const copy = WORKSHOP_COPY[flow.type];
  return {
    ...flow,
    step: 1,
    stepLabel: 'Step 1 of 2',
    title: copy.step1Title,
    helper: copy.step1Helper,
    validationError: null,
  };
}
