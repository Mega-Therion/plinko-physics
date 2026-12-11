import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { config } from './config.js';
import { query } from './db.js';
import { errors } from './errors.js';

const scrypt = promisify(scryptCb);

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;
const SESSION_COOKIE = 'sl_sid';
export const CSRF_COOKIE = 'sl_csrf';
export const ROLES = ['owner', 'admin', 'member', 'viewer'];
const ROLE_RANK = { viewer: 1, member: 2, admin: 3, owner: 4 };

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 200;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, KEY_LENGTH, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

export async function verifyPassword(stored, password) {
  try {
    const [scheme, n, r, p, saltB64, hashB64] = String(stored).split('$');
    if (scheme !== 'scrypt') return false;
    const salt = Buffer.from(saltB64, 'base64url');
    const expected = Buffer.from(hashB64, 'base64url');
    const derived = await scrypt(password, salt, expected.length, { N: Number(n), r: Number(r), p: Number(p) });
    return derived.length === expected.length && timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function normalizeEmail(email) {
  return String(email).trim().toLowerCase();
}

export function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function newOpaqueToken(prefix = '') {
  return `${prefix}${randomBytes(32).toString('base64url')}`;
}

export function sessionTtlMs() {
  return config.SESSION_TTL_HOURS * 60 * 60 * 1000;
}

export function cookieSecure(req) {
  if (config.COOKIE_SECURE === 'always') return true;
  if (config.COOKIE_SECURE === 'never') return false;
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

export function sessionCookieOptions(req) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: cookieSecure(req),
    path: '/',
    maxAge: sessionTtlMs(),
  };
}

export function csrfCookieOptions(req) {
  return {
    httpOnly: false,
    sameSite: 'lax',
    secure: cookieSecure(req),
    path: '/',
    maxAge: sessionTtlMs(),
  };
}

export async function createSession(userId, req) {
  const token = newOpaqueToken();
  const expiresAt = new Date(Date.now() + sessionTtlMs());
  await query(
    `INSERT INTO sessions (user_id, token_hash, expires_at, ip, user_agent)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, sha256(token), expiresAt, req.ip || null, String(req.headers['user-agent'] || '').slice(0, 300)],
  );
  return { token, expiresAt };
}

export async function destroySession(token) {
  if (!token) return;
  await query('DELETE FROM sessions WHERE token_hash = $1', [sha256(token)]);
}

export async function destroyAllSessions(userId, exceptToken) {
  if (exceptToken) {
    await query('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2', [userId, sha256(exceptToken)]);
  } else {
    await query('DELETE FROM sessions WHERE user_id = $1', [userId]);
  }
}

function readCookie(req, name) {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) {
      try { return decodeURIComponent(part.slice(index + 1).trim()); } catch { return null; }
    }
  }
  return null;
}

export function readSessionToken(req) {
  return readCookie(req, SESSION_COOKIE);
}

// Attach req.user/req.session when a valid session cookie is present. Sliding
// expiry refreshes at most once per hour to keep writes bounded.
export async function attachSession(req, _res, next) {
  try {
    const token = readSessionToken(req);
    if (!token) return next();
    const { rows } = await query(
      `SELECT s.id AS session_id, s.user_id, s.expires_at,
              u.email, u.name, u.created_at
         FROM sessions s
         JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = $1 AND s.expires_at > now()`,
      [sha256(token)],
    );
    if (!rows.length) return next();
    const row = rows[0];
    req.session = { id: row.session_id, token };
    req.user = { id: row.user_id, email: row.email, name: row.name, createdAt: row.created_at };
    const refresh = new Date(Date.now() + sessionTtlMs());
    void query(
      `UPDATE sessions SET last_seen_at = now(), expires_at = $2
        WHERE id = $1 AND (last_seen_at < now() - interval '1 hour' OR expires_at < $2 - interval '23 hours')`,
      [row.session_id, refresh],
    ).catch(() => {});
    next();
  } catch (error) {
    next(error);
  }
}

export function requireAuth(req, _res, next) {
  if (!req.user) return next(errors.unauthorized());
  next();
}

export function hasRole(membership, minimum) {
  return Boolean(membership) && (ROLE_RANK[membership.role] || 0) >= (ROLE_RANK[minimum] || Infinity);
}

export function requireRole(membership, minimum) {
  if (!hasRole(membership, minimum)) {
    throw errors.forbidden(`This action requires the ${minimum} role or higher.`);
  }
}

// Resolve the caller's organization from x-org-id, ?org=, or their first
// membership, verifying that they actually belong to it.
export async function resolveMembership(req) {
  if (!req.user) throw errors.unauthorized();
  const requested = String(req.headers['x-org-id'] || req.query.org || '').trim();
  const { rows } = await query(
    `SELECT m.org_id, m.role, o.name, o.slug, o.plan, o.subscription_status, o.current_period_end,
            o.stripe_customer_id
       FROM memberships m
       JOIN orgs o ON o.id = m.org_id
      WHERE m.user_id = $1
      ORDER BY m.created_at ASC`,
    [req.user.id],
  );
  if (!rows.length) throw errors.forbidden('Your account has no organization. Contact support.');
  const membership = requested ? rows.find((row) => row.org_id === requested) : rows[0];
  if (!membership) throw errors.forbidden('You are not a member of that organization.');
  return membership;
}

export async function audit({ orgId, actorUserId, action, targetType, targetId, ip, meta }) {
  await query(
    `INSERT INTO audit_log (org_id, actor_user_id, action, target_type, target_id, ip, meta)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [orgId || null, actorUserId || null, action, targetType || null, targetId ? String(targetId) : null, ip || null, meta || {}],
  ).catch(() => {});
}

export async function recordUsage({ orgId, userId, type, workspaceId, meta }) {
  await query(
    `INSERT INTO usage_events (org_id, user_id, type, workspace_id, meta) VALUES ($1, $2, $3, $4, $5)`,
    [orgId, userId || null, type, workspaceId || null, meta || {}],
  ).catch(() => {});
}

export function validatePassword(password) {
  if (typeof password !== 'string' || password.length < PASSWORD_MIN) {
    throw errors.badRequest(`Password must be at least ${PASSWORD_MIN} characters.`);
  }
  if (password.length > PASSWORD_MAX) throw errors.badRequest(`Password must be at most ${PASSWORD_MAX} characters.`);
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    throw errors.badRequest('Password must contain at least one letter and one number.');
  }
  return password;
}
