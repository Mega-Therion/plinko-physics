// Phase 2 spec 3 — Living board: history, shared drops, and frontier.
// Copy is verbatim from the spec. A replay and a shared link are views of
// recorded information; neither reruns, edits, earns, completes, or claims
// anything. The fall rule and gate are untouched.

import { pathState } from './path-state.mjs';

export const HISTORY_COPY = Object.freeze({
  timelineTitle: 'Board history',
  timelineHelper: 'Review recorded paths in the order they happened.',
  replayAction: 'Replay this drop',
  replayStatus: 'Replay — recorded path; simulation unchanged.',
  replayUnavailable: 'This drop has no replayable path recorded.',
  shareAction: 'Share this drop',
  shareConfirmation: 'Drop link copied. It opens this recorded drop.',
  shareError: 'Could not create a share link. The board was not changed.',
  sharedViewHeading: 'Shared drop',
  sharedViewHelper: 'This is a read-only view of one recorded drop.',
  missingRecord: 'This drop is unavailable.',
  frontierTitle: 'Frontier to the prize',
  frontierHelper: 'The bottom holds one unclaimed prize. No drop has claimed it.',
  frontierStatus: 'Prize: unclaimed',
  recordedPathLabel: 'Recorded path',
  activePathLabel: 'Active path',
  archivedLabel: 'Archived · view only',
  noHistory: 'No recorded drops yet.',
  returnToLive: 'Return to live board',
  timeNotRecorded: 'Time not recorded',
  rowNotRecorded: 'Row not recorded',
  sharingNotConfigured: 'Sharing is not configured.',
});

export function rowLabel(row) {
  const n = Number(row);
  return Number.isInteger(n) && n >= 1 && n <= 11 ? `R${String(n).padStart(2, '0')}` : HISTORY_COPY.rowNotRecorded;
}

// One timeline record per saved drop. Ordered by the stored chronology
// key (settled time, else archive time); records with no chronology key
// keep the existing canonical order (spawn order) and are labeled
// 'Time not recorded'. No timestamp is inferred.
export function timelineRecords(disks) {
  const list = (disks || []).map((d, index) => {
    const outcome = d.outcome && typeof d.outcome === 'object' ? d.outcome : null;
    const time = outcome?.settledAt || d.archivedAt || null;
    return {
      id: d.id,
      uid: d.uid || null,
      name: d.name || 'Unnamed disk',
      rowId: rowLabel(d.settleRow),
      state: pathState(d),
      time,
      timeLabel: time || HISTORY_COPY.timeNotRecorded,
      outcome: outcome?.reason || null,
      pathSamples: Array.isArray(d.trail) ? d.trail.length : 0,
      order: index,
    };
  });
  return list.sort((a, b) => {
    if (a.time && b.time) return String(a.time).localeCompare(String(b.time));
    if (a.time) return -1;
    if (b.time) return 1;
    return a.order - b.order;
  });
}

// Replay uses the stored path as its source. It never steps the live
// physics engine, mutates the active board, or writes a new drop.
export function replayPath(record) {
  if (!record || !Array.isArray(record.trail) || record.trail.length === 0) {
    return { available: false, message: HISTORY_COPY.replayUnavailable, points: [] };
  }
  return {
    available: true,
    message: HISTORY_COPY.replayStatus,
    points: record.trail.map((p) => ({ x: Number(p.x), y: Number(p.y), step: Number(p.step) || 0 })),
  };
}

// There is no share-link service in this product (no public endpoint, no
// link permissions, no expiry behavior). Sharing is visibly disabled —
// no accounts, tracking, analytics, or new public endpoint is created.
export function shareDrop() {
  return {
    available: false,
    reason: HISTORY_COPY.sharingNotConfigured,
  };
}

// A shared view shows only the permitted stored data for one drop.
// Records that are absent use the specified unavailable state.
export function sharedDropView(record) {
  if (!record) {
    return { available: false, message: HISTORY_COPY.missingRecord };
  }
  const outcome = record.outcome && typeof record.outcome === 'object' ? record.outcome : null;
  const value = (v) => (v === undefined || v === null || v === '' ? 'Not recorded' : String(v));
  return {
    available: true,
    heading: HISTORY_COPY.sharedViewHeading,
    helper: HISTORY_COPY.sharedViewHelper,
    name: value(record.name),
    rowId: rowLabel(record.settleRow),
    state: pathState(record),
    outcome: outcome ? value(outcome.reason) : 'Not recorded',
    settledAt: outcome ? value(outcome.settledAt) : 'Not recorded',
    pathSamples: Array.isArray(record.trail) ? record.trail.length : 0,
  };
}

// The frontier is descriptive: one prize at the bottom, unclaimed.
// It cannot determine eligibility, change the gate, alter fall depth, or
// create a milestone. No progress tiers, distances, or second prize.
export function prizeFrontier(disks) {
  const settled = (disks || []).filter((d) => d && d.settled === true && d.archived !== true);
  const deepest = settled.reduce((max, d) => Math.max(max, Number(d.settleRow) || 0), 0);
  return {
    title: HISTORY_COPY.frontierTitle,
    helper: HISTORY_COPY.frontierHelper,
    status: HISTORY_COPY.frontierStatus,
    prize: 'unclaimed',
    settledCount: settled.length,
    deepestRow: deepest > 0 ? rowLabel(deepest) : null,
  };
}
