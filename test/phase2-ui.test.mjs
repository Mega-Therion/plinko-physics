import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const school = await readFile(new URL('../public/school-curriculum.mjs', import.meta.url), 'utf8');
const workshop = await readFile(new URL('../public/workshop-proposals.mjs', import.meta.url), 'utf8');
const history = await readFile(new URL('../public/board-history.mjs', import.meta.url), 'utf8');
const design = await readFile(new URL('../public/design-system.mjs', import.meta.url), 'utf8');

test('minimal view toggle exists and hides the draggable lab-card grid', () => {
  assert.match(html, /id="minimalViewBtn"/);
  assert.match(html, /aria-pressed="false"/);
  assert.match(html, /MINIMAL/);
  assert.match(html, /body\.minimal-view \.lab-panel\{display:none\}/);
  assert.match(html, /MINIMAL_VIEW_STORAGE_KEY/);
  assert.match(html, /minimalViewFromStored\(stored\)/);
  assert.match(html, /minimalView:document\.body\.classList\.contains\(MINIMAL_VIEW_CLASS\)/);
});

test('design tokens are defined and Phase 2 styles use them', () => {
  for (const name of ['color-canvas', 'color-surface', 'color-surface-raised', 'color-text-primary', 'color-text-secondary', 'color-neon-cyan', 'color-neon-magenta', 'color-success', 'color-warning', 'color-error', 'color-border', 'color-focus', 'space-1', 'space-6', 'radius-control', 'radius-panel']) {
    assert.ok(html.includes(`--${name}:`), `--${name}`);
  }
  assert.match(html, /:focus-visible\{outline:2px solid var\(--color-focus\);outline-offset:2px\}/);
  assert.match(html, /@media\(prefers-reduced-motion:reduce\)/);
  assert.match(html, /animation:none!important;transition:none!important/);
});

test('school curriculum section lists all rows with exact copy', () => {
  assert.match(html, /id="schoolPanel"/);
  assert.match(html, /School — one lesson per row/);
  assert.match(html, /id="schoolList"/);
  assert.match(html, /id="schoolLessonDialog"/);
  assert.match(html, /role="dialog"|aria-labelledby="schoolLessonTitle"/);
  assert.match(html, /R07 readings come from archived or older board state/);
  assert.match(html, /canonicalRows\(\)/);
  assert.match(html, /lessonForRow\(row\.row, disks\)/);
  assert.match(school, /A fresh drop shows one recorded run for this row/);
  assert.match(school, /R02 fresh-drop record unavailable\. No substitute was opened\./);
  assert.match(school, /One drop describes one run\. It does not count as a complete theory\./);
});

test('workshop proposal flows expose both entries with the earned definition', () => {
  assert.match(html, /id="workshopProposalsPanel"/);
  assert.match(html, /id="proposeDiskBtn"/);
  assert.match(html, /Propose a disk/);
  assert.match(html, /id="proposeBridgeBtn"/);
  assert.match(html, /Propose a bridge/);
  assert.match(html, /Proposal only — not an earned disk or bridge\./);
  assert.match(html, /What counts as earned\?/);
  assert.match(html, /A disk is earned only when the existing Ryan-approved rule says it is earned/);
  assert.match(html, /Earned rule not configured\. Ask Ryan before marking a disk earned\./);
  assert.match(workshop, /Proposal fields are not configured\./);
  assert.match(html, /id="proposalFlow"/);
  assert.match(html, /createProposalFlow\('disk'\)/);
  assert.match(html, /createProposalFlow\('bridge'\)/);
  assert.match(html, /submit\.disabled = true/);
  assert.match(workshop, /A proposal, a visual landing, or a replay by itself does not make a disk earned/);
});

test('living board has history, replay, disabled sharing, and the frontier', () => {
  assert.match(html, /id="historyPanel"/);
  assert.match(html, /Board history/);
  assert.match(html, /Review recorded paths in the order they happened\./);
  assert.match(html, /id="boardHistoryList"/);
  assert.match(html, /id="replayLayer"/);
  assert.match(html, /id="replaySvg"/);
  assert.match(html, /Replay — recorded path; simulation unchanged\./);
  assert.match(html, /Return to live board/);
  assert.match(history, /Sharing is not configured\./);
  assert.match(html, /Frontier to the prize/);
  assert.match(html, /The bottom holds one unclaimed prize\. No drop has claimed it\./);
  assert.match(html, /Prize: unclaimed/);
  assert.match(html, /Archived · view only/);
  assert.match(history, /This drop has no replayable path recorded\./);
  assert.match(history, /This is a read-only view of one recorded drop\./);
  assert.match(history, /This drop is unavailable\./);
  assert.match(history, /No recorded drops yet\./);
});

test('responsive rules cover narrow widths without hover-only actions', () => {
  assert.match(html, /@media\(max-width:767px\)/);
  assert.match(html, /@media\(max-width:320px\)/);
  assert.match(html, /\.phase2-panel button\{min-height:32px\}/);
  assert.match(html, /\.phase2-btn\.primary\{min-height:44px/);
  assert.match(html, /overflow-wrap:anywhere/);
});

test('the first-30-seconds test is documented as a manual procedure', async () => {
  const doc = await readFile(new URL('../docs/first-30-seconds-test.md', import.meta.url), 'utf8');
  assert.match(doc, /Take a quick look at this board/);
  assert.match(doc, /at least 4 of 5 participants/);
  assert.match(doc, /What does the gate decide\?/);
  assert.match(doc, /release-blocking/i);
  assert.match(doc, /320px, 768px, and 1280px/);
});

test('Phase 2 adds none of the six declined patterns', () => {
  assert.equal(html.includes('kanban'), false, 'kanban stays declined');
  assert.equal(html.toLowerCase().includes('globe'), false, 'globe stays declined');
  // No new draggable panel grid in the Phase 2 sections.
  const phase2Start = html.indexOf('id="schoolPanel"');
  const phase2End = html.indexOf('<section class="inspector"');
  const phase2 = html.slice(phase2Start, phase2End);
  assert.equal(phase2.includes('data-drag'), false, 'no drag handles in Phase 2 panels');
  assert.equal(phase2.includes('drag-handle'), false);
  // No new parallax or scroll effects in the Phase 2 code: the design
  // module only NAMES 'scroll parallax' inside the declined-patterns list.
  assert.equal(design.includes('parallaxOf'), false);
  assert.equal(school.includes('parallax'), false);
  assert.equal(workshop.includes('parallax'), false);
  assert.equal(history.includes('parallax'), false);
  assert.equal(design.includes('board-camera'), false);
  assert.match(html, /renderSchool\(\)/);
  assert.match(html, /renderHistory\(\)/);
});

test('the fall rule and game rules are untouched by Phase 2', () => {
  assert.match(html, /settleRow\(legs\)/);
  assert.match(html, /floor=state\.rowY\[d\.settleRow\]/);
  // Phase 2 modules never import the fall rule to change it; they read it.
  assert.equal(school.includes('settleRow('), false);
  assert.equal(workshop.includes('settleRow('), false);
  assert.equal(history.includes('settleRow('), false);
});

test('one combined view with filters underneath, earned depth in integer rows, no fake percentages', () => {
  const combined = html.indexOf('id="combinedCatalog"');
  const filters = html.indexOf('data-layer="physics"');
  assert.ok(combined > 0, 'combined catalog exists');
  assert.ok(filters > combined, 'filters render underneath the combined view');
  assert.match(html, /Horizon map/);
  assert.match(html, /Earned depth/);
  assert.match(html, /integer rows/);
  assert.match(html, /id="spotterDecision"/);
  assert.match(html, /id="spotterRuleFlags"/);
  assert.equal(html.includes('.toFixed(1)}%'), false, 'no fake one-decimal percentages remain in index.html');
  assert.equal(school.includes('toFixed(1)}%'), false, 'school evidence uses integer spectrum, not a fake percentage');
});

test('inspector popout stays the existing inspector and reward framing uses the connected path', async () => {
  const html = await (await import('node:fs/promises')).readFile(new URL('../public/chat-matrix.html', import.meta.url), 'utf8');
  assert.match(html, /id="inspector"/);
  assert.match(html, /inspector\.is-focused/);
  assert.match(html, /reward-merged/);
  assert.match(html, /aria-label="Board chat"/);
  assert.equal(html.includes('id="trainingGamePanel"'), false);
});
