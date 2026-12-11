// View camera for the board. Bodies stay in board coordinates.
// Screen and world convert through this camera so a click still hits the disk under the cursor.

export function clampCamera(camera, width, height) {
  const source = camera || {};
  const rawScale = Number.isFinite(source.scale) ? source.scale : 1;
  const scale = Math.min(2.4, Math.max(0.65, rawScale));
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  const limitX = w * (scale - 0.4);
  const limitY = h * (scale - 0.4);
  const x = Number.isFinite(source.x) ? source.x : 0;
  const y = Number.isFinite(source.y) ? source.y : 0;
  return {
    scale,
    x: Math.max(-limitX, Math.min(limitX, x)),
    y: Math.max(-limitY, Math.min(limitY, y)),
  };
}

export function screenToWorld(px, py, width, height, camera) {
  const c = clampCamera(camera, width, height);
  const cx = (Number(width) || 0) / 2;
  const cy = (Number(height) || 0) / 2;
  return {
    x: (px - cx) / c.scale + cx - c.x,
    y: (py - cy) / c.scale + cy - c.y,
  };
}

export function zoomAt(camera, width, height, px, py, nextScale) {
  const before = screenToWorld(px, py, width, height, camera);
  const scaled = clampCamera({ ...camera, scale: nextScale }, width, height);
  const cx = (Number(width) || 0) / 2;
  const cy = (Number(height) || 0) / 2;
  return clampCamera({
    scale: scaled.scale,
    x: (px - cx) / scaled.scale + cx - before.x,
    y: (py - cy) / scaled.scale + cy - before.y,
  }, width, height);
}

export function parallaxOf(camera, factor = 0.4) {
  const source = camera || {};
  const amount = Math.min(1, Math.max(0, Number.isFinite(factor) ? factor : 0.4));
  const scale = Number.isFinite(source.scale) ? source.scale : 1;
  return {
    x: (Number.isFinite(source.x) ? source.x : 0) * amount,
    y: (Number.isFinite(source.y) ? source.y : 0) * amount,
    scale: 1 + (scale - 1) * amount,
  };
}
