import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HISTORY_COPY, rowLabel, timelineRecords, replayPath, shareDrop,
  sharedDropView, prizeFrontier,
} from '../public/board-history.mjs';

const disk = (overrides = {}) => ({
  id: overrides.id ?? 1, uid: `SP-${overrides.id ?? 1}`, name: `Disk ${overrides.id ?? 1}`,
  settled: false, archived: false, settleRow: 2,
  trail: [{ x: 1, y: 2, step: 1 }, { x: 3, y: 4, step: 2 }],
  outcome: null, archivedAt: null,
  ...overrides,
});

test('exact living-board copy is verbatim from the spec', () => {
  assert.equal(HISTORY_COPY.timelineTitle, 'Board history');
  assert.equal(HISTORY_COPY.timelineHelper, 'Review recorded paths in the order they happened.');
  assert.equal(HISTORY_COPY.replayAction, 'Replay this drop');
  assert.equal(HISTORY_COPY.replayStatus, 'Replay — recorded path; simulation unchanged.');
  assert.equal(HISTORY_COPY.replayUnavailable, 'This drop has no replayable path recorded.');
  assert.equal(HISTORY_COPY.shareAction, 'Share this drop');
  assert.equal(HISTORY_COPY.shareConfirmation, 'Drop link copied. It opens this recorded drop.');
  assert.equal(HISTORY_COPY.shareError, 'Could not create a share link. The board was not changed.');
  assert.equal(HISTORY_COPY.sharedViewHeading, 'Shared drop');
  assert.equal(HISTORY_COPY.sharedViewHelper, 'This is a read-only view of one recorded drop.');
  assert.equal(HISTORY_COPY.missingRecord, 'This drop is unavailable.');
  assert.equal(HISTORY_COPY.frontierTitle, 'Frontier to the prize');
  assert.equal(HISTORY_COPY.frontierHelper, 'The bottom holds one unclaimed prize. No drop has claimed it.');
  assert.equal(HISTORY_COPY.frontierStatus, 'Prize: unclaimed');
  assert.equal(HISTORY_COPY.recordedPathLabel, 'Recorded path');
  assert.equal(HISTORY_COPY.activePathLabel, 'Active path');
  assert.equal(HISTORY_COPY.archivedLabel, 'Archived · view only');
  assert.equal(HISTORY_COPY.noHistory, 'No recorded drops yet.');
  assert.equal(HISTORY_COPY.sharingNotConfigured, 'Sharing is not configured.');
  assert.equal(rowLabel(2), 'R02');
  assert.equal(rowLabel(null), 'Row not recorded');
});

test('the timeline orders by stored chronology and labels missing times', () => {
  const a = disk({ id: 1, settled: true, outcome: { reason: 'Stops on R02.', settledAt: '2026-12-11T10:00:00.000Z' } });
  const b = disk({ id: 2, settled: true, archived: true, archivedAt: '2026-12-11T09:00:00.000Z' });
  const c = disk({ id: 3, settled: false });
  const records = timelineRecords([a, b, c]);
  assert.deepEqual(records.map((r) => r.id), [2, 1, 3], 'chronology first, then canonical order');
  assert.equal(records[0].state, 'archived');
  assert.equal(records[0].timeLabel, '2026-12-11T09:00:00.000Z');
  assert.equal(records[1].state, 'settled');
  assert.equal(records[2].state, 'active');
  assert.equal(records[2].timeLabel, 'Time not recorded');
  assert.equal(records[1].outcome, 'Stops on R02.');
  assert.deepEqual(timelineRecords([]), []);
});

test('replay uses the stored path and never reruns the simulation', () => {
  const replay = replayPath(disk({ trail: [{ x: 1, y: 2, step: 1 }] }));
  assert.equal(replay.available, true);
  assert.equal(replay.message, 'Replay — recorded path; simulation unchanged.');
  assert.deepEqual(replay.points, [{ x: 1, y: 2, step: 1 }]);
  const missing = replayPath(disk({ trail: [] }));
  assert.equal(missing.available, false);
  assert.equal(missing.message, 'This drop has no replayable path recorded.');
  assert.equal(replayPath(null).available, false);
});

test('sharing is disabled without link infrastructure', () => {
  const share = shareDrop();
  assert.equal(share.available, false);
  assert.equal(share.reason, 'Sharing is not configured.');
});

test('a shared view is read-only and shows only one drop', () => {
  const view = sharedDropView(disk({ id: 5, settled: true, outcome: { reason: 'Stops on R02.', settledAt: '2026-12-11T10:00:00.000Z' } }));
  assert.equal(view.available, true);
  assert.equal(view.heading, 'Shared drop');
  assert.equal(view.helper, 'This is a read-only view of one recorded drop.');
  assert.equal(view.rowId, 'R02');
  assert.equal(view.outcome, 'Stops on R02.');
  assert.equal(sharedDropView(null).available, false);
  assert.equal(sharedDropView(null).message, 'This drop is unavailable.');
});

test('the frontier shows exactly one unclaimed prize', () => {
  const frontier = prizeFrontier([disk({ settled: true, settleRow: 2 }), disk({ settled: true, settleRow: 7 })]);
  assert.equal(frontier.title, 'Frontier to the prize');
  assert.equal(frontier.status, 'Prize: unclaimed');
  assert.equal(frontier.prize, 'unclaimed');
  assert.equal(frontier.settledCount, 2);
  assert.equal(frontier.deepestRow, 'R07');
  const empty = prizeFrontier([]);
  assert.equal(empty.prize, 'unclaimed');
  assert.equal(empty.deepestRow, null);
});
