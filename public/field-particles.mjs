// Ambient dots drawn on the canvas. They are drawings, not rigid bodies.
// A pointer nudges the drift. It does not push a disk.

export function fieldParticles(count, width, height, time, pointer) {
  const dots = [];
  const n = Math.max(0, count | 0);
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  const t = Number(time) || 0;
  for (let i = 0; i < n; i += 1) {
    const seed = i * 12.9898;
    let x = (Math.sin(seed) * 0.5 + 0.5) * w + Math.sin(t * 0.15 + i) * 12;
    let y = (Math.cos(seed * 1.3) * 0.5 + 0.5) * h + Math.cos(t * 0.12 + i * 0.7) * 10;
    if (pointer && Number.isFinite(pointer.x) && Number.isFinite(pointer.y)) {
      const dx = pointer.x - x;
      const dy = pointer.y - y;
      const distance = Math.hypot(dx, dy) || 1;
      const pull = Math.min(14, 700 / distance);
      x += (dx / distance) * pull * 0.2;
      y += (dy / distance) * pull * 0.2;
    }
    dots.push({
      x,
      y,
      r: 0.7 + (i % 3) * 0.22,
      alpha: 0.16,
      gold: i % 2 === 0,
    });
  }
  return dots;
}
