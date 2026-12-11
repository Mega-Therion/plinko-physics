import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';
import { errors } from '../errors.js';

const API_BASE = 'https://api.stripe.com/v1';

function encode(params, prefix = '', out = new URLSearchParams()) {
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    const name = prefix ? `${prefix}[${key}]` : key;
    if (typeof value === 'object' && !Array.isArray(value)) encode(value, name, out);
    else if (Array.isArray(value)) value.forEach((item, index) => encode({ [index]: item }, name, out));
    else out.append(name, String(value));
  }
  return out;
}

export async function stripeRequest(path, params = {}, method = 'POST') {
  if (!config.stripe.secretKey) throw errors.unavailable('Billing is not configured for this deployment.');
  const response = await fetch(`${API_BASE}/${path}`, {
    method,
    headers: {
      authorization: `Bearer ${config.stripe.secretKey}`,
      'content-type': 'application/x-www-form-urlencoded',
      'stripe-version': '2024-06-20',
    },
    body: method === 'GET' ? undefined : encode(params).toString(),
    signal: AbortSignal.timeout(10_000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw errors.badRequest(payload?.error?.message || 'Stripe rejected the request.');
  }
  return payload;
}

export function planForPrice(priceId) {
  if (priceId && priceId === config.stripe.prices.pro) return 'pro';
  if (priceId && priceId === config.stripe.prices.team) return 'team';
  return null;
}

export function priceForPlan(plan) {
  return config.stripe.prices[plan] || null;
}

// Stripe sends `stripe-signature: t=<unix>,v1=<hex>`; the signed payload is
// `<t>.<raw body>` HMAC-SHA256 with the endpoint secret.
export function verifyStripeSignature(rawBody, signatureHeader, secret, toleranceSeconds = 300) {
  if (!signatureHeader || !secret) return false;
  const parts = Object.fromEntries(
    String(signatureHeader).split(',').map((part) => {
      const index = part.indexOf('=');
      return [part.slice(0, index).trim(), part.slice(index + 1).trim()];
    }),
  );
  const timestamp = Number(parts.t);
  if (!Number.isFinite(timestamp)) return false;
  if (Math.abs(Date.now() / 1000 - timestamp) > toleranceSeconds) return false;
  const expected = createHmac('sha256', secret).update(`${parts.t}.${rawBody}`).digest();
  const candidates = String(signatureHeader)
    .split(',')
    .filter((part) => part.trim().startsWith('v1='))
    .map((part) => Buffer.from(part.trim().slice(3), 'hex'));
  return candidates.some((candidate) => candidate.length === expected.length && timingSafeEqual(candidate, expected));
}
