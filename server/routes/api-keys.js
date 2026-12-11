import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { asyncRoute, errors, parse } from '../errors.js';
import { audit, newOpaqueToken, requireAuth, requireRole, resolveMembership, sha256 } from '../auth.js';
import { enforceLimit } from '../services/orgs.js';

const router = Router();
router.use(requireAuth);

function serialize(row) {
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at,
    revokedAt: row.revoked_at,
  };
}

router.get('/', asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  const { rows } = await query(
    'SELECT * FROM api_keys WHERE org_id = $1 ORDER BY created_at DESC',
    [membership.org_id],
  );
  res.json({ apiKeys: rows.map(serialize) });
}));

router.post('/', asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  requireRole(membership, 'admin');
  const body = parse(z.object({ name: z.string().trim().min(1).max(80) }), req.body);
  const { rows: counts } = await query('SELECT count(*)::int AS count FROM api_keys WHERE org_id = $1 AND revoked_at IS NULL', [membership.org_id]);
  await enforceLimit(membership, 'apiKeys', counts[0].count);

  const token = newOpaqueToken('sk_live_');
  const { rows } = await query(
    `INSERT INTO api_keys (org_id, name, prefix, token_hash, created_by)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [membership.org_id, body.name, token.slice(0, 16), sha256(token), req.user.id],
  );
  await audit({ orgId: membership.org_id, actorUserId: req.user.id, action: 'api_key.created', targetType: 'api_key', targetId: rows[0].id, ip: req.ip });
  // The plaintext token is returned exactly once; only its hash is stored.
  res.status(201).json({ apiKey: serialize(rows[0]), token });
}));

router.delete('/:id', asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  requireRole(membership, 'admin');
  const { rows } = await query(
    'UPDATE api_keys SET revoked_at = now() WHERE id = $1 AND org_id = $2 AND revoked_at IS NULL RETURNING id',
    [req.params.id, membership.org_id],
  );
  if (!rows.length) throw errors.notFound('API key not found or already revoked.');
  await audit({ orgId: membership.org_id, actorUserId: req.user.id, action: 'api_key.revoked', targetType: 'api_key', targetId: req.params.id, ip: req.ip });
  res.status(204).end();
}));

export default router;
