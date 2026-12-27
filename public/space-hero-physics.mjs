// HERO04 — Plinko Physics showcase invariants.
// Shared between public/chat-matrix.html and automated invariant tests.
// Every coin, including R.W. Yett (#386), obeys the exact same fall,
// gravitation, and peg-deflection math: no special gravity, no biased
// deflection, no rigging. Falling is not proving.

import { distinctPathways, isYett, yettShouldStall, YETT_GOLD } from "./space-yett-coin.mjs";

export const HERO04_EPISTEMIC_ANCHOR = "Falling is not proving.";

export const HERO04_SHOWCASE_CREW = Object.freeze([
  "Galileo",
  "R.W. Yett",
  "Ramanujan",
]);

// Seal rule (BLK-4248): no real רωy seal image/SVG asset exists in this
// repository, so HERO04 renders a plain geometric fallback seal placeholder,
// explicitly marked as a placeholder in code, DOM attributes, and comments.
export const HERO04_SEAL_PLACEHOLDER = Object.freeze({
  isPlaceholder: true,
  assetFound: false,
  label: "Geometric fallback seal placeholder",
  note: "No real רωy seal asset exists in this repository; plain geometric placeholder only.",
});

export function fallbackSealSvg(options = {}) {
  const size = Number(options.size || 28);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${size}" height="${size}" `,
    `data-seal-placeholder="true" role="img" aria-label="Geometric fallback seal placeholder">`,
    `<circle cx="16" cy="16" r="14" fill="rgba(10,11,16,0.9)" stroke="#c9a227" stroke-width="1.2"/>`,
    `<circle cx="16" cy="16" r="10" fill="none" stroke="rgba(230,195,92,0.45)" stroke-width="0.9"/>`,
    `<polygon points="16,7 24,16 16,25 8,16" fill="none" stroke="#e6c35c" stroke-width="1.1"/>`,
    `<circle cx="16" cy="16" r="2.1" fill="#e6c35c"/>`,
    `</svg>`,
  ].join("");
}

/**
 * Effective difficulty of a peg cell after prior honest attempts crack it.
 * Identical for every coin.
 */
export function effectiveDifficulty(cell) {
  return cell.diff - Math.min(2.4, (cell.attempts || 0) * 0.6);
}

/**
 * Core peg-deflection decision for one step down the 13-layer matrix.
 * Pure, deterministic when passed an rng() function.
 *
 * Invariant: this function NEVER inspects thinker.name, thinker.number,
 * thinker.gold, or isYett(). Ryan's coin (#386) and every other coin obey
 * the exact same gravity, companion synergy, convergence, foothold, and
 * deflection math.
 */
export function evaluatePegStep(disc, candidates, context = {}, rng = Math.random) {
  if (!candidates || !candidates.length) return { exit: true };
  const others = Array.isArray(context.others) ? context.others : [];
  const active = others.filter((o) => o.state === "falling" || o.state === "pausing");
  const centroid = active.length
    ? active.reduce((sum, o) => sum + o.col, 0) / active.length
    : disc.col;

  let best = null;
  for (const cell of candidates) {
    const own = disc.thinker.p[cell.domain];
    let syn = 0;
    for (const o of others) {
      const rate = o.state === "falling" || o.state === "pausing" ? 0.55 : 0.275;
      syn += Math.max(0, o.thinker.p[cell.domain] - own) * rate;
    }
    syn = Math.min(3.5, syn);
    const cluster = Math.min(0.8, active.length * 0.4);
    const conv = Math.min(
      0.7,
      0.35 * active.filter((o) => o.thinker.z * disc.thinker.z < 0).length
    );
    const foothold = cell.lit && cell.litBatch !== disc.batch ? 1.2 : 0;
    const luck = (rng() - 0.5) * 0.5;
    const margin =
      own +
      syn +
      cluster +
      conv +
      foothold -
      effectiveDifficulty(cell) -
      (active.length ? 0.12 * Math.abs(cell.col - centroid) : 0) +
      luck;

    if (!best || margin > best.margin) {
      best = { cell, margin, own, syn: syn + cluster, conv };
    }
  }
  return best;
}

/**
 * Honest stall check.
 * A coin stalls honestly when its best margin is negative (dead-end against a
 * peg box, with zero fake nudges or rigging) OR when the Space layer-9 rule
 * applies to coin #386.
 */
export function resolveStallState(decision, thinker, row) {
  if (yettShouldStall(thinker, row)) {
    return { stalled: true, reason: "layer-9-stall", honest: true };
  }
  if (decision && !decision.exit && decision.margin < 0) {
    return { stalled: true, reason: "dead-end", honest: true };
  }
  return { stalled: false, reason: null, honest: true };
}

/**
 * Assign each coin in a drop batch a guaranteed distinct pathway color.
 * R.W. Yett (#386) always receives YETT_GOLD; all other coins receive
 * distinct neon hues from distinctPathways().
 */
export function assignDistinctPathways(thinkers) {
  const names = thinkers.map((t) => (typeof t === "string" ? t : t.name));
  const colors = distinctPathways(names);
  return thinkers.map((t, i) => (isYett(t) ? YETT_GOLD : colors[i]));
}
