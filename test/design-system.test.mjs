import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  DESIGN_TOKENS, TOKEN_PROPERTIES, MINIMAL_VIEW_STORAGE_KEY, MINIMAL_VIEW_CLASS,
  minimalViewFromStored, minimalViewStoredValue, FIRST_THIRTY_SECONDS, DECLINED_PATTERNS,
} from '../public/design-system.mjs';

test('design tokens carry the spec 04 defaults', () => {
  assert.equal(DESIGN_TOKENS.color.canvas, '#080B14');
  assert.equal(DESIGN_TOKENS.color.surface, '#111827');
  assert.equal(DESIGN_TOKENS.color.surfaceRaised, '#182235');
  assert.equal(DESIGN_TOKENS.color.textPrimary, '#F4F7FF');
  assert.equal(DESIGN_TOKENS.color.textSecondary, '#B8C3D9');
  assert.equal(DESIGN_TOKENS.color.neonCyan, '#35E7F2');
  assert.equal(DESIGN_TOKENS.color.neonMagenta, '#F064E8');
  assert.equal(DESIGN_TOKENS.color.success, '#65E6A6');
  assert.equal(DESIGN_TOKENS.color.warning, '#FFD166');
  assert.equal(DESIGN_TOKENS.color.error, '#FF7185');
  assert.equal(DESIGN_TOKENS.color.border, '#39465D');
  assert.equal(DESIGN_TOKENS.color.focus, '#FFFFFF');
  assert.deepEqual(Object.values(DESIGN_TOKENS.space), ['4px', '8px', '12px', '16px', '24px', '32px']);
  assert.equal(DESIGN_TOKENS.radius.control, '8px');
  assert.equal(DESIGN_TOKENS.radius.panel, '12px');
  assert.equal(DESIGN_TOKENS.type.body, '16px / 1.5');
  assert.equal(DESIGN_TOKENS.type.small, '14px / 1.45');
  assert.equal(DESIGN_TOKENS.motion.short, '150ms');
});

test('token custom properties exist in the page CSS, adapted to the existing theme', async () => {
  // Spec 04: tokens adapt their exact hex values to the existing theme
  // (the current dark neon colors stay where they already exist); the
  // spec defaults in DESIGN_TOKENS apply where a token is missing.
  // So the page must define every token property by name — the module
  // holds the defaults, the page holds the adapted values.
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  for (const name of Object.keys(TOKEN_PROPERTIES)) {
    assert.ok(html.includes(`--${name}:`), `--${name} must be defined in index.html`);
  }
  // New Phase 2 styles consume semantic tokens, not ad hoc hex values.
  assert.match(html, /var\(--color-surface\)/);
  assert.match(html, /var\(--color-text-primary\)/);
  assert.match(html, /var\(--color-neon-cyan\)/);
});

test('minimal view state round-trips through storage values', () => {
  assert.equal(minimalViewFromStored('on'), true);
  assert.equal(minimalViewFromStored('off'), false);
  assert.equal(minimalViewFromStored(null), false);
  assert.equal(minimalViewStoredValue(true), 'on');
  assert.equal(minimalViewStoredValue(false), 'off');
  assert.equal(MINIMAL_VIEW_STORAGE_KEY, 'spectral-plinko:minimal-view:v1');
  assert.equal(MINIMAL_VIEW_CLASS, 'minimal-view');
});

test('first-30-seconds test requires 4 of 5 and names the release-blocking misunderstandings', () => {
  assert.equal(FIRST_THIRTY_SECONDS.participants, 5);
  assert.equal(FIRST_THIRTY_SECONDS.passThreshold, 4);
  assert.equal(FIRST_THIRTY_SECONDS.timeLimitSeconds, 30);
  assert.equal(FIRST_THIRTY_SECONDS.questions.length, 3);
  assert.equal(FIRST_THIRTY_SECONDS.passCriteria.length, 6);
  assert.deepEqual([...FIRST_THIRTY_SECONDS.releaseBlockingMisunderstandings], [
    'an archived path is active',
    'a drop proves a complete theory',
    'the bottom prize has been claimed',
  ]);
});

test('the six declined 21st.dev patterns stay declined', () => {
  assert.deepEqual([...DECLINED_PATTERNS], [
    'pan/pinch camera',
    'scroll parallax',
    'draggable panel grid',
    'kanban',
    'node graph',
    'globe',
  ]);
});
