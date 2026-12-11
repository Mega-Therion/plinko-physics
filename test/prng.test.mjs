import test from 'node:test';
import assert from 'node:assert/strict';
import { createXorshift32 } from '../public/seeded-rng.mjs';

test('same seed produces the same repeatable setup sequence', () => {
  const a = createXorshift32(20261211);
  const b = createXorshift32(20261211);
  const sequenceA = Array.from({ length: 12 }, () => a.next());
  const sequenceB = Array.from({ length: 12 }, () => b.next());
  assert.deepEqual(sequenceA, sequenceB);
  assert.equal(a.draws, 12);
  assert.equal(b.draws, 12);
  assert.equal(sequenceA.every(value => value >= 0 && value < 1), true);
});

test('different seeds produce different initial setup sequences', () => {
  const a = createXorshift32(1);
  const b = createXorshift32(2);
  assert.notDeepEqual(Array.from({ length: 5 }, () => a.next()), Array.from({ length: 5 }, () => b.next()));
});

test('zero is a valid seed with a nonzero generator state', () => {
  const generator = createXorshift32(0);
  assert.equal(generator.next() >= 0 && generator.next() < 1, true);
  assert.notEqual(generator.state, 0);
});

test('out-of-range and non-integer seeds are rejected', () => {
  assert.throws(() => createXorshift32(-1), RangeError);
  assert.throws(() => createXorshift32(4294967296), RangeError);
  assert.throws(() => createXorshift32(1.5), RangeError);
});
