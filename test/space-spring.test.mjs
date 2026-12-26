import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  SPRING_DEFAULTS,
  createSpring,
  setSpringTarget,
  setSpringParams,
  resetSpring,
  stepSpring,
  springSettled,
} from '../public/space-spring.mjs';

test('spring starts at the default few-degree tilt and is settled', () => {
  const spring = createSpring();
  assert.equal(spring.value, SPRING_DEFAULTS.tilt);
  assert.equal(spring.target, 6);
  assert.equal(springSettled(spring), true);
});

test('spring moves toward a new tilt and settles', () => {
  const spring = createSpring();
  setSpringTarget(spring, 10);
  let previous = Math.abs(spring.value - 10);
  for (let i = 0; i < 240; i++) stepSpring(spring, 1 / 60);
  const now = Math.abs(spring.value - 10);
  assert.ok(now < previous);
  assert.ok(now < 0.05, 'settled near target, got ' + spring.value);
});

test('higher damping reduces overshoot versus low damping', () => {
  function peak(damping) {
    const spring = createSpring({ damping, stiffness: 180 });
    setSpringTarget(spring, 12);
    let max = spring.value;
    for (let i = 0; i < 180; i++) {
      stepSpring(spring, 1 / 60);
      if (spring.value > max) max = spring.value;
    }
    return max;
  }
  assert.ok(peak(4) > peak(28));
});

test('reset returns tilt, stiffness, and damping to defaults', () => {
  const spring = createSpring();
  setSpringTarget(spring, 12);
  setSpringParams(spring, { stiffness: 40, damping: 2 });
  stepSpring(spring, 1 / 60);
  resetSpring(spring);
  assert.equal(spring.value, 6);
  assert.equal(spring.target, 6);
  assert.equal(spring.velocity, 0);
  assert.equal(spring.stiffness, SPRING_DEFAULTS.stiffness);
  assert.equal(spring.damping, SPRING_DEFAULTS.damping);
});

test('tilt target is clamped to a few degrees', () => {
  const spring = createSpring();
  setSpringTarget(spring, 40);
  assert.equal(spring.target, SPRING_DEFAULTS.maxTilt);
  setSpringTarget(spring, -3);
  assert.equal(spring.target, SPRING_DEFAULTS.minTilt);
});

test('chat-matrix keeps panel and chat and hides secondary sections', async () => {
  const html = await readFile(new URL('../public/chat-matrix.html', import.meta.url), 'utf8');
  assert.match(html, /aria-label="Plinko board"/);
  assert.match(html, /aria-label="Board chat"/);
  assert.match(html, /space-panel-chat/);
  assert.match(html, /id="springTilt"/);
  assert.match(html, /id="springStiffness"/);
  assert.match(html, /id="springDamping"/);
  assert.match(html, /id="springReset"/);
  assert.match(html, /space-spring\.mjs/);
  assert.match(html, /id="spaceGlassTilt"/);
  assert.match(html, /var COLS = 6, ROWS = 13/);
  assert.match(html, /HEBREW_LAYERS/);
});
