import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import {
  HERO04_EPISTEMIC_ANCHOR,
  HERO04_SEAL_PLACEHOLDER,
  HERO04_SHOWCASE_CREW,
  fallbackSealSvg,
  evaluatePegStep,
  resolveStallState,
  assignDistinctPathways,
} from '../public/space-hero-physics.mjs';
import { YETT_COIN, YETT_GOLD } from '../public/space-yett-coin.mjs';

const ROOT = path.resolve(new URL('..', import.meta.url).pathname);

test('HERO04 assigns a distinct pathway color to every coin in a drop', () => {
  const crew = [
    { name: 'Galileo', number: 1 },
    { name: 'Einstein', number: 2 },
    YETT_COIN,
    { name: 'Ramanujan', number: 3 },
    { name: 'Noether', number: 4 },
  ];
  const colors = assignDistinctPathways(crew);
  assert.equal(colors.length, crew.length);
  assert.equal(new Set(colors).size, crew.length, 'every coin gets a unique pathway color');
  assert.equal(colors[2], YETT_GOLD, 'R.W. Yett coin #386 keeps gold pathway');
});

test('HERO04 Ryan coin (#386) obeys the exact same physics/gravity/deflection rules — zero rigging', () => {
  const fixedRng = () => 0.5;
  const controlThinker = {
    name: 'Control Physicist',
    number: 99,
    p: [...YETT_COIN.p],
    z: 0.25,
    gold: false,
  };
  const yettThinker = {
    ...YETT_COIN,
    z: 0.25,
  };
  const candidates = [
    { col: 1, row: 4, domain: 0, diff: 6.2, attempts: 0, lit: false, litBatch: 0 },
    { col: 3, row: 4, domain: 2, diff: 7.4, attempts: 1, lit: true, litBatch: 1 },
  ];
  const context = {
    others: [
      { col: 2, row: 4, state: 'falling', thinker: { p: [8, 7, 6, 5, 9, 8], z: -0.4 } },
      { col: 4, row: 3, state: 'settled', thinker: { p: [5, 9, 8, 6, 7, 6], z: 0.5 } },
    ],
  };

  const controlStep = evaluatePegStep(
    { thinker: controlThinker, col: 2, batch: 2 },
    candidates,
    context,
    fixedRng
  );
  const yettStep = evaluatePegStep(
    { thinker: yettThinker, col: 2, batch: 2 },
    candidates,
    context,
    fixedRng
  );

  assert.deepEqual(
    {
      col: yettStep.cell.col,
      row: yettStep.cell.row,
      margin: yettStep.margin,
      own: yettStep.own,
      syn: yettStep.syn,
      conv: yettStep.conv,
    },
    {
      col: controlStep.cell.col,
      row: controlStep.cell.row,
      margin: controlStep.margin,
      own: controlStep.own,
      syn: controlStep.syn,
      conv: controlStep.conv,
    },
    'R.W. Yett must produce byte-for-byte identical margin and deflection to an identical non-Yett coin'
  );
});

test('HERO04 honest stall settles on negative margin without fake nudges and respects layer-9 stall', () => {
  const toughCandidates = [
    { col: 1, row: 5, domain: 5, diff: 12.0, attempts: 0, lit: false, litBatch: 0 },
  ];
  const decision = evaluatePegStep(
    { thinker: { name: 'Tester', p: [4, 4, 4, 4, 4, 4], z: 0.1 }, col: 2, batch: 1 },
    toughCandidates,
    { others: [] },
    () => 0.5
  );
  assert.ok(decision.margin < 0);
  const deadEnd = resolveStallState(decision, { name: 'Tester' }, 4);
  assert.equal(deadEnd.stalled, true);
  assert.equal(deadEnd.reason, 'dead-end');
  assert.equal(deadEnd.honest, true);

  const yettStall = resolveStallState({ margin: 2.5, exit: false }, YETT_COIN, 8);
  assert.equal(yettStall.stalled, true);
  assert.equal(yettStall.reason, 'layer-9-stall');
  assert.equal(yettStall.honest, true);

  const advance = resolveStallState({ margin: 1.2, exit: false }, { name: 'Tester' }, 3);
  assert.equal(advance.stalled, false);
});

test('HERO04 epistemic anchor and plain geometric fallback seal placeholder are present in chat-matrix.html', async () => {
  assert.equal(HERO04_EPISTEMIC_ANCHOR, 'Falling is not proving.');
  assert.equal(HERO04_SEAL_PLACEHOLDER.isPlaceholder, true);
  assert.equal(HERO04_SEAL_PLACEHOLDER.assetFound, false);
  assert.equal(HERO04_SHOWCASE_CREW.includes('R.W. Yett'), true);

  const svg = fallbackSealSvg({ size: 28 });
  assert.match(svg, /data-seal-placeholder="true"/);
  assert.equal(svg.includes('https://'), false);

  const html = await readFile(path.join(ROOT, 'public/chat-matrix.html'), 'utf8');
  assert.match(html, /Falling is not proving./i);
  assert.match(html, /space-hero-physics.mjs/);
  assert.match(html, /data-seal-placeholder="true"/);
  assert.match(html, /hero04-bar/);
});

test('HERO04 zero legacy-host references and zero LAN host bindings across the entire repository', async () => {
  async function walk(dir) {
    const out = [];
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.name === '.git' || entry.name === 'node_modules') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...(await walk(full)));
      else if (entry.isFile()) out.push(full);
    }
    return out;
  }

  const files = await walk(ROOT);
  const legacyHits = [];
  const hostHits = [];
  for (const file of files) {
    const rel = path.relative(ROOT, file);
    const text = await readFile(file, 'utf8');
    const legacyHostRe = new RegExp('base' + '44', 'i');
    if (legacyHostRe.test(text)) legacyHits.push(rel);
    const hostRe = new RegExp('--' + 'host\\b|server\\.' + 'host\\b');
    if (hostRe.test(text)) hostHits.push(rel);
  }
  assert.deepEqual(legacyHits, [], 'zero legacy-host references allowed anywhere in repo');
  assert.deepEqual(hostHits, [], 'zero LAN host bindings allowed');
});
