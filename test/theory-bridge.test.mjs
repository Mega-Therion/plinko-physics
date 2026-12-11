import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  ZOOM_LADDER,
  BRIDGE_FILTERS,
  buildCatalog,
  theoriesForFilter,
  defaultPair,
  partnerFor,
  bridgeReading,
  rowRole,
} from '../public/theory-bridge.mjs';

const PHYSICS_BOXES = [
  { id: 'classical', name: 'Classical mechanics', items: [['Newtonian mechanics', .18, 3], ['Hamiltonian mechanics', .34, 5]] },
  { id: 'relativity', name: 'Relativity & geometry', items: [['General relativity', .67, 7]] },
];
const MATH_BOXES = [
  { id: 'foundations', name: 'Foundations & core', items: [['Euclidean geometry', .06], ['Calculus', .22]] },
  { id: 'structures', name: 'Structures & spaces', items: [['Topology', .63], ['Differential geometry', .7]] },
];
const RELATIONSHIPS = [
  { source: 'General relativity', target: 'Differential geometry', type: 'uses', basis: 'Spacetime modeled as a differentiable manifold with metric structure.' },
];
const catalog = buildCatalog(PHYSICS_BOXES, MATH_BOXES);

test('zoom ladder is four center-out stops and branches share a stop with topologies', () => {
  assert.deepEqual(ZOOM_LADDER.map((stop) => stop.id), ['ontology', 'branches', 'categories', 'spectrum']);
  assert.equal(ZOOM_LADDER[1].label, 'Branches / topologies');
  assert.deepEqual(BRIDGE_FILTERS, ['math', 'physics', 'combined']);
});

test('each filter sees only its overlay, and combined sees both', () => {
  assert.equal(theoriesForFilter(catalog, 'math').every((theory) => theory.kind === 'math'), true);
  assert.equal(theoriesForFilter(catalog, 'physics').every((theory) => theory.kind === 'physics'), true);
  assert.equal(theoriesForFilter(catalog, 'math').length, 4);
  assert.equal(theoriesForFilter(catalog, 'physics').length, 3);
  assert.equal(theoriesForFilter(catalog, 'combined').length, 7);
});

test('combined default pair is the existing differential-geometry fusion link', () => {
  const pair = defaultPair(catalog, 'combined');
  assert.equal(pair.a.name, 'Differential geometry');
  assert.equal(pair.b.name, 'General relativity');
  const reading = bridgeReading({ a: pair.a, b: pair.b, filter: 'combined', zoom: 'ontology', relationships: RELATIONSHIPS });
  assert.equal(reading.cross, true);
  assert.equal(reading.link.type, 'uses');
  assert.match(reading.detail, /not a physical force/);
  assert.match(reading.detail, /not an equivalence/);
});

test('math and physics filters read families without inventing a fusion link', () => {
  const math = defaultPair(catalog, 'math');
  const physics = defaultPair(catalog, 'physics');
  assert.notEqual(math.a.category, math.b.category);
  assert.equal(physics.a.category, 'Classical mechanics');
  const same = bridgeReading({
    a: catalog.find((theory) => theory.name === 'Newtonian mechanics'),
    b: catalog.find((theory) => theory.name === 'Hamiltonian mechanics'),
    filter: 'physics',
    zoom: 'ontology',
    relationships: RELATIONSHIPS,
  });
  assert.equal(same.headline, 'Shared family: Classical mechanics');
  assert.equal(same.link, null);
  const branches = bridgeReading({ a: math.a, b: math.b, filter: 'math', zoom: 'branches', relationships: RELATIONSHIPS });
  assert.match(branches.headline, /Two branches/);
  assert.match(branches.detail, /Branches and topologies stay on this one stop/);
});

test('a same-overlay pair is not the combined cross-reading', () => {
  const a = catalog.find((theory) => theory.name === 'Newtonian mechanics');
  const b = catalog.find((theory) => theory.name === 'General relativity');
  const reading = bridgeReading({ a, b, filter: 'combined', zoom: 'ontology', relationships: RELATIONSHIPS });
  assert.equal(reading.cross, false);
  assert.equal(reading.headline, 'Same overlay');
  assert.equal(reading.link, null);
});

test('a kept theory whose partner left the filter gets a different family', () => {
  const math = theoriesForFilter(catalog, 'math');
  const kept = math.find((theory) => theory.name === 'Differential geometry');
  const partner = partnerFor(math, kept);
  assert.notEqual(partner.category, kept.category);
  assert.equal(partner.kind, 'math');
});

test('row roles mark anchors, the span between them, and the outside rows', () => {
  const a = catalog.find((theory) => theory.name === 'Differential geometry');
  const b = catalog.find((theory) => theory.name === 'General relativity');
  assert.equal(a.maxTier, 8);
  assert.equal(b.maxTier, 7);
  assert.equal(rowRole(8, a, b), 'anchor-a');
  assert.equal(rowRole(7, a, b), 'anchor-b');
  assert.equal(rowRole(11, a, b), 'outside');
  const close = bridgeReading({ a, b, filter: 'combined', zoom: 'spectrum', row: 7, tierName: 'Semi-Riemannian curvature', relationships: RELATIONSHIPS });
  assert.equal(close.role, 'anchor-b');
  assert.match(close.detail, /R07 · Semi-Riemannian curvature/);
  assert.match(close.detail, /not a scientific ranking/);
});

test('the board page exposes the three filters, four zoom stops, and both theory pickers', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const served = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.equal(served, html);
  for (const marker of [
    'id="theoryA"',
    'id="theoryB"',
    'data-filter="math"',
    'data-filter="physics"',
    'data-filter="combined"',
    'data-zoom="ontology"',
    'data-zoom="branches"',
    'data-zoom="categories"',
    'data-zoom="spectrum"',
    'id="bridgeReadout"',
    'id="rowPips"',
    'id="dropPair"',
    "from './theory-bridge.mjs'",
  ]) assert.ok(html.includes(marker), marker);
});
