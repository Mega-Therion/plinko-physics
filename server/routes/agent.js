import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { query } from '../db.js';
import { asyncRoute, errors, parse } from '../errors.js';
import { recordUsage, sha256 } from '../auth.js';
import { planFor } from '../plans.js';

const router = Router();

// Agent access uses organization API keys (Authorization: Bearer sk_live_...).
export async function requireApiKey(req, _res, next) {
  try {
    const header = String(req.headers.authorization || '');
    const match = /^Bearer\s+(sk_live_[A-Za-z0-9_-]+)$/.exec(header);
    if (!match) return next(errors.unauthorized('Provide an organization API key as a Bearer token.'));
    const { rows } = await query(
      `SELECT k.id, k.org_id, k.name, o.plan FROM api_keys k JOIN orgs o ON o.id = k.org_id
        WHERE k.token_hash = $1 AND k.revoked_at IS NULL`,
      [sha256(match[1])],
    );
    if (!rows.length) return next(errors.unauthorized('Invalid or revoked API key.'));
    req.apiKey = rows[0];
    void query('UPDATE api_keys SET last_used_at = now() WHERE id = $1', [rows[0].id]).catch(() => {});
    next();
  } catch (error) {
    next(error);
  }
}

export const agentLimiter = rateLimit({
  windowMs: 60_000,
  limit: 240,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => req.apiKey?.id || req.ip,
  handler: (_req, _res, next) => next(errors.tooMany('API key rate limit exceeded.')),
});

router.use(requireApiKey, agentLimiter);

async function workspaceForOrg(id, orgId) {
  const { rows } = await query(
    'SELECT id, name, description, data, version, created_at, updated_at, archived_at FROM workspaces WHERE id = $1 AND org_id = $2',
    [id, orgId],
  );
  if (!rows.length) throw errors.notFound('Workspace not found for this API key.');
  return rows[0];
}

router.get('/workspaces', asyncRoute(async (req, res) => {
  const { rows } = await query(
    `SELECT id, name, description, version, updated_at FROM workspaces
      WHERE org_id = $1 AND archived_at IS NULL ORDER BY updated_at DESC LIMIT 100`,
    [req.apiKey.org_id],
  );
  res.json({ workspaces: rows });
}));

router.get('/workspaces/:id', asyncRoute(async (req, res) => {
  const workspace = await workspaceForOrg(req.params.id, req.apiKey.org_id);
  res.json({ workspace });
}));

router.post('/workspaces/:id/events', asyncRoute(async (req, res) => {
  const body = parse(z.object({
    type: z.string().trim().min(1).max(64),
    payload: z.record(z.string(), z.unknown()).default({}),
  }), req.body);
  const workspace = await workspaceForOrg(req.params.id, req.apiKey.org_id);
  if (workspace.archived_at) throw errors.conflict('Workspace is archived.');

  const limit = planFor(req.apiKey.plan).limits.agentEventsPerDay;
  const { rows } = await query(
    `SELECT count(*)::int AS count FROM usage_events
      WHERE org_id = $1 AND type LIKE 'agent.%' AND created_at > now() - interval '24 hours'`,
    [req.apiKey.org_id],
  );
  if (rows[0].count >= limit) {
    throw Object.assign(errors.tooMany('Daily agent event limit reached for this plan.'), { status: 429 });
  }
  await recordUsage({
    orgId: req.apiKey.org_id,
    type: `agent.${body.type}`.slice(0, 80),
    workspaceId: workspace.id,
    meta: { apiKeyId: req.apiKey.id, payload: body.payload },
  });
  res.status(202).json({ accepted: true, workspaceId: workspace.id, version: workspace.version });
}));

export default router;
