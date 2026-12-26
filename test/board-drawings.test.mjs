import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  assignLane,
  relationGraph,
  selectGraphNode,
  spectrumRing,
  moveCard,
  LANE_NOTE,
  RING_NOTE,
  GRAPH_NOTE,
} from '../public/board-drawings.mjs';

const RELATIONSHIPS = [
  { source: 'General relativity', target: 'Differential geometry', type: 'uses', basis: 'Spacetime modeled as a differentiable manifold with metric structure.' },
  { source: 'Quantum mechanics', target: 'Hilbert spaces', type: 'formulated in', basis: 'States represented by vectors/rays; observables by operators.' },
  { source: 'Electromagnetism', target: 'Differential forms', type: 'can be expressed with', basis: 'Maxwell equations admit a compact geometric formulation.' },
  { source: 'Classical mechanics', target: 'Symplectic geometry', type: 'uses', basis: 'Hamiltonian phase spaces carry symplectic structure.' },
];

const catalog = [
  { id: 'physics:General relativity', name: 'General relativity', kind: 'physics', spectrum: 0.67 },
  { id: 'physics:Differential geometry in GR', name: 'Differential geometry in GR', kind: 'physics', spectrum: 0.7 },
  { id: 'math:Differential geometry', name: 'Differential geometry', kind: 'math', spectrum: 0.7 },
  { id: 'physics:Quantum mechanics', name: 'Quantum mechanics', kind: 'physics', spectrum: 0.77 },
  { id: 'physics:Newtonian mechanics', name: 'Newtonian mechanics', kind: 'physics', spectrum: 0.18 },
];

test('a lane choice selects an anchor and grants nothing else', () => {
  const choice = assignLane('A', 'math:Differential geometry');
  assert.equal(choice.lane, 'A');
  assert.equal(choice.theoryId, 'math:Differential geometry');
  assert.equal(choice.grantsData, false);
  assert.equal(choice.decides, false);
  assert.equal(choice.status, 'selection');
  assert.equal(Object.hasOwn(choice, 'proved'), false);
  assert.equal(assignLane('C', 'math:Differential geometry'), null);
  assert.equal(assignLane('B', ''), null);
  assert.match(LANE_NOTE, /does not settle a disk/);
});

test('the graph returns only the relationships it was given', () => {
  const graph = relationGraph(RELATIONSHIPS);
  assert.equal(graph.edges.length, 4);
  assert.equal(graph.invented, false);
  assert.equal(graph.note, GRAPH_NOTE);
  assert.equal(graph.edges.some((edge) => edge.source === 'Invented link'), false);
  const one = relationGraph([RELATIONSHIPS[0]]);
  assert.deepEqual(one.edges.map((edge) => edge.source), ['General relativity']);
  const pair = selectGraphNode('Differential geometry', catalog, RELATIONSHIPS);
  assert.equal(pair.aId, 'math:Differential geometry');
  assert.equal(pair.bId, 'physics:General relativity');
  assert.equal(pair.grantsData, false);
  assert.equal(pair.decides, false);
  assert.equal(selectGraphNode('Hilbert spaces', catalog, RELATIONSHIPS), null);
});

test('the ring is a drawing of spectrum positions', () => {
  const ring = spectrumRing([
    { id: 'math:Differential geometry', name: 'Differential geometry', spectrum: 0 },
    { id: 'physics:General relativity', name: 'General relativity', spectrum: 0.25 },
  ], Math.PI / 2);
  assert.equal(ring.points.length, 2);
  assert.ok(Math.abs(ring.points[0].x) < 1e-9);
  assert.ok(Math.abs(ring.points[0].y - 1) < 1e-9);
  assert.match(ring.note, /not a sky/);
  assert.match(ring.note, /not a force/);
  assert.equal(ring.note, RING_NOTE);
});

test('cards reorder inside the list they already belong to', () => {
  const next = moveCard(['readings', 'workshop', 'lanes'], 'lanes', 'readings');
  assert.deepEqual(next, ['lanes', 'readings', 'workshop']);
  assert.deepEqual(moveCard(['readings', 'workshop'], 'missing', 'readings'), ['readings', 'workshop']);
});

test('the page keeps the drawings honest', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const served = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.equal(served, html);
  assert.match(html, /from '\.\/board-drawings\.mjs'/);
  assert.match(html, /id="laneA"/);
  assert.match(html, /id="laneB"/);
  assert.match(html, /id="relationSvg"/);
  assert.match(html, /id="ringSvg"/);
  assert.match(html, /Choosing a lane selects the drawing anchors\. It does not settle a disk\./);
  assert.match(html, /The ring is a drawing of selected theories by spectrum\. It is not a sky and it is not a force\./);
  assert.match(html, /The graph draws only the relationships already listed\. It does not add a link\./);
  assert.equal(html.includes('/api/lean'), false);
  assert.equal(html.includes("status:'proved'"), false);
  assert.equal(html.toLowerCase().includes('most likely'), false);
  assert.equal(html.includes('dataReceipt:true'), false);
  assert.equal(html.includes('dataReceipt: true'), false);
  assert.match(html, /id="physicsBoxes" class="box-grid" data-catalog="physics"/);
  assert.match(html, /id="mathBoxes" class="box-grid" data-catalog="math"/);
  assert.match(html, /id="fusionMap" class="fusion-list" data-catalog="fusion"/);
});

test('chat-matrix draws a glass plate, Hebrew layer indices, milled coins, and a neon pathway', async () => {
  const html = await readFile(new URL('../public/chat-matrix.html', import.meta.url), 'utf8');
  assert.match(html, /function drawGlassPlate/);
  assert.match(html, /HEBREW_LAYERS/);
  assert.match(html, /milled gold rim/);
  assert.match(html, /#35e7f2/);
  assert.match(html, /var COLS = 6, ROWS = 13/);
  assert.match(html, /aria-label="Plinko board"/);
  assert.match(html, /aria-label="Board chat"/);
});
