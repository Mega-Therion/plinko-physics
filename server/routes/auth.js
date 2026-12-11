import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { query, tx } from '../db.js';
import { asyncRoute, errors, parse } from '../errors.js';
import {
  audit, createSession, destroyAllSessions, destroySession, hashPassword,
  normalizeEmail, readSessionToken, requireAuth, resolveMembership, sessionCookieOptions,
  validatePassword, verifyPassword,
} from '../auth.js';
import { loginLimiter, signupLimiter } from '../security.js';
import { planFor } from '../plans.js';
import { orgSummary } from '../services/orgs.js';

const router = Router();

const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address.').max(320);
const nameSchema = z.string().trim().min(1, 'Name is required.').max(120);

const signupSchema = z.object({
  email: emailSchema,
  name: nameSchema,
  password: z.string(),
  orgName: z.string().trim().min(1).max(120).optional(),
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(400),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1).max(400),
  newPassword: z.string(),
});

const deleteSchema = z.object({ password: z.string().min(1).max(400) });

// A precomputed hash keeps sign-in timing similar for unknown accounts.
let dummyHash;
async function getDummyHash() {
  if (!dummyHash) dummyHash = await hashPassword('dummy-password-for-timing-0000');
  return dummyHash;
}

function slugify(value) {
  const base = String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'workspace';
  return `${base}-${Math.random().toString(36).slice(2, 8)}`;
}

function setSessionCookies(req, res, token) {
  res.cookie('sl_sid', token, sessionCookieOptions(req));
}

router.post('/signup', signupLimiter, asyncRoute(async (req, res) => {
  if (!config.publicSignups) throw errors.forbidden('Public sign-ups are disabled for this deployment.');
  const body = parse(signupSchema, req.body);
  validatePassword(body.password);
  const email = normalizeEmail(body.email);
  const passwordHash = await hashPassword(body.password);

  const result = await tx(async (client) => {
    const existing = await client.query('SELECT 1 FROM users WHERE email_normalized = $1', [email]);
    if (existing.rowCount) throw errors.conflict('An account with that email already exists.');
    const user = (await client.query(
      `INSERT INTO users (email, email_normalized, name, password_hash, last_login_at)
       VALUES ($1, $2, $3, $4, now()) RETURNING id, email, name, created_at`,
      [body.email.trim(), email, body.name, passwordHash],
    )).rows[0];
    const orgName = body.orgName?.trim() || `${body.name.split(/\s+/)[0]}'s Lab`;
    const org = (await client.query(
      'INSERT INTO orgs (name, slug) VALUES ($1, $2) RETURNING id, name, slug, plan',
      [orgName, slugify(orgName)],
    )).rows[0];
    await client.query('INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, $3)', [org.id, user.id, 'owner']);
    return { user, org };
  });

  const { token } = await createSession(result.user.id, req);
  setSessionCookies(req, res, token);
  await audit({ orgId: result.org.id, actorUserId: result.user.id, action: 'account.signup', targetType: 'user', targetId: result.user.id, ip: req.ip });
  req.log.info('signup', { requestId: req.id, userId: result.user.id, orgId: result.org.id });
  res.status(201).json({
    user: { id: result.user.id, email: result.user.email, name: result.user.name },
    org: { id: result.org.id, name: result.org.name, slug: result.org.slug, plan: result.org.plan, role: 'owner' },
  });
}));

router.post('/login', loginLimiter, asyncRoute(async (req, res) => {
  const body = parse(loginSchema, req.body);
  const email = normalizeEmail(body.email);
  const { rows } = await query(
    `SELECT id, email, name, password_hash, failed_login_count, locked_until FROM users WHERE email_normalized = $1`,
    [email],
  );
  const user = rows[0];
  if (!user) {
    await verifyPassword(await getDummyHash(), body.password);
    throw errors.unauthorized('Email or password is incorrect.');
  }
  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    throw errors.tooMany('This account is temporarily locked after repeated failed sign-ins. Try again later.');
  }
  const valid = await verifyPassword(user.password_hash, body.password);
  if (!valid) {
    await query(
      `UPDATE users SET failed_login_count = failed_login_count + 1,
              locked_until = CASE WHEN failed_login_count + 1 >= 10 THEN now() + interval '15 minutes' ELSE locked_until END
        WHERE id = $1`,
      [user.id],
    );
    throw errors.unauthorized('Email or password is incorrect.');
  }
  await query('UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = now() WHERE id = $1', [user.id]);
  const { token } = await createSession(user.id, req);
  setSessionCookies(req, res, token);
  const membership = await resolveMembership({ headers: req.headers, query: req.query || {}, user: { id: user.id } });
  await audit({ orgId: membership.org_id, actorUserId: user.id, action: 'account.login', ip: req.ip });
  res.json({
    user: { id: user.id, email: user.email, name: user.name },
    org: { id: membership.org_id, name: membership.name, slug: membership.slug, plan: membership.plan, role: membership.role },
  });
}));

router.post('/logout', asyncRoute(async (req, res) => {
  await destroySession(readSessionToken(req));
  res.clearCookie('sl_sid', { path: '/' });
  res.status(204).end();
}));

router.get('/me', requireAuth, asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  const orgs = (await query(
    `SELECT o.id, o.name, o.slug, o.plan, m.role FROM memberships m JOIN orgs o ON o.id = m.org_id
      WHERE m.user_id = $1 ORDER BY m.created_at ASC`,
    [req.user.id],
  )).rows;
  res.json({
    user: req.user,
    org: await orgSummary(membership, req.user),
    orgs,
    plan: planFor(membership.plan),
  });
}));

router.post('/password', requireAuth, asyncRoute(async (req, res) => {
  const body = parse(passwordSchema, req.body);
  validatePassword(body.newPassword);
  const { rows } = await query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  if (!rows.length || !(await verifyPassword(rows[0].password_hash, body.currentPassword))) {
    throw errors.unauthorized('Current password is incorrect.');
  }
  await query('UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1', [req.user.id, await hashPassword(body.newPassword)]);
  await destroyAllSessions(req.user.id, req.session.token);
  const membership = await resolveMembership(req);
  await audit({ orgId: membership.org_id, actorUserId: req.user.id, action: 'account.password_changed', ip: req.ip });
  res.status(204).end();
}));

router.post('/sessions/revoke', requireAuth, asyncRoute(async (req, res) => {
  await destroyAllSessions(req.user.id, req.session.token);
  res.status(204).end();
}));

router.delete('/account', requireAuth, asyncRoute(async (req, res) => {
  const body = parse(deleteSchema, req.body);
  const { rows } = await query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  if (!rows.length || !(await verifyPassword(rows[0].password_hash, body.password))) {
    throw errors.unauthorized('Password is incorrect.');
  }
  // Only an owner may delete the account, and only when they are the last
  // member; otherwise the organization would be orphaned for teammates.
  const membership = await resolveMembership(req);
  if (membership.role !== 'owner') throw errors.forbidden('Only the organization owner can delete this account.');
  const { rows: members } = await query('SELECT count(*)::int AS count FROM memberships WHERE org_id = $1', [membership.org_id]);
  if (members[0].count > 1) throw errors.conflict('Remove other members before deleting the owner account.');
  await tx(async (client) => {
    // Deleting the organization cascades to workspaces, revisions, keys,
    // usage events, and the audit trail it owns.
    await client.query('DELETE FROM orgs WHERE id = $1', [membership.org_id]);
    await client.query('DELETE FROM users WHERE id = $1', [req.user.id]);
  });
  res.clearCookie('sl_sid', { path: '/' });
  res.status(204).end();
}));

export default router;
