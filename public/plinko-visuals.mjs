// Plinko Physics 10x Studio Visuals — shared high-DPI Canvas 2D rendering primitives.
// Used by public/chat-matrix.html and public/index.html.
// Respects prefers-reduced-motion and preserves distinct per-coin neon pathways.

export function hexToRgba(hex, alpha) {
  if (!hex || typeof hex !== 'string' || hex[0] !== '#') {
    return 'rgba(53,231,242,' + alpha + ')';
  }
  const clean = hex.length === 4
    ? '#' + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3]
    : hex;
  const r = parseInt(clean.slice(1, 3), 16) || 53;
  const g = parseInt(clean.slice(3, 5), 16) || 231;
  const b = parseInt(clean.slice(5, 7), 16) || 242;
  return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
}

/**
 * Draw subtle obsidian depth vignette, diagonal frosted glass sheen, and micro-grid.
 */
export function drawGlassAtmosphere(ctx, w, h, opts = {}) {
  const accent = opts.accent || '#E6C35C';
  ctx.save();

  // Deep radial studio spotlight
  const spot = ctx.createRadialGradient(w * 0.5, h * 0.14, 12, w * 0.5, h * 0.48, Math.max(w, h) * 0.72);
  spot.addColorStop(0, 'rgba(30, 42, 68, 0.24)');
  spot.addColorStop(0.55, 'rgba(10, 12, 22, 0.10)');
  spot.addColorStop(1, 'rgba(3, 4, 8, 0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, w, h);

  // Diagonal specular glass reflection band
  const sheen = ctx.createLinearGradient(0, 0, w * 0.92, h * 0.55);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.045)');
  sheen.addColorStop(0.28, 'rgba(255, 255, 255, 0.012)');
  sheen.addColorStop(0.42, 'rgba(230, 195, 92, 0.025)');
  sheen.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
  sheen.addColorStop(1, 'rgba(53, 231, 242, 0.018)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  // Precision micro-grid dots (subtle architectural depth cue)
  const step = opts.gridStep || 36;
  ctx.fillStyle = hexToRgba(accent, 0.055);
  for (let y = step; y < h; y += step) {
    for (let x = step; x < w; x += step) {
      ctx.fillRect(x - 0.5, y - 0.5, 1, 1);
    }
  }

  ctx.restore();
}

/**
 * Draw a physically shaded, spring-reactive machined peg with lingering neon/warm halo.
 */
export function drawReactivePeg(ctx, x, y, radius, opts = {}) {
  const color = opts.color || '#35E7F2';
  const energy = Math.max(0, Math.min(1, opts.energy || 0));
  const lit = !!opts.lit;
  const isPath = !!opts.isPath;

  ctx.save();

  // Lingering impact halo
  if (energy > 0.02 || lit || isPath) {
    const glowR = radius * (2.1 + energy * 1.9);
    const halo = ctx.createRadialGradient(x, y, radius * 0.3, x, y, glowR);
    const glowColor = isPath ? '#E6C35C' : color;
    halo.addColorStop(0, hexToRgba(glowColor, 0.24 + energy * 0.42));
    halo.addColorStop(0.55, hexToRgba(glowColor, 0.08 + energy * 0.16));
    halo.addColorStop(1, hexToRgba(glowColor, 0));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, glowR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle drop shadow
  ctx.beginPath();
  ctx.arc(x + 1.2, y + 1.8, radius * 1.02, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.fill();

  // Machined metallic peg cap
  const cap = ctx.createRadialGradient(
    x - radius * 0.35, y - radius * 0.35, radius * 0.1,
    x, y, radius
  );
  if (energy > 0.12) {
    cap.addColorStop(0, '#FFFFFF');
    cap.addColorStop(0.45, color);
    cap.addColorStop(1, hexToRgba(color, 0.72));
  } else if (lit) {
    cap.addColorStop(0, '#FFF8E7');
    cap.addColorStop(0.48, color);
    cap.addColorStop(1, '#1A2030');
  } else {
    cap.addColorStop(0, '#D8DCE6');
    cap.addColorStop(0.45, hexToRgba(color, 0.62));
    cap.addColorStop(1, '#161A26');
  }
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = cap;
  ctx.fill();

  // Specular machined rim
  ctx.lineWidth = energy > 0.1 ? 1.5 : 1;
  ctx.strokeStyle = energy > 0.1 ? 'rgba(255,255,255,0.85)' : hexToRgba(color, lit ? 0.75 : 0.35);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draw a luminous tapered neon pathway ribbon with additive outer bloom and core filament.
 */
export function drawNeonRibbonTrail(ctx, points, color, opts = {}) {
  if (!points || points.length < 2) return;
  const maxWidth = opts.maxWidth || 6.2;
  const intensity = opts.intensity ?? 1;
  const reducedMotion = !!opts.reducedMotion;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Pass 1: Soft additive outer bloom (skipped if reducedMotion)
  if (!reducedMotion) {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const f = i / points.length;
      const ease = f * f;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = hexToRgba(color, (0.04 + 0.28 * ease) * intensity);
      ctx.lineWidth = maxWidth * (0.9 + 1.55 * f);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // Pass 2: Saturated neon ribbon body
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const f = i / points.length;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = hexToRgba(color, (0.1 + 0.78 * f) * intensity);
    ctx.lineWidth = Math.max(1.1, maxWidth * (0.18 + 0.78 * f));
    ctx.stroke();
  }

  // Pass 3: White-hot specular core filament near the leading head
  const coreStart = Math.max(1, Math.floor(points.length * 0.45));
  for (let i = coreStart; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const f = (i - coreStart + 1) / (points.length - coreStart + 1);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.16 + 0.58 * f) * intensity + ')';
    ctx.lineWidth = Math.max(0.8, maxWidth * 0.28 * f);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draw a physically shaded metallic/anodized coin rotating with real angle & omega.
 */
export function drawStudioCoin(ctx, x, y, radius, opts = {}) {
  const color = opts.color || '#35E7F2';
  const angle = opts.angle || 0;
  const flash = Math.max(0, Math.min(1, opts.flash || 0));
  const label = opts.label || '';
  const badge = opts.badge || null;
  const isGold = !!opts.isGold;
  const active = opts.active !== false;
  const squash = opts.squash || 1;

  ctx.save();
  ctx.translate(x, y);

  // Elevation shadow
  ctx.beginPath();
  ctx.ellipse(2.2, 3.4, radius * 1.04, radius * 0.96, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.fill();

  if (squash !== 1) {
    ctx.scale(2 - squash, squash);
  }

  // Ambient outer neon aura when active or flashing
  if (active || flash > 0.05) {
    const auraR = radius * (1.7 + flash * 0.75);
    const aura = ctx.createRadialGradient(0, 0, radius * 0.65, 0, 0, auraR);
    aura.addColorStop(0, hexToRgba(color, 0.34 + flash * 0.35));
    aura.addColorStop(1, hexToRgba(color, 0));
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Anodized / brushed metallic coin body
  const body = ctx.createRadialGradient(
    -radius * 0.32, -radius * 0.35, radius * 0.08,
    0, 0, radius
  );
  if (isGold) {
    body.addColorStop(0, '#FFF5C4');
    body.addColorStop(0.38, '#E6C35C');
    body.addColorStop(0.78, '#9A761E');
    body.addColorStop(1, '#3D2E0A');
  } else {
    body.addColorStop(0, '#2B3144');
    body.addColorStop(0.45, '#151926');
    body.addColorStop(0.84, '#0B0D14');
    body.addColorStop(1, '#05060A');
  }
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();

  // Rotating milled coin edge notches & specular rim highlight driven by real angle
  ctx.save();
  ctx.rotate(angle);
  const notchCount = 12;
  ctx.strokeStyle = isGold ? 'rgba(255, 245, 196, 0.52)' : hexToRgba(color, 0.55);
  ctx.lineWidth = 1.1;
  for (let i = 0; i < notchCount; i++) {
    const a = (i / notchCount) * Math.PI * 2;
    const r0 = radius * 0.78;
    const r1 = radius * 0.94;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.stroke();
  }

  // Specular rim arc that visibly spins with angular velocity omega
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.86, -0.65, 0.55);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();

  // Colored anodized outer bevel ring
  ctx.beginPath();
  ctx.arc(0, 0, radius - 0.8, 0, Math.PI * 2);
  ctx.strokeStyle = flash > 0.25 ? '#FFFFFF' : color;
  ctx.lineWidth = isGold ? 2.4 : 2.1;
  ctx.stroke();

  // Inner concentric machined ring
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.68, 0, Math.PI * 2);
  ctx.strokeStyle = isGold ? 'rgba(255, 245, 196, 0.45)' : hexToRgba(color, 0.36);
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // Crisp non-rotating coin label so names stay legible at high spin
  if (label) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontSize = Math.max(8, Math.round(radius * (label.length > 3 ? 0.52 : 0.64)));
    ctx.font = '700 ' + fontSize + 'px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = isGold ? '#1A1406' : '#F6F2E8';
    ctx.fillText(label, 0, badge ? -radius * 0.14 : 0.5);
    if (badge) {
      ctx.font = '700 ' + Math.max(6.5, Math.round(radius * 0.42)) + 'px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = isGold ? '#3D2E0A' : color;
      ctx.fillText(badge, 0, radius * 0.34);
    }
  }

  ctx.restore();
}

/**
 * Draw expanding dual-ring shockwaves from peg impacts.
 */
export function drawShockwaves(ctx, waves, now, reducedMotion = false) {
  if (reducedMotion || !waves || !waves.length) return;
  ctx.save();
  for (let i = waves.length - 1; i >= 0; i--) {
    const w = waves[i];
    const age = (now - w.born) / w.life;
    if (age >= 1) {
      waves.splice(i, 1);
      continue;
    }
    const ease = 1 - Math.pow(1 - age, 3);
    const r = w.r0 + (w.r1 - w.r0) * ease;
    const alpha = (1 - age) * (1 - age) * (w.alpha || 0.72);
    ctx.beginPath();
    ctx.arc(w.x, w.y, r, 0, Math.PI * 2);
    ctx.strokeStyle = hexToRgba(w.color, alpha);
    ctx.lineWidth = Math.max(0.7, 2.2 * (1 - age));
    ctx.stroke();

    if (age < 0.65) {
      ctx.beginPath();
      ctx.arc(w.x, w.y, r * 0.62, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, ' + (alpha * 0.55) + ')';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Draw velocity-stretched directional spark streaks.
 */
export function drawSparks(ctx, sparks, now, reducedMotion = false) {
  if (reducedMotion || !sparks || !sparks.length) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    const age = (now - s.born) / s.life;
    if (age >= 1) {
      sparks.splice(i, 1);
      continue;
    }
    const t = (now - s.born) / 1000;
    const px = s.x + s.vx * t;
    const py = s.y + s.vy * t + 0.5 * 360 * t * t;
    const vx = s.vx;
    const vy = s.vy + 360 * t;
    const tail = 0.022;
    const alpha = (1 - age) * 0.92;
    ctx.beginPath();
    ctx.moveTo(px - vx * tail, py - vy * tail);
    ctx.lineTo(px, py);
    ctx.strokeStyle = hexToRgba(s.color, alpha);
    ctx.lineWidth = Math.max(1, (s.size || 2) * (1 - age * 0.5));
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draw animated Galton bucket illumination bars + theoretical binomial overlay markers.
 */
export function drawGaltonTray(ctx, rect, bucketCounts, theoreticalProbs, opts = {}) {
  if (!bucketCounts || !bucketCounts.length) return;
  const { left, bottom, width, height } = rect;
  const cols = bucketCounts.length;
  const colW = width / cols;
  const total = bucketCounts.reduce((a, b) => a + b, 0);
  const maxVal = Math.max(
    0.25,
    ...(theoreticalProbs || []),
    ...(total > 0 ? bucketCounts.map((c) => c / total) : [0])
  );
  const barColor = opts.barColor || '#35E7F2';
  const theoryColor = opts.theoryColor || '#E6C35C';

  ctx.save();
  for (let i = 0; i < cols; i++) {
    const x = left + i * colW + 4;
    const w = Math.max(8, colW - 8);
    const emp = total > 0 ? bucketCounts[i] / total : 0;
    const theo = theoreticalProbs ? (theoreticalProbs[i] || 0) : 0;
    const empH = (emp / maxVal) * height;
    const theoY = bottom - (theo / maxVal) * height;

    // Empirical illuminated bar
    if (empH > 1) {
      const grad = ctx.createLinearGradient(0, bottom - empH, 0, bottom);
      grad.addColorStop(0, hexToRgba(barColor, 0.72));
      grad.addColorStop(1, hexToRgba(barColor, 0.14));
      ctx.fillStyle = grad;
      ctx.fillRect(x, bottom - empH, w, empH);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x, bottom - empH, w, 1.5);
    }

    // Theoretical binomial marker tick
    ctx.strokeStyle = hexToRgba(theoryColor, 0.85);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x + 2, theoY);
    ctx.lineTo(x + w - 2, theoY);
    ctx.stroke();
  }
  ctx.restore();
}
