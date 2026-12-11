// Direction of travel on the board. The rows stay level.
// A peg bounce adds a horizontal velocity toward the center line.
// Deeper peg rows add more. The bottom mark is a drawing, and it stays unclaimed.
// This is not a new force, not a score, and not a proof.

const ROW_KICK = [0, 1.35, 1.9, 2.35, 2.8, 3.25, 3.7, 4.15, 4.6, 5.05, 5.5, 5.95];

export function inwardBias(x, centerX, row) {
  const px = Number(x);
  const cx = Number(centerX);
  if (!Number.isFinite(px) || !Number.isFinite(cx)) return { x: 0, y: 0 };
  const dx = cx - px;
  if (dx === 0) return { x: 0, y: 0 };
  const index = Math.max(1, Math.min(11, Math.round(Number(row) || 1)));
  const reach = Math.min(1, Math.abs(dx) / 240);
  const kick = ROW_KICK[index] * (0.45 + 0.55 * reach);
  return { x: Math.sign(dx) * kick, y: 0 };
}

// A bounce that is already running inward faster than this row's bias
// keeps that speed. A bounce running outward loses that outward part,
// up to the bias, and gains the bias toward the center. Vertical speed
// is left untouched by the caller.
export function bounceKick(vx, biasX) {
  const bias = Number(biasX);
  const speed = Number(vx);
  if (!Number.isFinite(bias) || bias === 0 || !Number.isFinite(speed)) return 0;
  const toward = Math.sign(bias);
  if (Math.sign(speed) === toward && Math.abs(speed) >= Math.abs(bias)) return 0;
  if (Math.sign(speed) === toward) return toward * (Math.abs(bias) - Math.abs(speed));
  const cancel = Math.min(Math.abs(speed), Math.abs(bias));
  return toward * (cancel + Math.abs(bias));
}

export function travelMark(width, height) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  return {
    left: { x: 18, y: 18 },
    right: { x: Math.max(18, w - 18), y: 18 },
    prize: { x: w / 2, y: Math.max(0, h - 16) },
    unclaimed: true,
  };
}
