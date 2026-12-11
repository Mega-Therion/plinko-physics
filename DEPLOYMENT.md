# Deployment

Spectral Lab ships as one Node process that serves the marketing site, the
authenticated app shell, the physics lab, and the JSON API. PostgreSQL is the
only stateful dependency.

## Requirements

- Node.js 20+ (tested on 22)
- PostgreSQL 14+ (tested on 16)
- HTTPS in front of the app (any reverse proxy or platform router)

## Environment variables

| Variable | Required | Default | Notes |
|---|---|---|---|
| `DATABASE_URL` | yes | local dev DSN | Postgres connection string. Use `?sslmode=require` for managed databases. |
| `SESSION_SECRET` | yes in production | random per boot in dev | 32+ characters. Rotating it does not invalidate sessions (session tokens are random and hashed in the database), but set it from your secret manager. |
| `PORT` | no | `8080` | The app listens on `0.0.0.0`. |
| `HOST` | no | `0.0.0.0` | |
| `NODE_ENV` | no | `development` | `production` enables HSTS, secure cookies, and hides internal error details. |
| `APP_URL` | recommended | `http://localhost:$PORT` | Public origin used for Stripe redirect URLs. |
| `TRUST_PROXY` | no | `1` | Number of trusted proxy hops. Set `0` when the app is directly exposed. |
| `COOKIE_SECURE` | no | `auto` | `auto` follows the request protocol; force with `always` behind TLS-terminating proxies. |
| `SESSION_TTL_HOURS` | no | `720` | Sliding session lifetime. |
| `DB_POOL_MAX` | no | `10` | Keep below the database connection limit. |
| `PUBLIC_SIGNUPS` | no | `true` | Set `false` to run invite-only. |
| `LOG_LEVEL` | no | `info` | `debug`, `info`, `warn`, `error`. Logs are JSON lines. |
| `STRIPE_SECRET_KEY` | for billing | — | Secret key from the Stripe dashboard. |
| `STRIPE_WEBHOOK_SECRET` | for billing | — | Signing secret of the webhook endpoint. |
| `STRIPE_PRICE_PRO` / `STRIPE_PRICE_TEAM` | for billing | — | Recurring price ids for the Pro and Team plans. |

Billing is optional: without the four Stripe variables the app boots, the free
plan works, and checkout returns `billing_not_configured`.

## First deploy

```bash
npm ci
npm run migrate      # idempotent, takes an advisory lock
npm start
```

Migrations also run automatically at boot, so a fresh instance can start
against an empty database.

Health checks for the platform:

- `GET /healthz` — liveness, no dependencies
- `GET /readyz` — readiness, pings Postgres
- `GET /metrics` — Prometheus text format

Point the platform health check at `/readyz`.

## Stripe

1. Create two recurring prices (monthly) and set `STRIPE_PRICE_PRO` and
   `STRIPE_PRICE_TEAM`.
2. Add a webhook endpoint at `https://<your-domain>/api/webhooks/stripe` and
   subscribe it to:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
3. Copy the endpoint signing secret into `STRIPE_WEBHOOK_SECRET`.

Webhook deliveries are idempotent (event ids are stored) and signature-checked
with a five-minute tolerance. The customer portal is opened from the Billing
page for owners and admins.

## Operational notes

- **Sessions** are opaque random tokens; only their SHA-256 hash is stored.
  Expired sessions are pruned hourly.
- **Authorization** is per organization on every query; a workspace id from
  another tenant returns 404.
- **Audit log** records sign-in, workspace, member, key, and billing events.
- **Rate limits** are in-process. With more than one instance, move the
  limiters to a shared store (for example Redis) or enforce them at the edge.
- **Backups** are the database provider's responsibility. `workspaces.data` is
  JSONB capped at 256 KB per save.
- **Email** is not wired: members are added by email only when they already
  have an account. Add a transactional email provider before opening
  self-service invitations.

## Sandbox preview

When `BASE44_PREVIEW_MODE=1`, the Content-Security-Policy allows the preview
proxy host in `frame-ancestors` so the app can be embedded. With the flag
unset the app sends `frame-ancestors 'none'`. Nothing else changes.
