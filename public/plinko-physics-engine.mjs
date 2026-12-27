// Plinko Physics 10x Engine — deterministic fixed-timestep 2D rigid-body simulation.
// Features:
// - Fixed-timestep sub-stepping (default 240 Hz, up to 480 Hz) with frame-dt clamp
// - Continuous Collision Detection (CCD: swept circle-circle & circle-segment)
// - Rigid-body rotational dynamics (angle, omega, I = 0.5 m r^2, Coulomb tangential friction)
// - Velocity-dependent restitution with micro-bounce settling
// - O(N) spatial-hash broadphase for coin-to-coin collisions & 100+ coin bursts
// - Spring-mounted reactive pegs with damped micro-recoil & impact energy telemetry
// - Angled bucket dividers + live empirical vs theoretical binomial (Galton) distribution

import { createXorshift32 } from './seeded-rng.mjs';

export const DEFAULT_ENGINE_CONFIG = Object.freeze({
  width: 720,
  height: 940,
  padL: 58,
  padR: 18,
  padT: 78,
  padB: 72,
  cols: 6,
  rows: 13,
  substepHz: 240,
  maxFrameDt: 0.05,
  maxSubsteps: 16,
  gravity: 980,
  airDrag: 0.08,
  angularDrag: 0.35,
  pegRadius: 9,
  coinRadius: 13.5,
  restitution: 0.58,
  coinRestitution: 0.68,
  wallRestitution: 0.48,
  restitutionThreshold: 38,
  friction: 0.32,
  coinFriction: 0.24,
  pegSpringK: 420,
  pegSpringDamping: 22,
  pegMaxRecoil: 6.5,
  settleSpeed: 16,
  settleOmega: 0.8,
  settleDuration: 0.42,
  maxSpeed: 2800,
  maxOmega: 48,
  maxTrailPoints: 48,
  seed: 386137,
});

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Exact swept circle-vs-circle Continuous Collision Detection.
 * Returns earliest time of impact t in [0, dt], or null if no impact occurs.
 */
export function sweptCircleCircle(ax, ay, avx, avy, ar, bx, by, bvx, bvy, br, dt) {
  const rx = ax - bx;
  const ry = ay - by;
  const rSum = ar + br;
  const c = rx * rx + ry * ry - rSum * rSum;
  if (c <= 0) return 0; // already overlapping

  const rvx = avx - bvx;
  const rvy = avy - bvy;
  const a = rvx * rvx + rvy * rvy;
  if (a < 1e-12) return null;

  const b = 2 * (rx * rvx + ry * rvy);
  if (b >= 0) return null; // separating

  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;

  const t = (-b - Math.sqrt(disc)) / (2 * a);
  if (t >= 0 && t <= dt) return t;
  return null;
}

/**
 * Closest point on segment AB to point P.
 */
export function closestPointOnSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-12) return { x: ax, y: ay, t: 0 };
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
  return { x: ax + abx * t, y: ay + aby * t, t };
}

/**
 * Swept circle-vs-static-segment CCD using infinite-line TOI + endpoint swept-circle checks.
 * Returns { t, nx, ny, cx, cy } or null.
 */
export function sweptCircleSegment(px, py, vx, vy, radius, x1, y1, x2, y2, dt) {
  // Check current overlap first
  const cp0 = closestPointOnSegment(px, py, x1, y1, x2, y2);
  const dx0 = px - cp0.x;
  const dy0 = py - cp0.y;
  const d0Sq = dx0 * dx0 + dy0 * dy0;
  if (d0Sq <= radius * radius) {
    const d0 = Math.sqrt(d0Sq);
    let nx;
    let ny;
    if (d0 > 1e-8) {
      nx = dx0 / d0;
      ny = dy0 / d0;
    } else {
      const sx = x2 - x1;
      const sy = y2 - y1;
      const sl = Math.hypot(sx, sy) || 1;
      nx = -sy / sl;
      ny = sx / sl;
      if (nx * vx + ny * vy > 0) {
        nx = -nx;
        ny = -ny;
      }
    }
    return { t: 0, nx, ny, cx: cp0.x, cy: cp0.y };
  }

  let bestT = Infinity;
  let best = null;

  const sx = x2 - x1;
  const sy = y2 - y1;
  const sl = Math.hypot(sx, sy);
  if (sl > 1e-8) {
    let nx = -sy / sl;
    let ny = sx / sl;
    const signedDist = (px - x1) * nx + (py - y1) * ny;
    if (signedDist < 0) {
      nx = -nx;
      ny = -ny;
    }
    const dist = Math.abs(signedDist);
    const vn = vx * nx + vy * ny;
    if (vn < -1e-8) {
      const tLine = (dist - radius) / (-vn);
      if (tLine >= 0 && tLine <= dt) {
        const hitX = px + vx * tLine - nx * radius;
        const hitY = py + vy * tLine - ny * radius;
        const proj = ((hitX - x1) * sx + (hitY - y1) * sy) / (sl * sl);
        if (proj >= 0 && proj <= 1 && tLine < bestT) {
          bestT = tLine;
          best = { t: tLine, nx, ny, cx: hitX, cy: hitY };
        }
      }
    }
  }

  // Check segment endpoints as zero-radius circles
  const t1 = sweptCircleCircle(px, py, vx, vy, radius, x1, y1, 0, 0, 0, dt);
  if (t1 !== null && t1 < bestT) {
    const hx = px + vx * t1 - x1;
    const hy = py + vy * t1 - y1;
    const hl = Math.hypot(hx, hy) || 1;
    bestT = t1;
    best = { t: t1, nx: hx / hl, ny: hy / hl, cx: x1, cy: y1 };
  }
  const t2 = sweptCircleCircle(px, py, vx, vy, radius, x2, y2, 0, 0, 0, dt);
  if (t2 !== null && t2 < bestT) {
    const hx = px + vx * t2 - x2;
    const hy = py + vy * t2 - y2;
    const hl = Math.hypot(hx, hy) || 1;
    best = { t: t2, nx: hx / hl, ny: hy / hl, cx: x2, cy: y2 };
  }

  return best;
}

/**
 * Exact theoretical binomial distribution probabilities for N buckets (k = 0..N-1).
 */
export function theoreticalBinomial(bucketCount) {
  const n = Math.max(1, Math.floor(bucketCount)) - 1;
  if (n === 0) return [1];
  const probs = new Array(n + 1);
  let coeff = 1;
  const denom = Math.pow(2, n);
  for (let k = 0; k <= n; k++) {
    if (k > 0) coeff = (coeff * (n - k + 1)) / k;
    probs[k] = coeff / denom;
  }
  return probs;
}

/**
 * O(N) Spatial-Hash Broadphase for fast coin-to-coin and coin-to-peg queries.
 */
export class SpatialHash {
  constructor(cellSize = 36) {
    this.cellSize = Math.max(8, cellSize);
    this.invCellSize = 1 / this.cellSize;
    this.buckets = new Map();
  }

  clear() {
    this.buckets.clear();
  }

  _key(cx, cy) {
    return ((cx + 32768) << 16) | ((cy + 32768) & 0xffff);
  }

  insert(item, x, y, radius) {
    const minX = Math.floor((x - radius) * this.invCellSize);
    const maxX = Math.floor((x + radius) * this.invCellSize);
    const minY = Math.floor((y - radius) * this.invCellSize);
    const maxY = Math.floor((y + radius) * this.invCellSize);
    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const key = this._key(cx, cy);
        let bucket = this.buckets.get(key);
        if (!bucket) {
          bucket = [];
          this.buckets.set(key, bucket);
        }
        bucket.push(item);
      }
    }
  }

  query(x, y, radius, out = []) {
    out.length = 0;
    const minX = Math.floor((x - radius) * this.invCellSize);
    const maxX = Math.floor((x + radius) * this.invCellSize);
    const minY = Math.floor((y - radius) * this.invCellSize);
    const maxY = Math.floor((y + radius) * this.invCellSize);
    const seen = new Set();
    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const bucket = this.buckets.get(this._key(cx, cy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          if (!seen.has(item)) {
            seen.add(item);
            out.push(item);
          }
        }
      }
    }
    return out;
  }
}

export class PlinkoPhysicsEngine {
  constructor(options = {}) {
    this.config = { ...DEFAULT_ENGINE_CONFIG, ...options };
    this.substepDt = 1 / clamp(this.config.substepHz, 60, 480);
    this.rng = createXorshift32(this.config.seed >>> 0);
    this.simTime = 0;
    this.accumulator = 0;
    this.stepCount = 0;
    this.nextCoinId = 1;

    this.pegs = [];
    this.segments = [];
    this.coins = [];
    this.recentEvents = [];

    this.bucketCount = Math.max(2, this.config.cols);
    this.bucketCounts = new Array(this.bucketCount).fill(0);
    this.theoreticalProbs = theoreticalBinomial(this.bucketCount);

    this.totalCollisions = 0;
    this.pegCollisions = 0;
    this.coinCoinCollisions = 0;
    this.wallCollisions = 0;
    this._collisionWindow = [];

    this.spatialHash = new SpatialHash(Math.max(28, this.config.coinRadius * 2.6));
    this.pegHash = new SpatialHash(Math.max(36, (this.config.coinRadius + this.config.pegRadius) * 2.4));

    this.buildBoardGeometry();
  }

  getPlayfield() {
    const c = this.config;
    const left = c.padL;
    const right = c.width - c.padR;
    const top = c.padT;
    const bottom = c.height - c.padB;
    const usableW = Math.max(120, right - left);
    const usableH = Math.max(180, bottom - top);
    const cellW = usableW / c.cols;
    const cellH = usableH / c.rows;
    return { left, right, top, bottom, usableW, usableH, cellW, cellH, floorY: bottom + 36 };
  }

  buildBoardGeometry() {
    const c = this.config;
    const pf = this.getPlayfield();
    this.pegs = [];
    this.segments = [];
    this.pegHash.clear();

    let pegIndex = 0;
    for (let row = 0; row < c.rows; row++) {
      const stagger = row % 2 === 1 ? 0.5 : 0;
      const count = row % 2 === 1 ? c.cols - 1 : c.cols;
      for (let col = 0; col < count; col++) {
        const baseX = pf.left + (col + 0.5 + stagger) * pf.cellW;
        const baseY = pf.top + (row + 0.5) * pf.cellH;
        const peg = {
          index: pegIndex++,
          col,
          row,
          baseX,
          baseY,
          dx: 0,
          dy: 0,
          dvx: 0,
          dvy: 0,
          radius: c.pegRadius,
          impactEnergy: 0,
          hitCount: 0,
          lastHitTime: -10,
          lastHitColor: '#35E7F2',
        };
        this.pegs.push(peg);
        this.pegHash.insert(peg, baseX, baseY, peg.radius + c.coinRadius + c.pegMaxRecoil);
      }
    }

    // Side walls + subtle inward funnel deflectors near outer walls
    const wallTop = pf.top - 52;
    const floorY = pf.floorY;
    this.segments.push({ x1: pf.left, y1: wallTop, x2: pf.left, y2: floorY, kind: 'wall' });
    this.segments.push({ x1: pf.right, y1: wallTop, x2: pf.right, y2: floorY, kind: 'wall' });
    this.segments.push({ x1: pf.left, y1: floorY, x2: pf.right, y2: floorY, kind: 'floor' });

    // Angled V-cap bucket dividers along bottom tray for clean slot funneling
    const dividerTopY = pf.bottom - 4;
    const capH = 12;
    const capHalfW = Math.min(6, pf.cellW * 0.08);
    for (let i = 1; i < this.bucketCount; i++) {
      const x = pf.left + i * pf.cellW;
      // Left & right angled bevels at the top of each divider
      this.segments.push({ x1: x, y1: dividerTopY - capH, x2: x - capHalfW, y2: dividerTopY, kind: 'divider' });
      this.segments.push({ x1: x, y1: dividerTopY - capH, x2: x + capHalfW, y2: dividerTopY, kind: 'divider' });
      // Vertical divider fins
      this.segments.push({ x1: x - capHalfW, y1: dividerTopY, x2: x - capHalfW, y2: floorY, kind: 'divider' });
      this.segments.push({ x1: x + capHalfW, y1: dividerTopY, x2: x + capHalfW, y2: floorY, kind: 'divider' });
    }
  }

  reset(newSeed) {
    if (typeof newSeed === 'number') {
      this.config.seed = newSeed >>> 0;
    }
    this.rng = createXorshift32(this.config.seed >>> 0);
    this.simTime = 0;
    this.accumulator = 0;
    this.stepCount = 0;
    this.coins = [];
    this.recentEvents = [];
    this.bucketCounts.fill(0);
    this.totalCollisions = 0;
    this.pegCollisions = 0;
    this.coinCoinCollisions = 0;
    this.wallCollisions = 0;
    this._collisionWindow = [];
    for (const peg of this.pegs) {
      peg.dx = 0;
      peg.dy = 0;
      peg.dvx = 0;
      peg.dvy = 0;
      peg.impactEnergy = 0;
      peg.hitCount = 0;
      peg.lastHitTime = -10;
    }
  }

  spawnCoin(spec = {}) {
    const pf = this.getPlayfield();
    const radius = spec.radius ?? this.config.coinRadius;
    const mass = spec.mass ?? 1.0;
    const inertia = 0.5 * mass * radius * radius;
    const jitter = (this.rng.next() - 0.5) * (spec.jitter ?? 14);
    const defaultX = pf.left + pf.usableW * 0.5 + jitter;
    const x = clamp(spec.x ?? defaultX, pf.left + radius + 2, pf.right - radius - 2);
    const y = spec.y ?? (pf.top - radius - 18);
    const vx = spec.vx ?? ((this.rng.next() - 0.5) * 32);
    const vy = spec.vy ?? 24;
    const omega = spec.omega ?? ((this.rng.next() - 0.5) * 2.2);

    const coin = {
      id: this.nextCoinId++,
      label: spec.label ?? String(this.nextCoinId - 1),
      badge: spec.badge ?? null,
      color: spec.color ?? '#35E7F2',
      x,
      y,
      vx,
      vy,
      radius,
      mass,
      invMass: 1 / mass,
      inertia,
      invInertia: 1 / inertia,
      angle: spec.angle ?? 0,
      omega,
      settled: false,
      settleTimer: 0,
      bucketIndex: -1,
      hitCount: 0,
      flash: 0,
      trail: [{ x, y }],
    };
    this.coins.push(coin);
    return coin;
  }

  spawnBurst(count = 24, specFactory = null) {
    const pf = this.getPlayfield();
    const spawned = [];
    const palette = ['#35E7F2', '#E6C35C', '#F064E8', '#65E6A6', '#FF7185', '#7CB8FF', '#FFA94D', '#A78BFA'];
    for (let i = 0; i < count; i++) {
      const spread = ((i % 9) - 4) * (pf.cellW * 0.14);
      const custom = typeof specFactory === 'function' ? specFactory(i) : {};
      spawned.push(this.spawnCoin({
        x: pf.left + pf.usableW * 0.5 + spread + (this.rng.next() - 0.5) * 8,
        y: pf.top - 26 - Math.floor(i / 6) * (this.config.coinRadius * 2.35),
        vx: (this.rng.next() - 0.5) * 44,
        vy: 15 + this.rng.next() * 30,
        color: custom.color ?? palette[i % palette.length],
        label: custom.label ?? String(i + 1),
        ...custom,
      }));
    }
    return spawned;
  }

  /**
   * Advance simulation by real frame delta seconds using fixed-timestep accumulator.
   * Returns newly emitted impact events for visuals.
   */
  step(frameDt) {
    const c = this.config;
    const clampedDt = clamp(Number.isFinite(frameDt) ? frameDt : 0, 0, c.maxFrameDt);
    this.accumulator += clampedDt;
    this.recentEvents.length = 0;

    let substeps = 0;
    while (this.accumulator >= this.substepDt && substeps < c.maxSubsteps) {
      this._substep(this.substepDt);
      this.accumulator -= this.substepDt;
      substeps++;
    }

    // Prune collision rate window to last 1.0s of simTime
    const cutoff = this.simTime - 1.0;
    while (this._collisionWindow.length && this._collisionWindow[0] < cutoff) {
      this._collisionWindow.shift();
    }

    return this.recentEvents;
  }

  /**
   * Execute an exact number of fixed substeps (ideal for deterministic tests).
   */
  stepSubsteps(count) {
    this.recentEvents.length = 0;
    for (let i = 0; i < count; i++) {
      this._substep(this.substepDt);
    }
    const cutoff = this.simTime - 1.0;
    while (this._collisionWindow.length && this._collisionWindow[0] < cutoff) {
      this._collisionWindow.shift();
    }
    return this.recentEvents;
  }

  _recordCollision(type, x, y, nx, ny, impulse, speed, coin, pegIndex = -1) {
    this.totalCollisions++;
    this._collisionWindow.push(this.simTime);
    if (type === 'peg') this.pegCollisions++;
    else if (type === 'coin') this.coinCoinCollisions++;
    else this.wallCollisions++;

    if (this.recentEvents.length < 180) {
      this.recentEvents.push({
        type,
        x,
        y,
        nx,
        ny,
        impulse,
        speed,
        coinId: coin.id,
        pegIndex,
        color: coin.color,
        time: this.simTime,
      });
    }
  }

  _applyImpulseStatic(coin, nx, ny, contactX, contactY, restitution, friction) {
    const rx = contactX - coin.x;
    const ry = contactY - coin.y;
    // Contact velocity v_c = v + omega x r = (vx - omega * ry, vy + omega * rx)
    const vcx = coin.vx - coin.omega * ry;
    const vcy = coin.vy + coin.omega * rx;
    const vn = vcx * nx + vcy * ny;
    if (vn >= 0) return 0;

    // Velocity-dependent restitution: suppress micro-bounce chatter near floor
    const e = Math.abs(vn) < this.config.restitutionThreshold ? 0 : restitution;
    const rCrossN = rx * ny - ry * nx;
    const invMassEff = coin.invMass + rCrossN * rCrossN * coin.invInertia;
    const jn = (-(1 + e) * vn) / invMassEff;

    coin.vx += jn * nx * coin.invMass;
    coin.vy += jn * ny * coin.invMass;
    coin.omega += rCrossN * jn * coin.invInertia;

    // Coulomb tangential friction impulse
    const tx = -ny;
    const ty = nx;
    const vcx2 = coin.vx - coin.omega * ry;
    const vcy2 = coin.vy + coin.omega * rx;
    const vt = vcx2 * tx + vcy2 * ty;
    const rCrossT = rx * ty - ry * tx;
    const invMassT = coin.invMass + rCrossT * rCrossT * coin.invInertia;
    let jt = -vt / invMassT;
    const maxJt = friction * jn;
    jt = clamp(jt, -maxJt, maxJt);

    coin.vx += jt * tx * coin.invMass;
    coin.vy += jt * ty * coin.invMass;
    coin.omega += rCrossT * jt * coin.invInertia;

    return jn;
  }

  _resolveCoinPair(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const minDist = a.radius + b.radius;
    const distSq = dx * dx + dy * dy;
    if (distSq >= minDist * minDist) return;

    const dist = Math.sqrt(distSq);
    let nx = 1;
    let ny = 0;
    if (dist > 1e-6) {
      nx = dx / dist;
      ny = dy / dist;
    }
    const overlap = minDist - dist;
    const aInvM = a.settled ? 0 : a.invMass;
    const bInvM = b.settled ? 0 : b.invMass;
    const aInvI = a.settled ? 0 : a.invInertia;
    const bInvI = b.settled ? 0 : b.invInertia;
    const invMassSum = aInvM + bInvM;
    if (invMassSum <= 0) return;

    // Positional separation
    const corr = (overlap * 0.85) / invMassSum;
    a.x -= nx * corr * aInvM;
    a.y -= ny * corr * aInvM;
    b.x += nx * corr * bInvM;
    b.y += ny * corr * bInvM;

    // Contact point
    const rax = nx * a.radius;
    const ray = ny * a.radius;
    const rbx = -nx * b.radius;
    const rby = -ny * b.radius;

    const vax = a.vx - a.omega * ray;
    const vay = a.vy + a.omega * rax;
    const vbx = b.vx - b.omega * rby;
    const vby = b.vy + b.omega * rbx;
    const rvx = vbx - vax;
    const rvy = vby - vay;
    const vn = rvx * nx + rvy * ny;
    if (vn >= 0) return;

    const e = Math.abs(vn) < this.config.restitutionThreshold ? 0 : this.config.coinRestitution;
    const raCrossN = rax * ny - ray * nx;
    const rbCrossN = rbx * ny - rby * nx;
    const denom = invMassSum + raCrossN * raCrossN * aInvI + rbCrossN * rbCrossN * bInvI;
    const jn = (-(1 + e) * vn) / denom;

    a.vx -= jn * nx * aInvM;
    a.vy -= jn * ny * aInvM;
    a.omega -= raCrossN * jn * aInvI;
    b.vx += jn * nx * bInvM;
    b.vy += jn * ny * bInvM;
    b.omega += rbCrossN * jn * bInvI;

    // Coulomb tangential friction between coins
    const tx = -ny;
    const ty = nx;
    const vt = ((b.vx - b.omega * rby) - (a.vx - a.omega * ray)) * tx +
               ((b.vy + b.omega * rbx) - (a.vy + a.omega * rax)) * ty;
    const raCrossT = rax * ty - ray * tx;
    const rbCrossT = rbx * ty - rby * tx;
    const denomT = invMassSum + raCrossT * raCrossT * aInvI + rbCrossT * rbCrossT * bInvI;
    const maxJt = this.config.coinFriction * jn;
    const jt = clamp(-vt / denomT, -maxJt, maxJt);

    a.vx -= jt * tx * aInvM;
    a.vy -= jt * ty * aInvM;
    a.omega -= raCrossT * jt * aInvI;
    b.vx += jt * tx * bInvM;
    b.vy += jt * ty * bInvM;
    b.omega += rbCrossT * jt * bInvI;

    a.hitCount++;
    b.hitCount++;
    a.flash = Math.min(1, a.flash + Math.min(0.65, Math.abs(vn) / 360));
    b.flash = Math.min(1, b.flash + Math.min(0.65, Math.abs(vn) / 360));

    this._recordCollision('coin', a.x + rax, a.y + ray, nx, ny, jn, Math.abs(vn), a);
  }

  _substep(dt) {
    const c = this.config;
    const pf = this.getPlayfield();
    this.simTime += dt;
    this.stepCount++;

    // 1. Update spring-mounted peg recoil oscillators
    const k = c.pegSpringK;
    const damp = c.pegSpringDamping;
    for (let i = 0; i < this.pegs.length; i++) {
      const peg = this.pegs[i];
      if (peg.dx !== 0 || peg.dy !== 0 || peg.dvx !== 0 || peg.dvy !== 0) {
        const ax = -k * peg.dx - damp * peg.dvx;
        const ay = -k * peg.dy - damp * peg.dvy;
        peg.dvx += ax * dt;
        peg.dvy += ay * dt;
        peg.dx += peg.dvx * dt;
        peg.dy += peg.dvy * dt;
        const disp = Math.hypot(peg.dx, peg.dy);
        if (disp > c.pegMaxRecoil) {
          const s = c.pegMaxRecoil / disp;
          peg.dx *= s;
          peg.dy *= s;
        }
        if (disp < 0.01 && Math.hypot(peg.dvx, peg.dvy) < 0.05) {
          peg.dx = 0;
          peg.dy = 0;
          peg.dvx = 0;
          peg.dvy = 0;
        }
      }
      if (peg.impactEnergy > 0) {
        peg.impactEnergy = Math.max(0, peg.impactEnergy - dt * 1.4);
      }
    }

    // 2. Integrate coins with CCD against pegs & segments
    const dragFactor = Math.max(0, 1 - c.airDrag * dt);
    const angDragFactor = Math.max(0, 1 - c.angularDrag * dt);
    const nearbyPegs = [];

    for (let i = 0; i < this.coins.length; i++) {
      const coin = this.coins[i];
      if (coin.flash > 0) coin.flash = Math.max(0, coin.flash - dt * 3.8);

      if (coin.settled) continue;

      // Apply gravity & mild viscous air drag
      coin.vy += c.gravity * dt;
      coin.vx *= dragFactor;
      coin.vy *= dragFactor;
      coin.omega *= angDragFactor;

      // Clamp speeds for unconditional numerical stability
      const sp = Math.hypot(coin.vx, coin.vy);
      if (sp > c.maxSpeed) {
        const s = c.maxSpeed / sp;
        coin.vx *= s;
        coin.vy *= s;
      }
      coin.omega = clamp(coin.omega, -c.maxOmega, c.maxOmega);

      // Swept CCD integration sub-loop (up to 3 TOI bounces within one substep)
      let remaining = dt;
      for (let iter = 0; iter < 3 && remaining > 1e-6; iter++) {
        let bestT = remaining;
        let hitKind = null;
        let hitPeg = null;
        let hitSeg = null;
        let hitSegInfo = null;

        // Query nearby pegs around swept AABB midpoint
        const midX = coin.x + coin.vx * remaining * 0.5;
        const midY = coin.y + coin.vy * remaining * 0.5;
        const sweepPad = Math.hypot(coin.vx * remaining, coin.vy * remaining) * 0.5 + coin.radius + c.pegRadius + 4;
        this.pegHash.query(midX, midY, sweepPad, nearbyPegs);

        for (let p = 0; p < nearbyPegs.length; p++) {
          const peg = nearbyPegs[p];
          const px = peg.baseX + peg.dx;
          const py = peg.baseY + peg.dy;
          const toi = sweptCircleCircle(
            coin.x, coin.y, coin.vx, coin.vy, coin.radius,
            px, py, 0, 0, peg.radius, bestT
          );
          if (toi !== null && toi < bestT) {
            bestT = toi;
            hitKind = 'peg';
            hitPeg = peg;
          }
        }

        // Check static walls, floor, and angled bucket dividers via swept circle-segment CCD
        for (let s = 0; s < this.segments.length; s++) {
          const seg = this.segments[s];
          const info = sweptCircleSegment(
            coin.x, coin.y, coin.vx, coin.vy, coin.radius,
            seg.x1, seg.y1, seg.x2, seg.y2, bestT
          );
          if (info && info.t < bestT) {
            bestT = info.t;
            hitKind = 'segment';
            hitSeg = seg;
            hitSegInfo = info;
          }
        }

        // Advance coin to earliest TOI
        coin.x += coin.vx * bestT;
        coin.y += coin.vy * bestT;
        coin.angle += coin.omega * bestT;
        remaining -= bestT;

        if (hitKind === 'peg' && hitPeg) {
          const px = hitPeg.baseX + hitPeg.dx;
          const py = hitPeg.baseY + hitPeg.dy;
          let dx = coin.x - px;
          let dy = coin.y - py;
          let dist = Math.hypot(dx, dy);
          if (dist < 1e-6) {
            // Exact dead-center hit: tiny deterministic micro-nudge so coins never stall on top of a peg
            const dir = this.rng.next() < 0.5 ? -1 : 1;
            dx = dir * 0.01;
            dy = -1;
            dist = Math.hypot(dx, dy);
          }
          const nx = dx / dist;
          const ny = dy / dist;
          const minDist = coin.radius + hitPeg.radius;
          if (dist < minDist) {
            coin.x = px + nx * (minDist + 0.05);
            coin.y = py + ny * (minDist + 0.05);
          }
          const contactX = px + nx * hitPeg.radius;
          const contactY = py + ny * hitPeg.radius;
          const impactSpeed = Math.abs(coin.vx * nx + coin.vy * ny);
          const jn = this._applyImpulseStatic(coin, nx, ny, contactX, contactY, c.restitution, c.friction);

          // Tiny symmetry break if coin hits dead top of peg with near-zero vx
          if (Math.abs(nx) < 0.015 && Math.abs(coin.vx) < 4) {
            coin.vx += (this.rng.next() < 0.5 ? -1 : 1) * 18;
          }

          // Excite peg damped spring recoil along -n
          const recoilKick = clamp(jn * 0.14, 4, 88);
          hitPeg.dvx -= nx * recoilKick;
          hitPeg.dvy -= ny * recoilKick;
          hitPeg.impactEnergy = Math.min(1, hitPeg.impactEnergy + clamp(jn / 280, 0.22, 1));
          hitPeg.hitCount++;
          hitPeg.lastHitTime = this.simTime;
          hitPeg.lastHitColor = coin.color;

          coin.hitCount++;
          coin.flash = Math.min(1, coin.flash + clamp(impactSpeed / 320, 0.25, 1));
          this._recordCollision('peg', contactX, contactY, nx, ny, jn, impactSpeed, coin, hitPeg.index);
        } else if (hitKind === 'segment' && hitSeg && hitSegInfo) {
          const { nx, ny, cx, cy } = hitSegInfo;
          // Push out of segment surface
          const cp = closestPointOnSegment(coin.x, coin.y, hitSeg.x1, hitSeg.y1, hitSeg.x2, hitSeg.y2);
          const pdx = coin.x - cp.x;
          const pdy = coin.y - cp.y;
          const pdist = Math.hypot(pdx, pdy);
          if (pdist < coin.radius) {
            coin.x = cp.x + nx * (coin.radius + 0.05);
            coin.y = cp.y + ny * (coin.radius + 0.05);
          }
          const rest = hitSeg.kind === 'floor' ? c.wallRestitution * 0.65 : c.wallRestitution;
          const fric = hitSeg.kind === 'floor' ? c.friction * 1.45 : c.friction;
          const impactSpeed = Math.abs(coin.vx * nx + coin.vy * ny);
          const jn = this._applyImpulseStatic(coin, nx, ny, cx, cy, rest, fric);
          if (jn > 2) {
            coin.flash = Math.min(1, coin.flash + clamp(impactSpeed / 420, 0.15, 0.7));
            this._recordCollision(hitSeg.kind === 'floor' ? 'bucket' : 'wall', cx, cy, nx, ny, jn, impactSpeed, coin);
          }
        } else {
          break;
        }
      }

      // Hard safety clamp inside outer walls/floor
      if (coin.x < pf.left + coin.radius) {
        coin.x = pf.left + coin.radius;
        if (coin.vx < 0) coin.vx = -coin.vx * c.wallRestitution;
      } else if (coin.x > pf.right - coin.radius) {
        coin.x = pf.right - coin.radius;
        if (coin.vx > 0) coin.vx = -coin.vx * c.wallRestitution;
      }
      if (coin.y > pf.floorY - coin.radius) {
        coin.y = pf.floorY - coin.radius;
        if (coin.vy > 0) coin.vy = Math.abs(coin.vy) < c.restitutionThreshold ? 0 : -coin.vy * c.wallRestitution * 0.6;
      }

      // Record trail sample every ~6px
      const lastPt = coin.trail[coin.trail.length - 1];
      if (!lastPt || Math.hypot(coin.x - lastPt.x, coin.y - lastPt.y) >= 6.5) {
        coin.trail.push({ x: coin.x, y: coin.y });
        if (coin.trail.length > c.maxTrailPoints) coin.trail.shift();
      }
    }

    // 3. O(N) Spatial-Hash Coin-to-Coin Collisions
    this.spatialHash.clear();
    for (let i = 0; i < this.coins.length; i++) {
      const coin = this.coins[i];
      this.spatialHash.insert(coin, coin.x, coin.y, coin.radius);
    }
    const candidates = [];
    for (let i = 0; i < this.coins.length; i++) {
      const a = this.coins[i];
      this.spatialHash.query(a.x, a.y, a.radius * 2.1, candidates);
      for (let j = 0; j < candidates.length; j++) {
        const b = candidates[j];
        if (b.id <= a.id) continue;
        if (a.settled && b.settled) continue;
        this._resolveCoinPair(a, b);
      }
    }

    // 4. Bucket settling detection
    for (let i = 0; i < this.coins.length; i++) {
      const coin = this.coins[i];
      if (coin.settled) continue;
      const inTray = coin.y >= pf.bottom - coin.radius * 4.5;
      const speed = Math.hypot(coin.vx, coin.vy);
      if (inTray && speed <= c.settleSpeed && Math.abs(coin.omega) <= c.settleOmega) {
        coin.settleTimer += dt;
        if (coin.settleTimer >= c.settleDuration) {
          coin.settled = true;
          coin.vx = 0;
          coin.vy = 0;
          coin.omega = 0;
          const bIdx = clamp(Math.floor((coin.x - pf.left) / pf.cellW), 0, this.bucketCount - 1);
          coin.bucketIndex = bIdx;
          this.bucketCounts[bIdx]++;
        }
      } else {
        coin.settleTimer = 0;
      }
    }
  }

  getTelemetry() {
    let activeCoins = 0;
    let settledCoins = 0;
    let kineticEnergy = 0;
    let rotationalEnergy = 0;
    let spinSum = 0;
    let maxSpeed = 0;
    let hasInvalid = false;

    for (let i = 0; i < this.coins.length; i++) {
      const coin = this.coins[i];
      if (!Number.isFinite(coin.x) || !Number.isFinite(coin.y) ||
          !Number.isFinite(coin.vx) || !Number.isFinite(coin.vy) ||
          !Number.isFinite(coin.angle) || !Number.isFinite(coin.omega)) {
        hasInvalid = true;
      }
      if (coin.settled) settledCoins++;
      else activeCoins++;

      const vSq = coin.vx * coin.vx + coin.vy * coin.vy;
      const sp = Math.sqrt(vSq);
      if (sp > maxSpeed) maxSpeed = sp;
      kineticEnergy += 0.5 * coin.mass * vSq;
      rotationalEnergy += 0.5 * coin.inertia * coin.omega * coin.omega;
      spinSum += Math.abs(coin.omega);
    }

    const totalSettled = this.bucketCounts.reduce((a, b) => a + b, 0);
    const empiricalProbs = this.bucketCounts.map((count) => (totalSettled > 0 ? count / totalSettled : 0));

    return {
      simTime: this.simTime,
      stepCount: this.stepCount,
      substepHz: Math.round(1 / this.substepDt),
      activeCoins,
      settledCoins,
      totalCoins: this.coins.length,
      collisionsPerSec: this._collisionWindow.length,
      totalCollisions: this.totalCollisions,
      pegCollisions: this.pegCollisions,
      coinCoinCollisions: this.coinCoinCollisions,
      wallCollisions: this.wallCollisions,
      kineticEnergy,
      rotationalEnergy,
      meanSpinRadPerSec: this.coins.length > 0 ? spinSum / this.coins.length : 0,
      maxSpeed,
      bucketCounts: this.bucketCounts.slice(),
      empiricalProbs,
      theoreticalProbs: this.theoreticalProbs.slice(),
      hasInvalid,
    };
  }
}
