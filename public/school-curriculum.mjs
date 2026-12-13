// Phase 2 spec 1 — School curriculum: one lesson per row (R01–R11).
// Lesson copy is verbatim from the spec. Row questions come from the
// canonical row data (row-guidance.mjs); nothing is authored here.
// The fall rule and gate are untouched. A lesson never changes simulation
// settings, game rules, theory status, or prize ownership.

import { rowGuidance } from './row-guidance.mjs';

export const SCHOOL_COPY = Object.freeze({
  explainAction: 'Explain this row',
  lessonTitle: (rowId, question) => `Row ${rowId}: ${question}`,
  questionLabel: 'This row asks',
  freshDropHeading: 'What one fresh drop shows',
  freshDropExplanation:
    'A fresh drop shows one recorded run for this row: the path the disk took, the data recorded for the run, and the outcome recorded for the run.',
  missingRun: 'No fresh drop is recorded for this row yet.',
  missingData: 'Not recorded',
  missingQuestion: 'Question not recorded',
  limitsHeading: 'What this does not establish',
  limitsCopy: 'One drop describes one run. It does not count as a complete theory.',
  r02SourceNote: 'This lesson uses the fresh-drop row R02.',
  r07Note:
    'R07 readings come from archived or older board state. Their relationship to R02 is still an open question, so they are not used as lesson examples.',
  completion: 'Lesson complete. You reviewed one row and one recorded run.',
  closeAction: 'Close lesson',
  reviewAction: 'Review this row',
  r02Unavailable: 'R02 fresh-drop record unavailable. No substitute was opened.',
});

export const ROW_IDS = Object.freeze([
  'R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08', 'R09', 'R10', 'R11',
]);

export function rowIdOf(row) {
  const n = Number(row);
  if (!Number.isInteger(n) || n < 1 || n > 11) return null;
  return `R${String(n).padStart(2, '0')}`;
}

// Canonical rows: question text comes from the matching canonical row only.
// If a question is absent, the lesson shows the unavailable state — never
// a guess, never a neighboring row's question.
export function canonicalRows() {
  return ROW_IDS.map((rowId, index) => {
    let questionText = null;
    try {
      questionText = rowGuidance(index + 1).question || null;
    } catch {
      questionText = null;
    }
    return { rowId, row: index + 1, questionText };
  });
}

// A fresh drop is one recorded run for the row: a settled, non-archived
// disk whose gate row is this row. Archived/older readings are never fresh
// evidence — that is what keeps R07 readings out of lessons.
export function eligibleFreshDrop(row, disks) {
  const n = Number(row);
  if (!Number.isInteger(n) || n < 1 || n > 11) return null;
  const list = (disks || []).filter(
    (d) => d && d.settled === true && d.archived !== true && Number(d.settleRow) === n,
  );
  if (!list.length) return null;
  // The most recently settled eligible run is the fresh-drop record.
  const settledAt = (d) => (d.outcome && d.outcome.settledAt) || d.archivedAt || '';
  return [...list].sort((a, b) => String(settledAt(b)).localeCompare(String(settledAt(a))))[0];
}

// The recorded path, data, and outcome for one fresh drop. Saved
// information only; every missing value is 'Not recorded'.
export function freshDropEvidence(record) {
  if (!record) return null;
  const outcome = record.outcome && typeof record.outcome === 'object' ? record.outcome : null;
  const pathSamples = Array.isArray(record.trail) ? record.trail.length : 0;
  const value = (v) => (v === undefined || v === null || v === '' ? SCHOOL_COPY.missingData : String(v));
  return {
    diskName: value(record.name),
    path: pathSamples > 0 ? `${pathSamples} recorded path samples` : SCHOOL_COPY.missingData,
    pathSamples,
    data: {
      mathLeg: record.legs?.math === undefined ? SCHOOL_COPY.missingData : record.legs.math ? 'Present' : 'Missing',
      physicsLeg: record.legs?.physics === undefined ? SCHOOL_COPY.missingData : record.legs.physics ? 'Present' : 'Missing',
      dataReceipt: record.legs?.data === undefined ? SCHOOL_COPY.missingData : record.legs.data ? 'Viewer-claimed receipt recorded' : 'Missing',
      spectrum: Number.isFinite(record.spectrum) ? `${Math.round(record.spectrum * 100)} of 100` : SCHOOL_COPY.missingData,
    },
    outcome: outcome ? value(outcome.reason) : SCHOOL_COPY.missingData,
    settledAt: outcome ? value(outcome.settledAt) : SCHOOL_COPY.missingData,
  };
}

// Build one lesson. R02 is the only authorized fresh-drop source until the
// R07/R02 reconciliation changes that decision: a missing or mismatched R02
// record stops the lesson instead of falling back to R07. For R07, only an
// eligible current fresh-drop record counts; archived/older readings never
// do, and the open question is preserved.
export function lessonForRow(row, disks) {
  const n = Number(row);
  if (!Number.isInteger(n) || n < 1 || n > 11) throw new RangeError('row must be an integer from 1 through 11');
  const rowId = rowIdOf(n);
  let questionText = null;
  try {
    questionText = rowGuidance(n).question || null;
  } catch {
    questionText = null;
  }
  const record = eligibleFreshDrop(n, disks);
  const evidence = freshDropEvidence(record);
  if (n === 2) {
    if (!record) {
      return {
        rowId, row: n, questionText, state: 'r02-unavailable', record: null, evidence: null,
        message: SCHOOL_COPY.r02Unavailable, sourceNote: SCHOOL_COPY.r02SourceNote,
      };
    }
    return {
      rowId, row: n, questionText, state: 'ready', record, evidence,
      message: null, sourceNote: SCHOOL_COPY.r02SourceNote,
    };
  }
  if (!record) {
    return {
      rowId, row: n, questionText, state: 'missing-run', record: null, evidence: null,
      message: SCHOOL_COPY.missingRun,
      sourceNote: n === 7 ? SCHOOL_COPY.r07Note : null,
    };
  }
  return {
    rowId, row: n, questionText, state: 'ready', record, evidence,
    message: null, sourceNote: n === 7 ? SCHOOL_COPY.r07Note : null,
  };
}
