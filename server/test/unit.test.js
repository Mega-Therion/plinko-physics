import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { hashPassword, verifyPassword, normalizeEmail, validatePassword } from '../auth.js';
import { verifyStripeSignature } from '../services/stripe.js';
import { planFor, publicPlans } from '../plans.js';

test('passwords hash with a per-user salt and verify correctly', async () => {
  const a = await hashPassword('correct-horse-9');
  const b = await hashPassword('correct-horse-9');
  assert.notEqual(a, b);
  assert.match(a, /^scrypt\$16384\$8\$1\$/);
  assert.equal(await verifyPassword(a, 'correct-horse-9'), true);
  assert.equal(await verifyPassword(a, 'correct-horse-8'), false);
  assert.equal(await verifyPassword('not-a-hash', 'correct-horse-9'), false);
});

test('password policy requires length and mixed characters', () => {
  assert.throws(() => validatePassword('short1'), /at least 10/);
  assert.throws(() => validatePassword('onlyletters'), /letter and one number/);
  assert.throws(() => validatePassword('1234567890'), /letter and one number/);
  assert.equal(validatePassword('goodpassword1'), 'goodpassword1');
});

test('emails normalize for unique lookup', () => {
  assert.equal(normalizeEmail('  Ada@Example.COM '), 'ada@example.com');
});

test('stripe webhook signatures are verified against the raw body', () => {
  const secret = 'whsec_test_secret';
  const body = JSON.stringify({ id: 'evt_1', type: 'customer.subscription.updated' });
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
  assert.equal(verifyStripeSignature(body, `t=${timestamp},v1=${signature}`, secret), true);
  assert.equal(verifyStripeSignature(body, `t=${timestamp},v1=${'0'.repeat(64)}`, secret), false);
  assert.equal(verifyStripeSignature(body, `t=${timestamp - 1000},v1=${signature}`, secret), false);
  assert.equal(verifyStripeSignature(body, '', secret), false);
});

test('plan catalog exposes limits for every plan', () => {
  const plans = publicPlans();
  assert.deepEqual(plans.map((plan) => plan.id), ['free', 'pro', 'team']);
  assert.equal(planFor('nope').id, 'free');
  assert.ok(planFor('team').limits.members > planFor('pro').limits.members);
});
