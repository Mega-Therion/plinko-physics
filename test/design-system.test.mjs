import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  DESIGN_TOKENS, TOKEN_PROPERTIES, MINIMAL_VIEW_STORAGE_KEY, MINIMAL_VIEW_CLASS,
  minimalViewFromStored, minimalViewStoredValue, FIRST_THIRTY_SECONDS, DECLINED_PATTERNS,
  SEMANTIC_COLORS, CHI_RHO, HEBREW_LAYER_INDEX, layerGlyph, sealSvg, chiRhoSvg,
} from '../public/design-system.mjs';

test('design tokens carry the dark-glass and gold defaults', () => {
  assert.equal(DESIGN_TOKENS.color.canvas, '#040407');
  assert.equal(DESIGN_TOKENS.color.surface, '#050508');
  assert.equal(DESIGN_TOKENS.color.surfaceRaised, '#0a0b10');
  assert.equal(DESIGN_TOKENS.color.textPrimary, '#F3EFE4');
  assert.equal(DESIGN_TOKENS.color.textSecondary, '#B7B1A4');
  assert.equal(DESIGN_TOKENS.color.neonCyan, '#35E7F2');
  assert.equal(DESIGN_TOKENS.color.neonMagenta, '#F064E8');
  assert.equal(DESIGN_TOKENS.color.success, '#65E6A6');
  assert.equal(DESIGN_TOKENS.color.warning, '#FFD166');
  assert.equal(DESIGN_TOKENS.color.error, '#FF7185');
  assert.equal(DESIGN_TOKENS.color.border, '#3A3428');
  assert.equal(DESIGN_TOKENS.color.focus, '#E6C35C');
  assert.deepEqual(Object.values(DESIGN_TOKENS.space), ['4px', '8px', '12px', '16px', '24px', '32px']);
  assert.equal(DESIGN_TOKENS.radius.control, '8px');
  assert.equal(DESIGN_TOKENS.radius.panel, '12px');
  assert.equal(DESIGN_TOKENS.type.body, '15px / 1.45');
  assert.equal(DESIGN_TOKENS.type.small, '13px / 1.4');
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

test('dark-glass hierarchy and gold glyph palette are named tokens', () => {
  assert.equal(DESIGN_TOKENS.color.void, '#040407');
  assert.equal(DESIGN_TOKENS.color.obsidian, '#050508');
  assert.equal(DESIGN_TOKENS.color.glass, '#0a0b10');
  assert.equal(DESIGN_TOKENS.color.gold, '#c9a227');
  assert.equal(DESIGN_TOKENS.color.goldLuminous, '#e6c35c');
  assert.equal(DESIGN_TOKENS.color.bronze, '#8a6f28');
  assert.equal(DESIGN_TOKENS.color.pathway, '#35E7F2');
  assert.equal(DESIGN_TOKENS.glass.blur, '18px');
  assert.equal(TOKEN_PROPERTIES['color-void'], '#040407');
  assert.equal(TOKEN_PROPERTIES['color-gold'], '#c9a227');
  assert.equal(TOKEN_PROPERTIES['color-pathway'], '#35E7F2');
});

test('semantic colors each carry one documented meaning', () => {
  assert.equal(SEMANTIC_COLORS.gold.meaning, 'seal, glyph, convergence, and the unclaimed prize');
  assert.equal(SEMANTIC_COLORS.pathway.meaning, 'the active neon drop pathway only');
  assert.equal(SEMANTIC_COLORS.bronze.meaning, 'structural layer index, quiet and secondary');
  assert.equal(SEMANTIC_COLORS.error.meaning, 'dead end or split');
  assert.equal(SEMANTIC_COLORS.success.hex, DESIGN_TOKENS.color.success);
  for (const entry of Object.values(SEMANTIC_COLORS)) {
    assert.equal(typeof entry.hex, 'string');
    assert.ok(entry.meaning.length > 8);
  }
});

test('seal and glyph helpers are pure SVG with Chi-Rho and 13 Hebrew layer indices', async () => {
  assert.equal(CHI_RHO, '☧');
  assert.equal(HEBREW_LAYER_INDEX.length, 13);
  assert.equal(layerGlyph(1), 'א');
  assert.equal(layerGlyph(13), 'יג');
  assert.equal(layerGlyph(0), null);
  assert.equal(layerGlyph(14), null);
  const seal = sealSvg({ size: 64 });
  assert.match(seal, /^<svg /);
  assert.match(seal, /<circle /);
  assert.match(seal, /<polygon /);
  assert.match(seal, /☧/);
  assert.match(seal, /#c9a227/);
  assert.equal(seal.includes('http://') && !seal.includes('http://www.w3.org/2000/svg'), false);
  assert.equal(seal.includes('https://'), false);
  const rho = chiRhoSvg({ tone: 'luminous' });
  assert.match(rho, /☧/);
  assert.match(rho, /#e6c35c/);
  const chat = await readFile(new URL('../public/chat-matrix.html', import.meta.url), 'utf8');
  for (const name of ['color-void', 'color-obsidian', 'color-glass', 'color-gold', 'color-gold-luminous', 'color-bronze', 'color-pathway', 'glass-blur']) {
    assert.ok(chat.includes('--' + name + ':'), name + ' must be defined in chat-matrix.html');
  }
});
