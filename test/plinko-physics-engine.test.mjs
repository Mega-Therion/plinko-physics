import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PlinkoPhysicsEngine,
  SpatialHash,
  sweptCircleCircle,
  sweptCircleSegment,
  theoreticalBinomial,
} from '../public/plinko-physics-engine.mjs';

test('CCD sweptCircleCircle detects exact time of impact for high-velocity coin approaching peg', () => {
  // Coin at (0, 0) moving down at vy=2400 px/s toward peg at (0, 40), radii 13.5 + 9 = 22.5
  // Distance to contact = 40 - 22.5 = 17.5; TOI = 17.5 / 2400 = 0.00729166...
  const toi = sweptCircleCircle(0, 0, 0, 2400, 13.5, 0, 40, 0, 0, 9, 1 / 60);
  assert.ok(toi !== null, 'expected TOI hit');
  assert.ok(Math.abs(toi - 17.5 / 2400) < 1e-6, `unexpected TOI ${toi}`);

  // Moving away should return null
  const miss = sweptCircleCircle(0, 0, 0, -2400, 13.5, 0, 40, 0, 0, 9, 1 / 60);
  assert.equal(miss, null);
});

test('CCD anti-tunneling: extreme drop velocity never tunnels through peg or floor', () => {
  const engine = new PlinkoPhysicsEngine({ seed: 42, substepHz: 240 });
  const peg = engine.pegs[0];
  // Aim directly at peg[0] from above at vy = 2500 px/s (over 10 px per 240Hz substep)
  const coin = engine.spawnCoin({
    x: peg.baseX + 2.5,
    y: peg.baseY - 40,
    vx: 0,
    vy: 2500,
    omega: 0,
  });

  engine.stepSubsteps(60);
  assert.ok(peg.hitCount >= 1, 'high-speed coin must collide with target peg without tunneling');
  assert.ok(engine.pegCollisions >= 1, 'peg collision counter must increment');

  // Continue dropping to floor: must never tunnel past floorY
  const pf = engine.getPlayfield();
  engine.stepSubsteps(600);
  assert.ok(coin.y <= pf.floorY - coin.radius + 1, `coin tunneled past floor: y=${coin.y} > ${pf.floorY}`);
  assert.ok(coin.x >= pf.left + coin.radius - 1 && coin.x <= pf.right - coin.radius + 1, 'coin stayed inside walls');
});

test('seeded determinism: identical seeds produce identical trajectories, spin, and bucket counts', () => {
  const run = () => {
    const eng = new PlinkoPhysicsEngine({ seed: 386137, substepHz: 240 });
    eng.spawnBurst(18);
    eng.stepSubsteps(900);
    return {
      coins: eng.coins.map((c) => ({
        x: c.x, y: c.y, vx: c.vx, vy: c.vy, angle: c.angle, omega: c.omega, bucket: c.bucketIndex,
      })),
      tel: eng.getTelemetry(),
    };
  };

  const a = run();
  const b = run();
  assert.deepEqual(a.coins, b.coins, 'coin states must be bit-for-bit identical for same seed');
  assert.deepEqual(a.tel.bucketCounts, b.tel.bucketCounts);
  assert.equal(a.tel.totalCollisions, b.tel.totalCollisions);
  assert.equal(a.tel.hasInvalid, false);
});

test('rotational dynamics & Coulomb tangential friction impart real spin and rotational energy', () => {
  const engine = new PlinkoPhysicsEngine({ seed: 7, substepHz: 240, friction: 0.4 });
  const peg = engine.pegs[2];
  // Drop slightly to the right shoulder of the peg with zero initial spin
  const coin = engine.spawnCoin({
    x: peg.baseX + 8,
    y: peg.baseY - 38,
    vx: 0,
    vy: 320,
    omega: 0,
    angle: 0,
  });

  engine.stepSubsteps(80);
  assert.ok(peg.hitCount >= 1, 'coin must strike peg');
  assert.ok(Math.abs(coin.omega) > 0.5, `expected tangential friction spin, got omega=${coin.omega}`);
  assert.ok(Math.abs(coin.angle) > 0.05, `expected angle integration, got angle=${coin.angle}`);
  const tel = engine.getTelemetry();
  assert.ok(tel.rotationalEnergy > 0, 'rotational energy must be strictly positive');
});

test('spring-mounted peg recoil displaces on impact and returns toward rest', () => {
  const engine = new PlinkoPhysicsEngine({ seed: 11, substepHz: 240 });
  const peg = engine.pegs[1];
  engine.spawnCoin({ x: peg.baseX + 3, y: peg.baseY - 32, vx: 0, vy: 480 });

  let maxDisp = 0;
  for (let i = 0; i < 60; i++) {
    engine.stepSubsteps(1);
    const d = Math.hypot(peg.dx, peg.dy);
    if (d > maxDisp) maxDisp = d;
  }
  assert.ok(maxDisp > 0.15, `expected visible peg spring recoil, got maxDisp=${maxDisp}`);
  assert.ok(peg.impactEnergy > 0, 'peg impact energy must be recorded');

  // After 2 seconds without further hits, peg returns close to rest
  engine.stepSubsteps(480);
  const finalDisp = Math.hypot(peg.dx, peg.dy);
  assert.ok(finalDisp < maxDisp * 0.25, `peg should damp back toward rest: final=${finalDisp}, max=${maxDisp}`);
});

test('O(N) SpatialHash and 120-coin burst produce coin-coin collisions with zero NaN/Inf', () => {
  const hash = new SpatialHash(32);
  const a = { id: 1 };
  const b = { id: 2 };
  hash.insert(a, 100, 100, 12);
  hash.insert(b, 114, 105, 12);
  const hits = hash.query(100, 100, 24);
  assert.equal(hits.length, 2);

  const engine = new PlinkoPhysicsEngine({ seed: 999, substepHz: 240 });
  engine.spawnBurst(120);
  assert.equal(engine.coins.length, 120);

  engine.stepSubsteps(480); // 2.0s of dense 120-coin physics
  const tel = engine.getTelemetry();
  assert.equal(tel.hasInvalid, false, 'zero NaN/Inf across 120 coins');
  assert.ok(tel.coinCoinCollisions > 20, `expected many coin-coin collisions, got ${tel.coinCoinCollisions}`);
  assert.ok(tel.pegCollisions > 50, `expected many peg collisions, got ${tel.pegCollisions}`);
  assert.ok(tel.maxSpeed <= engine.config.maxSpeed + 1, 'speeds remain strictly bounded');
});

test('sweptCircleSegment prevents angled divider tunneling and Galton bucket distribution is sane', () => {
  const hit = sweptCircleSegment(10, 0, 0, 1500, 10, 0, 30, 20, 30, 1 / 60);
  assert.ok(hit !== null, 'circle must hit horizontal segment');
  assert.ok(hit.ny < -0.9, 'normal must point upward');

  const probs = theoreticalBinomial(6);
  assert.equal(probs.length, 6);
  const sum = probs.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9, 'binomial probabilities sum to 1');
  assert.ok(probs[2] > probs[0] && probs[3] > probs[5], 'binomial peaks in center buckets');

  // Drop 60 coins in small batches so they settle cleanly into buckets
  const engine = new PlinkoPhysicsEngine({ seed: 2026, substepHz: 240 });
  for (let wave = 0; wave < 6; wave++) {
    engine.spawnBurst(10);
    engine.stepSubsteps(720); // 3s per wave
  }
  engine.stepSubsteps(720);
  const tel = engine.getTelemetry();
  assert.equal(tel.hasInvalid, false);
  const settledTotal = tel.bucketCounts.reduce((a, b) => a + b, 0);
  assert.ok(settledTotal >= 45, `expected most coins settled in buckets, got ${settledTotal}/60`);
  // Center buckets (1..4) should capture the majority of landings
  const centerShare = (tel.bucketCounts[1] + tel.bucketCounts[2] + tel.bucketCounts[3] + tel.bucketCounts[4]) / settledTotal;
  assert.ok(centerShare > 0.55, `expected Galton central tendency > 0.55, got ${centerShare.toFixed(2)}`);
});

test('zero external CDN font links and Plinko10x wiring present in chat-matrix.html and index.html', async () => {
  const { readFile } = await import('node:fs/promises');
  const [cmHtml, idxHtml] = await Promise.all([
    readFile(new URL('../public/chat-matrix.html', import.meta.url), 'utf8'),
    readFile(new URL('../public/index.html', import.meta.url), 'utf8'),
  ]);
  assert.equal(cmHtml.includes('fonts.googleapis.com'), false, 'chat-matrix.html has zero external font CDN calls');
  assert.equal(idxHtml.includes('fonts.googleapis.com'), false, 'index.html has zero external font CDN calls');
  assert.match(cmHtml, /plinko-physics-engine\.mjs/);
  assert.match(cmHtml, /plinko-visuals\.mjs/);
  assert.match(cmHtml, /burst24Btn/);
  assert.match(idxHtml, /plinko-visuals\.mjs/);
});
