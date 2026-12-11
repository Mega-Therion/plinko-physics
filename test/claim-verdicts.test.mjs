import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildCatalog } from '../public/theory-bridge.mjs';
import { claimForTheory, verdictForClaim } from '../public/claim-verdicts.mjs';

const physics = [
  { id: 'relativity', name: 'Relativity & geometry', items: [['General relativity', 0.67, 7]] },
];
const math = [
  { id: 'structures', name: 'Structures & spaces', items: [['Differential geometry', 0.7]] },
];

test('a verdict stays on one claim and stays unbound for every catalog entry', () => {
  const catalog = buildCatalog(physics, math);
  for (const theory of catalog) {
    const verdict = verdictForClaim({ ...claimForTheory(theory), status: 'proved' });
    assert.equal(verdict.claimId, `claim:${theory.id}`);
    assert.equal(verdict.status, 'unbound');
    assert.match(verdict.reason, /this claim only/);
    assert.equal(Object.hasOwn(verdict, 'proved'), false);
  }
  const missing = verdictForClaim({ claimId: 'theory:General relativity', statement: 'the whole theory' });
  assert.equal(missing.status, 'unbound');
  assert.match(missing.reason, /one claim id and one statement/);
});

test('the page shows the mock and does not run a prover', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const served = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.equal(served, html);
  assert.match(html, /from '\.\/claim-verdicts\.mjs'/);
  assert.match(html, /verdictForClaim\(/);
  assert.match(html, /id="claimVerdictText"/);
  assert.equal(html.includes('/api/lean'), false);
  assert.equal(html.includes('/api/verify'), false);
  assert.equal(html.includes("status:'proved'"), false);
  assert.equal(html.includes('proved:true'), false);
});
