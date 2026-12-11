// Direction-of-travel guide drawing. The rows stay level.
// Matter.js owns disk motion and bounce. These lines are visual guides only:
// not a force, not a score, and not a proof. The bottom mark stays unclaimed.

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
