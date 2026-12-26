// Visual only. Depth is how far down the board a disk has reached.
// A settled disk keeps the brightness of its deepest point.

export function depthFraction(maxY, boardHeight) {
  const height = Number(boardHeight);
  if (!Number.isFinite(height) || height <= 0) return 0;
  const y = Number(maxY);
  if (!Number.isFinite(y)) return 0;
  return Math.min(1, Math.max(0, y / height));
}

export function trailBrightness(depthFractionValue) {
  const t = Math.min(1, Math.max(0, Number(depthFractionValue) || 0));
  return {
    alpha: 0.22 + t * 0.73,
    blur: 2 + t * 16,
    widthScale: 0.85 + t * 0.7,
  };
}

// The active drop pathway is neon cyan, distinct from gold glyph work.
export const PATHWAY_NEON = '#35E7F2';
