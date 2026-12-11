import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { asyncRoute, errors, parse } from '../errors.js';
import { audit, requireAuth, requireRole, resolveMembership } from '../auth.js';
import { enforceLimit, orgSummary } from '../services/orgs.js';

const router = Router();
router.use(requireAuth);

router.get('/', asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  res.json({ org: await orgSummary(membership, req.user) });
}));

router.patch('/', asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  requireRole(membership, 'admin');
  const body = parse(z.object({ name: z.string().trim().min(1).max(120) }), req.body);
  await query('UPDATE orgs SET name = $2, updated_at = now() WHERE id = $1', [membership.org_id, body.name]);
  await audit({ orgId: membership.org_id, actorUserId: req.user.id, action: 'org.renamed', ip: req.ip, meta: { name: body.name } });
  const updated = await resolveMembership(req);
  res.json({ org: await orgSummary(updated, req.user) });
}));

router.get('/members', asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  const { rows } = await query(
    `SELECT u.id, u.email, u.name, m.role, m.created_at AS joined_at
       FROM memberships m JOIN users u ON u.id = m.user_id
      WHERE m.org_id = $1 ORDER BY m.created_at ASC`,
    [membership.org_id],
  );
  res.json({ members: rows });
}));

router.post('/members', asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  requireRole(membership, 'admin');
  const body = parse(z.object({
    email: z.string().trim().toLowerCase().email().max(320),
    role: z.enum(['admin', 'member', 'viewer']).default('member'),
  }), req.body);
  const { rows: users } = await query('SELECT id, email, name FROM users WHERE email_normalized = $1', [body.email]);
  if (!users.length) throw errors.notFound('No account exists with that email. Ask them to sign up first.');
  const user = users[0];
  const { rows: existing } = await query('SELECT 1 FROM memberships WHERE org_id = $1 AND user_id = $2', [membership.org_id, user.id]);
  if (existing.length) throw errors.conflict('That person is already a member.');
  const { rows: counts } = await query('SELECT count(*)::int AS count FROM memberships WHERE org_id = $1', [membership.org_id]);
  await enforceLimit(membership, 'members', counts[0].count);
  await query('INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, $3)', [membership.org_id, user.id, body.role]);
  await audit({ orgId: membership.org_id, actorUserId: req.user.id, action: 'member.added', targetType: 'user', targetId: user.id, ip: req.ip, meta: { role: body.role } });
  res.status(201).json({ member: { id: user.id, email: user.email, name: user.name, role: body.role } });
}));

router.patch('/members/:userId', asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  requireRole(membership, 'admin');
  const body = parse(z.object({ role: z.enum(['owner', 'admin', 'member', 'viewer']) }), req.body);
  if (req.params.userId === req.user.id && body.role !== 'owner') {
    throw errors.badRequest('You cannot demote yourself. Ask another owner to change your role.');
  }
  const { rows } = await query(
    'UPDATE memberships SET role = $3 WHERE org_id = $1 AND user_id = $2 RETURNING user_id, role',
    [membership.org_id, req.params.userId, body.role],
  );
  if (!rows.length) throw errors.notFound('Member not found.');
  await audit({ orgId: membership.org_id, actorUserId: req.user.id, action: 'member.role_changed', targetType: 'user', targetId: req.params.userId, ip: req.ip, meta: { role: body.role } });
  res.json({ member: rows[0] });
}));

router.delete('/members/:userId', asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  requireRole(membership, 'admin');
  if (req.params.userId === req.user.id) throw errors.badRequest('You cannot remove yourself.');
  const { rows: target } = await query('SELECT role FROM memberships WHERE org_id = $1 AND user_id = $2', [membership.org_id, req.params.userId]);
  if (!target.length) throw errors.notFound('Member not found.');
  if (target[0].role === 'owner') throw errors.forbidden('The organization owner cannot be removed.');
  await query('DELETE FROM memberships WHERE org_id = $1 AND user_id = $2', [membership.org_id, req.params.userId]);
  await audit({ orgId: membership.org_id, actorUserId: req.user.id, action: 'member.removed', targetType: 'user', targetId: req.params.userId, ip: req.ip });
  res.status(204).end();
}));

router.get('/audit', asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  const { limit } = parse(z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) }), req.query);
  const { rows } = await query(
    `SELECT a.id, a.action, a.target_type, a.target_id, a.meta, a.created_at, u.name AS actor_name, u.email AS actor_email
       FROM audit_log a LEFT JOIN users u ON u.id = a.actor_user_id
      WHERE a.org_id = $1 ORDER BY a.created_at DESC LIMIT $2`,
    [membership.org_id, limit],
  );
  res.json({ entries: rows });
}));

router.get('/usage', asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  const { rows } = await query(
    `SELECT date_trunc('day', created_at) AS day, type, count(*)::int AS count
       FROM usage_events WHERE org_id = $1 AND created_at > now() - interval '14 days'
      GROUP BY 1, 2 ORDER BY 1 DESC`,
    [membership.org_id],
  );
  res.json({ usage: rows });
}));

export default router;
