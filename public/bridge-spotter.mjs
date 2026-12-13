// Bridge spotter. It compares legs on disks that have already settled.
// It proposes a side-by-side reading. It does not drop a disk, grant a
// data receipt, invent a fusion link, call a model, or mark a claim proved.

import { settleRow } from './fall-rule.mjs';

const LEGS = ['math', 'physics', 'data'];

// Every spotter reading is a proposal a person must decide. The spotter never
// accepts a bridge and never settles a game rule; anything that depends on a
// rule is a RULE-FLAG for Ryan, not something this module decides.
export const SPOTTER_DECISION = 'HUMAN_ONLY';
const HUMAN_ONLY_LINE = 'HUMAN_ONLY — a person decides whether to accept this bridge. The spotter does not decide.';
const ACCEPTANCE_FLAG = Object.freeze({
  id: 'bridge-acceptance',
  label: 'RULE-FLAG',
  owner: 'Ryan',
  text: 'Whether a proposed bridge may be accepted is a game rule. The spotter does not decide it; Ryan must.',
});

export function legsOf(disk) {
  if (disk?.legs && typeof disk.legs === 'object') {
    return {
      math: Boolean(disk.legs.math),
      physics: Boolean(disk.legs.physics),
      data: Boolean(disk.legs.data),
    };
  }
  if (Array.isArray(disk?.missingLegs)) {
    const missing = new Set(disk.missingLegs);
    return {
      math: !missing.has('math'),
      physics: !missing.has('physics'),
      data: !missing.has('data'),
    };
  }
  return {
    math: disk?.kind === 'math',
    physics: disk?.kind === 'physics',
    data: Boolean(disk?.dataReceipt),
  };
}

function pairKey(a, b) {
  const left = String(a?.id ?? a?.name ?? '');
  const right = String(b?.id ?? b?.name ?? '');
  return left < right ? `${left}|${right}` : `${right}|${left}`;
}

function bridgeText(stalledName, partnerName, supplied, stop, neitherHasData) {
  const who = `${partnerName} holds ${supplied.join(', ')}, which ${stalledName} lacks.`;
  const rank = 'The partner is the settled disk that holds the most of those missing legs.';
  const receipt = neitherHasData
    ? 'Putting them side by side does not create a data receipt.'
    : 'One disk already carries a data receipt. The spotter did not create it.';
  const gate = stop.passedAll
    ? 'Read together, the fall rule would allow row 11. The spotter does not place that disk.'
    : `Read together, they still stop on R${String(stop.row).padStart(2, '0')}. Missing ${stop.missing.join(', ')}.`;
  return `${who} ${rank} ${receipt} ${gate} This is a suggestion. The spotter compares legs. It does not call a model, drop a disk, decide a combination, or add a fusion link. ${HUMAN_ONLY_LINE}`;
}

export function suggestBridge(stalled, others) {
  if (!stalled || stalled.settled !== true) return null;
  const mine = legsOf(stalled);
  const missing = LEGS.filter((leg) => !mine[leg]);
  if (missing.length === 0) return null;
  const ranked = [];
  for (const other of Array.isArray(others) ? others : []) {
    if (!other || other.settled !== true) continue;
    if (stalled.id != null && other.id === stalled.id) continue;
    const theirs = legsOf(other);
    const supplied = missing.filter((leg) => theirs[leg]);
    if (supplied.length === 0) continue;
    ranked.push({ other, theirs, supplied });
  }
  if (ranked.length === 0) return null;
  ranked.sort((a, b) => {
    const byCount = b.supplied.length - a.supplied.length;
    if (byCount) return byCount;
    return String(a.other.name || '').localeCompare(String(b.other.name || ''));
  });
  const pick = ranked[0];
  const combined = {
    math: mine.math || pick.theirs.math,
    physics: mine.physics || pick.theirs.physics,
    data: mine.data || pick.theirs.data,
  };
  const stop = settleRow(combined);
  return {
    label: 'Bridge spotter',
    key: pairKey(stalled, pick.other),
    stalledName: String(stalled.name || 'disk'),
    partnerName: String(pick.other.name || 'disk'),
    supplied: pick.supplied,
    combined,
    stop,
    grantsData: false,
    decides: false,
    status: 'suggestion',
    decision: SPOTTER_DECISION,
    humanOnly: true,
    ruleFlags: [ACCEPTANCE_FLAG],
    text: bridgeText(
      String(stalled.name || 'disk'),
      String(pick.other.name || 'disk'),
      pick.supplied,
      stop,
      !mine.data && !pick.theirs.data,
    ),
  };
}

const EMPTY = Object.freeze({
  label: 'Bridge spotter',
  key: null,
  status: 'suggestion',
  grantsData: false,
  decides: false,
  decision: SPOTTER_DECISION,
  humanOnly: true,
  ruleFlags: Object.freeze([]),
  stop: null,
  combined: null,
  text: 'Bridge spotter. No settled disk is missing a leg that another settled disk holds. The spotter compares legs. It does not call a model. ' + HUMAN_ONLY_LINE,
});

export function spotterLine(settledDisks, dismissedKeys = []) {
  const dismissed = new Set(dismissedKeys);
  const ordered = (Array.isArray(settledDisks) ? settledDisks : [])
    .filter((disk) => disk && disk.settled === true)
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')) || String(a.id ?? '').localeCompare(String(b.id ?? '')));
  const seen = new Set();
  for (const stalled of ordered) {
    const suggestion = suggestBridge(stalled, ordered);
    if (!suggestion || seen.has(suggestion.key) || dismissed.has(suggestion.key)) {
      if (suggestion) seen.add(suggestion.key);
      continue;
    }
    return suggestion;
  }
  return EMPTY;
}

// Named catalog pairs only. A proposal does not drop a disk or add a link.
const normName = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function suggestBridges(catalog, relationships, { limit = 5 } = {}) {
  if (!Array.isArray(catalog) || !Array.isArray(relationships)) {
    throw new TypeError('Catalog and relationships are required.');
  }
  const proposals = [];
  for (const rel of relationships) {
    const source = catalog.find((item) => normName(item.name) === normName(rel.source));
    const target = catalog.find((item) => normName(item.name) === normName(rel.target));
    if (!source || !target || source.kind === target.kind) continue;
    proposals.push({
      aId: source.id,
      bId: target.id,
      source: source.name,
      target: target.name,
      type: rel.type,
      score: 1,
      reasons: [
        `Named catalog relationship: ${rel.type}.`,
        String(rel.basis || 'Relationship basis not supplied.'),
      ],
      proposalOnly: true,
      decision: SPOTTER_DECISION,
      humanOnly: true,
      ruleFlags: [ACCEPTANCE_FLAG],
    });
  }
  return proposals
    .sort((a, b) => b.score - a.score || a.source.localeCompare(b.source))
    .slice(0, Math.max(0, limit));
}
