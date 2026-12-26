// Phase 2 design system — semantic tokens from spec 04 (Design system and
// first-30-seconds test). Components consume these semantic tokens, not
// repeated ad hoc hex values. Theme changes must not change simulation
// behavior. The fall rule and gate are untouched by this module.

export const DESIGN_TOKENS = Object.freeze({
  color: Object.freeze({
    canvas: '#040407',
    surface: '#050508',
    surfaceRaised: '#0a0b10',
    textPrimary: '#F3EFE4',
    textSecondary: '#B7B1A4',
    neonCyan: '#35E7F2',
    neonMagenta: '#F064E8',
    success: '#65E6A6',
    warning: '#FFD166',
    error: '#FF7185',
    border: '#3A3428',
    focus: '#E6C35C',
    void: '#040407',
    obsidian: '#050508',
    glass: '#0a0b10',
    gold: '#c9a227',
    goldLuminous: '#e6c35c',
    bronze: '#8a6f28',
    pathway: '#35E7F2',
    specular: 'rgba(230, 195, 92, 0.28)',
    hairlineGold: 'rgba(201, 162, 39, 0.42)',
    hairlineIndigo: 'rgba(120, 132, 168, 0.28)',
  }),
  glass: Object.freeze({
    blur: '18px',
    paneAlpha: 0.72,
    raisedAlpha: 0.84,
  }),
  space: Object.freeze({ 1: '4px', 2: '8px', 3: '12px', 4: '16px', 5: '24px', 6: '32px' }),
  radius: Object.freeze({ control: '8px', panel: '12px' }),
  type: Object.freeze({
    body: '15px / 1.45',
    small: '13px / 1.4',
    heading: 'clamp(1.15rem, 1.8vw, 1.55rem)',
    glyph: '12px / 1.2',
  }),
  motion: Object.freeze({ short: '150ms' }),
});

// Each hue carries one meaning. Decorative rainbow use is out of scope.
export const SEMANTIC_COLORS = Object.freeze({
  void: Object.freeze({ hex: '#040407', meaning: 'page void behind the glass' }),
  obsidian: Object.freeze({ hex: '#050508', meaning: 'obsidian glass pane' }),
  glass: Object.freeze({ hex: '#0a0b10', meaning: 'raised translucent pane' }),
  gold: Object.freeze({ hex: '#c9a227', meaning: 'seal, glyph, convergence, and the unclaimed prize' }),
  goldLuminous: Object.freeze({ hex: '#e6c35c', meaning: 'lit gold glyph and focus rim' }),
  bronze: Object.freeze({ hex: '#8a6f28', meaning: 'structural layer index, quiet and secondary' }),
  pathway: Object.freeze({ hex: '#35E7F2', meaning: 'the active neon drop pathway only' }),
  success: Object.freeze({ hex: '#65E6A6', meaning: 'a cell the disc passed' }),
  warning: Object.freeze({ hex: '#FFD166', meaning: 'frontier, not yet decided' }),
  error: Object.freeze({ hex: '#FF7185', meaning: 'dead end or split' }),
  magenta: Object.freeze({ hex: '#F064E8', meaning: 'reserved; not a board verdict' }),
});

export const CHI_RHO = '☧';

// Hebrew layer indices for the 13 depth rows. Labels only; not definitions.
export const HEBREW_LAYER_INDEX = Object.freeze([
  'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט', 'י', 'יא', 'יב', 'יג',
]);

export function layerGlyph(row) {
  const index = Number(row);
  if (!Number.isInteger(index) || index < 1 || index > HEBREW_LAYER_INDEX.length) return null;
  return HEBREW_LAYER_INDEX[index - 1];
}

function glyphTone(tone) {
  if (tone === 'bronze') return DESIGN_TOKENS.color.bronze;
  if (tone === 'luminous') return DESIGN_TOKENS.color.goldLuminous;
  return DESIGN_TOKENS.color.gold;
}

// Pure SVG seal: outer ring, inner ring, six-point geometry, Chi-Rho at the centre.
// No external assets.
export function sealSvg(options = {}) {
  const size = Number.isFinite(options.size) ? Math.max(16, options.size) : 64;
  const stroke = glyphTone(options.tone);
  const c = size / 2;
  const outer = size * 0.46;
  const inner = size * 0.34;
  const spoke = size * 0.30;
  const points = [];
  for (let i = 0; i < 6; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 3;
    points.push((c + Math.cos(a) * spoke).toFixed(2) + ',' + (c + Math.sin(a) * spoke).toFixed(2));
  }
  const triA = [points[0], points[2], points[4]].join(' ');
  const triB = [points[1], points[3], points[5]].join(' ');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size + '" aria-hidden="true" focusable="false">'
    + '<circle cx="' + c + '" cy="' + c + '" r="' + outer.toFixed(2) + '" fill="none" stroke="' + stroke + '" stroke-width="1.1"/>'
    + '<circle cx="' + c + '" cy="' + c + '" r="' + inner.toFixed(2) + '" fill="none" stroke="' + stroke + '" stroke-width="0.7" opacity="0.7"/>'
    + '<polygon points="' + triA + '" fill="none" stroke="' + stroke + '" stroke-width="0.7" opacity="0.85"/>'
    + '<polygon points="' + triB + '" fill="none" stroke="' + stroke + '" stroke-width="0.7" opacity="0.85"/>'
    + '<text x="' + c + '" y="' + (c + size * 0.08).toFixed(2) + '" text-anchor="middle" font-size="' + (size * 0.28).toFixed(2) + '" fill="' + stroke + '">' + CHI_RHO + '</text>'
    + '</svg>';
}

export function chiRhoSvg(options = {}) {
  const size = Number.isFinite(options.size) ? Math.max(12, options.size) : 32;
  const fill = glyphTone(options.tone);
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size + '" aria-hidden="true" focusable="false">'
    + '<text x="' + (size / 2) + '" y="' + (size * 0.72).toFixed(2) + '" text-anchor="middle" font-size="' + (size * 0.72).toFixed(2) + '" fill="' + fill + '">' + CHI_RHO + '</text>'
    + '</svg>';
}

// CSS custom-property names for the tokens above. index.html defines these
// on :root; this map is the single source of truth for their names.
export const TOKEN_PROPERTIES = Object.freeze({
  'color-canvas': DESIGN_TOKENS.color.canvas,
  'color-surface': DESIGN_TOKENS.color.surface,
  'color-surface-raised': DESIGN_TOKENS.color.surfaceRaised,
  'color-text-primary': DESIGN_TOKENS.color.textPrimary,
  'color-text-secondary': DESIGN_TOKENS.color.textSecondary,
  'color-neon-cyan': DESIGN_TOKENS.color.neonCyan,
  'color-neon-magenta': DESIGN_TOKENS.color.neonMagenta,
  'color-success': DESIGN_TOKENS.color.success,
  'color-warning': DESIGN_TOKENS.color.warning,
  'color-error': DESIGN_TOKENS.color.error,
  'color-border': DESIGN_TOKENS.color.border,
  'color-focus': DESIGN_TOKENS.color.focus,
  'color-void': DESIGN_TOKENS.color.void,
  'color-obsidian': DESIGN_TOKENS.color.obsidian,
  'color-glass': DESIGN_TOKENS.color.glass,
  'color-gold': DESIGN_TOKENS.color.gold,
  'color-gold-luminous': DESIGN_TOKENS.color.goldLuminous,
  'color-bronze': DESIGN_TOKENS.color.bronze,
  'color-pathway': DESIGN_TOKENS.color.pathway,
  'glass-blur': DESIGN_TOKENS.glass.blur,
  'space-1': DESIGN_TOKENS.space[1],
  'space-2': DESIGN_TOKENS.space[2],
  'space-3': DESIGN_TOKENS.space[3],
  'space-4': DESIGN_TOKENS.space[4],
  'space-5': DESIGN_TOKENS.space[5],
  'space-6': DESIGN_TOKENS.space[6],
  'radius-control': DESIGN_TOKENS.radius.control,
  'radius-panel': DESIGN_TOKENS.radius.panel,
});

// Minimal view: the clean minimal look. Hides the draggable lab-card grid
// (the 0.6.0 panels) and keeps the board, status bar, presets, copilot,
// and the Phase 2 panels visible. Persisted like the first-run marker;
// dismissal lasts for the current session only if storage is unavailable.
export const MINIMAL_VIEW_STORAGE_KEY = 'spectral-plinko:minimal-view:v1';
export const MINIMAL_VIEW_CLASS = 'minimal-view';

export function minimalViewFromStored(value) {
  return value === 'on';
}

export function minimalViewStoredValue(enabled) {
  return enabled ? 'on' : 'off';
}

// First-30-seconds test (spec 04): a manual, moderated procedure — no user
// tracking, no remote analytics, no production timer. These are the pass
// criteria; docs/first-30-seconds-test.md carries the full procedure.
export const FIRST_THIRTY_SECONDS = Object.freeze({
  participants: 5,
  passThreshold: 4,
  timeLimitSeconds: 30,
  moderatorPrompt: 'Take a quick look at this board. Tell me what you think it does, then show me what you would do first.',
  questions: Object.freeze([
    'What does the gate decide?',
    'What does one drop tell you?',
    'What does the board say about archived paths and the bottom prize?',
  ]),
  passCriteria: Object.freeze([
    'identify the board as a disk-drop simulation or equivalent in their own words',
    'locate the primary first-run action or intentionally choose Skip',
    'find the Active / Settled / Archived status and state legend',
    'describe that the existing gate stops a disk only where math and physics agree with the data, without claiming users can choose or alter this rule',
    'understand that one drop describes one run and does not establish a complete theory',
    'identify the bottom as one unclaimed prize, not a reward already earned',
  ]),
  // Any of these misunderstandings is release-blocking even if the numeric
  // threshold is met.
  releaseBlockingMisunderstandings: Object.freeze([
    'an archived path is active',
    'a drop proves a complete theory',
    'the bottom prize has been claimed',
  ]),
});

// The six 21st.dev patterns Grok declined (BLK-2698) stay declined.
// Phase 2 adds none of them.
export const DECLINED_PATTERNS = Object.freeze([
  'pan/pinch camera',
  'scroll parallax',
  'draggable panel grid',
  'kanban',
  'node graph',
  'globe',
]);
