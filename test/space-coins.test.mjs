import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseNaturalDrop, resolveThinker } from '../public/space-nl-drop.mjs';
import {
  YETT_NUMBER,
  YETT_STALL_LAYER,
  YETT_COIN,
  isYett,
  yettShouldStall,
  neonPathwayFor,
  YETT_GOLD,
  distinctPathways,
} from '../public/space-yett-coin.mjs';

const roster = [
  { name: 'Einstein' },
  { name: 'Newton' },
  { name: 'Maxwell' },
  { name: 'R.W. Yett', alias: ['yett', 'rw yett'], number: 386 },
];

test('natural-language drops resolve one or two roster names', () => {
  assert.deepEqual(parseNaturalDrop('drop Einstein', roster).names, ['Einstein']);
  assert.deepEqual(parseNaturalDrop('drop Newton / Maxwell', roster).names, ['Newton', 'Maxwell']);
  assert.deepEqual(parseNaturalDrop('drop Newton/Maxwell', roster).names, ['Newton', 'Maxwell']);
  assert.deepEqual(parseNaturalDrop('drop R.W. Yett', roster).names, ['R.W. Yett']);
  assert.equal(resolveThinker('Yett', roster).name, 'R.W. Yett');
  assert.equal(parseNaturalDrop('explain Einstein', roster), null);
});

test('unknown drop names are reported, not invented', () => {
  const parsed = parseNaturalDrop('drop Nobody / Einstein', roster);
  assert.equal(parsed.ok, false);
  assert.deepEqual(parsed.missing, ['Nobody']);
});

test('R.W. Yett is coin 386 and stalls at layer 9', () => {
  assert.equal(YETT_NUMBER, 386);
  assert.equal(YETT_STALL_LAYER, 9);
  assert.equal(YETT_COIN.gold, true);
  assert.equal(isYett({ name: 'R.W. Yett' }), true);
  assert.equal(yettShouldStall({ name: 'R.W. Yett' }, 7), false);
  assert.equal(yettShouldStall({ name: 'R.W. Yett' }, 8), true);
  assert.equal(yettShouldStall({ name: 'Einstein' }, 8), false);
  assert.equal(yettShouldStall({ name: 'R.W. Yett' }, -1), false);
});

test('each coin gets a neon pathway hue', () => {
  const colors = distinctPathways(['Einstein', 'Newton', 'R.W. Yett']);
  assert.equal(colors.length, 3);
  assert.equal(new Set(colors).size, 3);
  assert.match(neonPathwayFor('Einstein', 0), /^#[0-9a-f]{6}$/i);
  assert.equal(YETT_GOLD, '#ffd60a');
  for (let i = 0; i < 12; i++) assert.equal(neonPathwayFor('R.W. Yett', i), '#ffd60a');
});

test('chat-matrix adds Yett as 386 and wires drop, neon, and layer popouts', async () => {
  const html = await readFile(new URL('../public/chat-matrix.html', import.meta.url), 'utf8');
  assert.match(html, /name: "R\.W\. Yett"/);
  assert.match(html, /number: 386/);
  assert.match(html, /space-nl-drop\.mjs/);
  assert.match(html, /space-yett-coin\.mjs/);
  assert.match(html, /yettShouldStall/);
  assert.match(html, /function inspectLayer/);
  assert.match(html, /disc\.neon/);
  assert.match(html, /stalled at layer 9/);
});
