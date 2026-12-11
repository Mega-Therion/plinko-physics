import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { query } from '../db.js';
import { asyncRoute, errors, parse } from '../errors.js';
import { audit, requireAuth, requireRole, resolveMembership } from '../auth.js';
import { PLANS, planFor, publicPlans } from '../plans.js';
import { planForPrice, priceForPlan, stripeRequest, verifyStripeSignature } from '../services/stripe.js';
import { orgSummary } from '../services/orgs.js';

const router = Router();

router.get('/plans', asyncRoute(async (req, res) => {
  const membership = req.user ? await resolveMembership(req).catch(() => null) : null;
  res.json({
    plans: publicPlans(),
    billingEnabled: config.stripe.enabled,
    currentPlan: membership?.plan || null,
  });
}));

router.post('/checkout', requireAuth, asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  requireRole(membership, 'admin');
  const body = parse(z.object({ plan: z.enum(['pro', 'team']) }), req.body);
  if (!config.stripe.enabled) {
    throw Object.assign(errors.unavailable('Billing is not configured on this deployment yet.'), { code: 'billing_not_configured' });
  }
  const price = priceForPlan(body.plan);
  if (!price) throw errors.unavailable('That plan has no price configured.');

  let customerId = membership.stripe_customer_id;
  if (!customerId) {
    const customer = await stripeRequest('customers', {
      email: req.user.email,
      name: membership.name,
      metadata: { orgId: membership.org_id },
    });
    customerId = customer.id;
    await query('UPDATE orgs SET stripe_customer_id = $2 WHERE id = $1', [membership.org_id, customerId]);
  }

  const session = await stripeRequest('checkout/sessions', {
    mode: 'subscription',
    customer: customerId,
    line_items: [{ price, quantity: 1 }],
    client_reference_id: membership.org_id,
    metadata: { orgId: membership.org_id, plan: body.plan },
    subscription_data: { metadata: { orgId: membership.org_id, plan: body.plan } },
    allow_promotion_codes: 'true',
    success_url: `${config.appUrl}/billing?checkout=success`,
    cancel_url: `${config.appUrl}/billing?checkout=cancelled`,
  });
  await audit({ orgId: membership.org_id, actorUserId: req.user.id, action: 'billing.checkout_started', ip: req.ip, meta: { plan: body.plan } });
  res.json({ url: session.url });
}));

router.post('/portal', requireAuth, asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  requireRole(membership, 'admin');
  if (!config.stripe.enabled) {
    throw Object.assign(errors.unavailable('Billing is not configured on this deployment yet.'), { code: 'billing_not_configured' });
  }
  if (!membership.stripe_customer_id) throw errors.badRequest('This organization has no billing account yet. Choose a plan first.');
  const session = await stripeRequest('billing_portal/sessions', {
    customer: membership.stripe_customer_id,
    return_url: `${config.appUrl}/billing`,
  });
  res.json({ url: session.url });
}));

// Stripe webhooks are mounted with a raw body parser in app.js.
export async function stripeWebhook(req, res) {
  const signature = req.headers['stripe-signature'];
  const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
  if (!config.stripe.webhookSecret || !verifyStripeSignature(raw, signature, config.stripe.webhookSecret)) {
    res.status(400).json({ error: { code: 'invalid_signature', message: 'Webhook signature verification failed.' } });
    return;
  }
  let event;
  try { event = JSON.parse(raw); } catch { res.status(400).json({ error: { code: 'bad_payload', message: 'Invalid JSON.' } }); return; }

  const inserted = await query('INSERT INTO billing_events (id, type) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING', [event.id, event.type]);
  if (!inserted.rowCount) { res.json({ received: true, duplicate: true }); return; }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        const orgId = session.client_reference_id || session.metadata?.orgId;
        if (orgId) {
          await query(
            `UPDATE orgs SET stripe_customer_id = COALESCE(stripe_customer_id, $2),
                    stripe_subscription_id = COALESCE($3, stripe_subscription_id), updated_at = now()
              WHERE id = $1`,
            [orgId, session.customer || null, session.subscription || null],
          );
        }
        break;
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const subscription = event.data.object;
        const priceId = subscription.items?.data?.[0]?.price?.id;
        const plan = event.type === 'customer.subscription.deleted' ? 'free' : (planForPrice(priceId) || subscription.metadata?.plan || 'free');
        const status = event.type === 'customer.subscription.deleted' ? 'canceled' : subscription.status;
        const periodEnd = subscription.current_period_end ? new Date(subscription.current_period_end * 1000) : null;
        const orgId = subscription.metadata?.orgId;
        if (orgId) {
          await query(
            `UPDATE orgs SET plan = $2, subscription_status = $3, stripe_subscription_id = $4,
                    current_period_end = $5, updated_at = now() WHERE id = $1`,
            [orgId, plan, status, subscription.id, periodEnd],
          );
        } else if (subscription.customer) {
          await query(
            `UPDATE orgs SET plan = $2, subscription_status = $3, stripe_subscription_id = $4,
                    current_period_end = $5, updated_at = now() WHERE stripe_customer_id = $1`,
            [subscription.customer, plan, status, subscription.id, periodEnd],
          );
        }
        break;
      }
      default:
        break;
    }
  } catch (error) {
    // Remove the idempotency marker so Stripe can retry the event.
    await query('DELETE FROM billing_events WHERE id = $1', [event.id]).catch(() => {});
    res.status(500).json({ error: { code: 'webhook_failed', message: 'Webhook processing failed.' } });
    return;
  }
  res.json({ received: true });
}

export function planCatalog() {
  return PLANS;
}

export default router;
