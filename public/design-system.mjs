// Phase 2 design system — semantic tokens from spec 04 (Design system and
// first-30-seconds test). Components consume these semantic tokens, not
// repeated ad hoc hex values. Theme changes must not change simulation
// behavior. The fall rule and gate are untouched by this module.

export const DESIGN_TOKENS = Object.freeze({
  color: Object.freeze({
    canvas: '#080B14',
    surface: '#111827',
    surfaceRaised: '#182235',
    textPrimary: '#F4F7FF',
    textSecondary: '#B8C3D9',
    neonCyan: '#35E7F2',
    neonMagenta: '#F064E8',
    success: '#65E6A6',
    warning: '#FFD166',
    error: '#FF7185',
    border: '#39465D',
    focus: '#FFFFFF',
  }),
  space: Object.freeze({ 1: '4px', 2: '8px', 3: '12px', 4: '16px', 5: '24px', 6: '32px' }),
  radius: Object.freeze({ control: '8px', panel: '12px' }),
  type: Object.freeze({
    body: '16px / 1.5',
    small: '14px / 1.45',
    heading: 'clamp(1.25rem, 2vw, 1.75rem)',
  }),
  motion: Object.freeze({ short: '150ms' }),
});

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
