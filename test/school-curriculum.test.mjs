import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SCHOOL_COPY, ROW_IDS, rowIdOf, canonicalRows, eligibleFreshDrop,
  freshDropEvidence, lessonForRow,
} from '../public/school-curriculum.mjs';

const settledDisk = (row, overrides = {}) => ({
  id: overrides.id ?? row, uid: `SP-test-${row}`, name: `Disk R${row}`,
  settled: true, archived: false, settleRow: row,
  trail: [{ x: 10, y: 20, step: 1 }, { x: 12, y: 40, step: 2 }],
  legs: { math: true, physics: true, data: true },
  spectrum: 0.62,
  outcome: { reason: `Stops on R${String(row).padStart(2, '0')}. Missing math.`, settledAt: '2026-12-11T10:00:00.000Z' },
  ...overrides,
});

test('the curriculum lists one entry per canonical row R01–R11 in order', () => {
  assert.deepEqual([...ROW_IDS], ['R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08', 'R09', 'R10', 'R11']);
  const rows = canonicalRows();
  assert.equal(rows.length, 11);
  assert.deepEqual(rows.map((r) => r.rowId), [...ROW_IDS]);
  // Question text is bound from the canonical row data, never authored.
  assert.equal(rows[0].questionText, 'What mathematical space, coordinates, or geometric assumptions are being used?');
  assert.equal(rows[1].questionText, 'What quantities describe position, velocity, and orbital or other motion?');
  assert.equal(rows[6].questionText, 'What metric and curvature structures enter the model?');
  assert.equal(rowIdOf(2), 'R02');
  assert.equal(rowIdOf(0), null);
  assert.equal(rowIdOf(12), null);
});

test('exact learner-facing copy is verbatim from the spec', () => {
  assert.equal(SCHOOL_COPY.explainAction, 'Explain this row');
  assert.equal(SCHOOL_COPY.freshDropHeading, 'What one fresh drop shows');
  assert.equal(SCHOOL_COPY.freshDropExplanation, 'A fresh drop shows one recorded run for this row: the path the disk took, the data recorded for the run, and the outcome recorded for the run.');
  assert.equal(SCHOOL_COPY.missingRun, 'No fresh drop is recorded for this row yet.');
  assert.equal(SCHOOL_COPY.missingData, 'Not recorded');
  assert.equal(SCHOOL_COPY.missingQuestion, 'Question not recorded');
  assert.equal(SCHOOL_COPY.limitsCopy, 'One drop describes one run. It does not count as a complete theory.');
  assert.equal(SCHOOL_COPY.r02SourceNote, 'This lesson uses the fresh-drop row R02.');
  assert.equal(SCHOOL_COPY.r02Unavailable, 'R02 fresh-drop record unavailable. No substitute was opened.');
  assert.equal(SCHOOL_COPY.completion, 'Lesson complete. You reviewed one row and one recorded run.');
  assert.equal(SCHOOL_COPY.closeAction, 'Close lesson');
  assert.equal(SCHOOL_COPY.reviewAction, 'Review this row');
  assert.equal(SCHOOL_COPY.lessonTitle('R02', 'What quantities describe position, velocity, and orbital or other motion?'), 'Row R02: What quantities describe position, velocity, and orbital or other motion?');
});

test('a fresh drop is a settled, non-archived disk on the row', () => {
  const disks = [settledDisk(2), settledDisk(3, { archived: true }), settledDisk(4, { settled: false })];
  assert.equal(eligibleFreshDrop(2, disks)?.name, 'Disk R2');
  assert.equal(eligibleFreshDrop(3, disks), null, 'archived readings are not fresh evidence');
  assert.equal(eligibleFreshDrop(4, disks), null, 'an unsettled disk is not a recorded run');
  assert.equal(eligibleFreshDrop(5, disks), null);
});

test('R02 is the only authorized fresh-drop source and never falls back to R07', () => {
  const lesson = lessonForRow(2, []);
  assert.equal(lesson.state, 'r02-unavailable');
  assert.equal(lesson.message, 'R02 fresh-drop record unavailable. No substitute was opened.');
  assert.equal(lesson.sourceNote, 'This lesson uses the fresh-drop row R02.');
  // Even with an archived R07 reading present, R02 does not substitute it.
  const archivedR07 = settledDisk(7, { archived: true, name: 'Archived R07' });
  assert.equal(lessonForRow(2, [archivedR07]).state, 'r02-unavailable');
  // A real fresh R02 run opens the lesson.
  const ready = lessonForRow(2, [settledDisk(2)]);
  assert.equal(ready.state, 'ready');
  assert.equal(ready.record.name, 'Disk R2');
  assert.equal(ready.evidence.outcome, 'Stops on R02. Missing math.');
  assert.equal(ready.evidence.path, '2 recorded path samples');
});

test('R07 archived readings are excluded and the open question is preserved', () => {
  const lesson = lessonForRow(7, [settledDisk(7, { archived: true })]);
  assert.equal(lesson.state, 'missing-run');
  assert.equal(lesson.message, 'No fresh drop is recorded for this row yet.');
  assert.equal(lesson.sourceNote, SCHOOL_COPY.r07Note);
  // A current fresh R07 run is usable as evidence.
  const fresh = lessonForRow(7, [settledDisk(7)]);
  assert.equal(fresh.state, 'ready');
  assert.equal(fresh.sourceNote, SCHOOL_COPY.r07Note);
});

test('missing runs and missing values are shown as unavailable, never invented', () => {
  const lesson = lessonForRow(5, []);
  assert.equal(lesson.state, 'missing-run');
  assert.equal(lesson.evidence, null);
  const evidence = freshDropEvidence(settledDisk(3, { trail: [], legs: {}, outcome: null, spectrum: NaN }));
  assert.equal(evidence.path, 'Not recorded');
  assert.equal(evidence.data.mathLeg, 'Not recorded');
  assert.equal(evidence.outcome, 'Not recorded');
  assert.equal(freshDropEvidence(null), null);
  assert.throws(() => lessonForRow(12, []), RangeError);
});
