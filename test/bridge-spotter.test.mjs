import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { suggestBridge, spotterLine, suggestBridges } from '../public/bridge-spotter.mjs';

const math = {
  id: 'm',
  name: 'Euclidean geometry',
  settled: true,
  legs: { math: true, physics: false, data: false },
};
const physics = {
  id: 'p',
  name: 'Newton',
  settled: true,
  legs: { math: false, physics: true, data: false },
};

test('a math disk beside a physics disk still stops where the data receipt is missing', () => {
  const before = JSON.stringify(math);
  const suggestion = suggestBridge(math, [physics]);
  assert.equal(JSON.stringify(math), before);
  assert.equal(suggestion.label, 'Bridge spotter');
  assert.equal(suggestion.combined.math, true);
  assert.equal(suggestion.combined.physics, true);
  assert.equal(suggestion.combined.data, false);
  assert.equal(suggestion.stop.row, 2);
  assert.deepEqual(suggestion.stop.missing, ['data']);
  assert.equal(suggestion.grantsData, false);
  assert.equal(suggestion.decides, false);
  assert.equal(suggestion.status, 'suggestion');
  assert.equal(suggestion.decision, 'HUMAN_ONLY');
  assert.equal(suggestion.humanOnly, true);
  assert.ok(Array.isArray(suggestion.ruleFlags) && suggestion.ruleFlags.some((flag) => flag.label === 'RULE-FLAG' && flag.owner === 'Ryan'));
  assert.match(suggestion.text, /HUMAN_ONLY/);
  assert.equal(Object.hasOwn(suggestion, 'proved'), false);
  assert.equal(Object.hasOwn(suggestion, 'link'), false);
  assert.match(suggestion.text, /does not create a data receipt/);
  assert.match(suggestion.text, /does not call a model, drop a disk, decide a combination, or add a fusion link/);
});

test('a caller status cannot turn the suggestion into a proved verdict', () => {
  const suggestion = suggestBridge(math, [{ ...physics, status: 'proved', proved: true }]);
  assert.equal(suggestion.status, 'suggestion');
  assert.equal(Object.hasOwn(suggestion, 'proved'), false);
  assert.equal(suggestion.combined.data, false);
});

test('board disks are read from their missing-leg lists and still lack a receipt', () => {
  const suggestion = suggestBridge(
    { id: 'b', name: 'Euclid', settled: true, missingLegs: ['physics', 'data'] },
    [{ id: 'n', name: 'Newton', settled: true, missingLegs: ['math', 'data'] }],
  );
  assert.deepEqual(suggestion.supplied, ['physics']);
  assert.equal(suggestion.combined.data, false);
  assert.equal(suggestion.stop.row, 2);
  assert.equal(suggestion.grantsData, false);
});

test('an existing receipt is kept and is not described as created by the spotter', () => {
  const suggestion = suggestBridge(
    { id: 'b', name: 'Euclid', settled: true, legs: { math: true, physics: false, data: false } },
    [{ id: 'r', name: 'Receipt', settled: true, legs: { math: false, physics: true, data: true } }],
  );
  assert.equal(suggestion.combined.data, true);
  assert.equal(suggestion.grantsData, false);
  assert.equal(suggestion.stop.row, 11);
  assert.equal(suggestion.stop.passedAll, true);
  assert.match(suggestion.text, /did not create it/);
  assert.match(suggestion.text, /does not place that disk/);
});

test('two disks with the same missing legs produce no suggestion', () => {
  const line = spotterLine([math, { ...math, id: 'm2', name: 'Algebra' }]);
  assert.equal(line.key, null);
  assert.match(line.text, /No settled disk is missing a leg/);
  assert.match(line.text, /does not call a model/);
  assert.equal(Object.hasOwn(line, 'proved'), false);
});

test('a moving disk is not a partner, and a dismiss hides the pair', () => {
  assert.equal(suggestBridge(math, [{ ...physics, settled: false }]), null);
  const line = spotterLine([math, physics], []);
  assert.ok(line.key);
  const hidden = spotterLine([math, physics], [line.key]);
  assert.equal(hidden.key, null);
  assert.match(hidden.text, /No settled disk is missing a leg/);
});

test('the page shows the spotter and does not call a prover', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const served = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  const source = await readFile(new URL('../public/bridge-spotter.mjs', import.meta.url), 'utf8');
  assert.equal(served, html);
  assert.match(html, /from '\.\/bridge-spotter\.mjs'/);
  assert.match(html, /id="spotterText"/);
  assert.match(html, /id="dismissSpotter"/);
  assert.match(source, /grantsData: false/);
  assert.equal(source.includes('fetch('), false);
  assert.equal(html.includes('/api/lean'), false);
  assert.equal(html.includes('/api/verify'), false);
  assert.equal(html.includes("status:'proved'"), false);
  assert.equal(html.includes('proved:true'), false);
});

test('spotter proposes only catalog-resolved cross-domain typed links', () => {
  const catalog = [{id:'p:GR',name:'General relativity',kind:'physics'},{id:'m:DG',name:'Differential geometry',kind:'math'},{id:'p:QM',name:'Quantum mechanics',kind:'physics'}];
  const rels = [{source:'General relativity',target:'Differential geometry',type:'uses',basis:'Manifold formulation.'},{source:'Quantum mechanics',target:'Unknown',type:'uses'}];
  const result = suggestBridges(catalog,rels);
  assert.equal(result.length,1);
  assert.equal(result[0].aId,'p:GR');
  assert.equal(result[0].bId,'m:DG');
  assert.equal(result[0].proposalOnly,true);
  assert.equal(result[0].score,1);
  assert.match(result[0].reasons.join(' '),/Manifold formulation/);
});

test('all four declared fusion relationships can resolve to catalog pairs', () => {
  const catalog = [
    {id:'p:GR',name:'General relativity',kind:'physics'},
    {id:'m:DG',name:'Differential geometry',kind:'math'},
    {id:'p:QM',name:'Quantum mechanics',kind:'physics'},
    {id:'m:HS',name:'Hilbert spaces',kind:'math'},
    {id:'p:EM',name:'Electromagnetism',kind:'physics'},
    {id:'m:DF',name:'Differential forms',kind:'math'},
    {id:'p:CM',name:'Classical mechanics',kind:'physics'},
    {id:'m:SG',name:'Symplectic geometry',kind:'math'},
  ];
  const rels = [
    {source:'General relativity',target:'Differential geometry',type:'uses',basis:'A'},
    {source:'Quantum mechanics',target:'Hilbert spaces',type:'formulated in',basis:'B'},
    {source:'Electromagnetism',target:'Differential forms',type:'can be expressed with',basis:'C'},
    {source:'Classical mechanics',target:'Symplectic geometry',type:'uses',basis:'D'},
  ];
  assert.equal(suggestBridges(catalog, rels).length, 4);
});

test('the empty spotter line is still a HUMAN_ONLY decision with no rule flag', () => {
  const line = spotterLine([]);
  assert.equal(line.decision, 'HUMAN_ONLY');
  assert.equal(line.humanOnly, true);
  assert.deepEqual([...line.ruleFlags], []);
  assert.match(line.text, /HUMAN_ONLY/);
});

test('catalog bridge proposals are HUMAN_ONLY with a RULE-FLAG for Ryan', () => {
  const catalog = [{ id: 'p:GR', name: 'General relativity', kind: 'physics' }, { id: 'm:DG', name: 'Differential geometry', kind: 'math' }];
  const rels = [{ source: 'General relativity', target: 'Differential geometry', type: 'uses', basis: 'Manifold formulation.' }];
  const [proposal] = suggestBridges(catalog, rels);
  assert.equal(proposal.decision, 'HUMAN_ONLY');
  assert.equal(proposal.humanOnly, true);
  assert.ok(proposal.ruleFlags.some((flag) => flag.label === 'RULE-FLAG' && flag.owner === 'Ryan'));
});
