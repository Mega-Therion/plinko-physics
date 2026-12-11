import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../db.js';
import { asyncRoute, errors, parse } from '../errors.js';
import { audit, recordUsage, requireAuth, requireRole, resolveMembership } from '../auth.js';
import { planFor } from '../plans.js';
import { enforceLimit } from '../services/orgs.js';

const router = Router();
router.use(requireAuth);

const MAX_DATA_BYTES = 256 * 1024;

const dataSchema = z.record(z.string(), z.unknown());

const createSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).default(''),
  data: dataSchema.optional(),
});

const updateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(1000).optional(),
  data: dataSchema.optional(),
  expectedVersion: z.coerce.number().int().min(1).optional(),
});

function assertDataSize(data) {
  if (data === undefined) return;
  const bytes = Buffer.byteLength(JSON.stringify(data), 'utf8');
  if (bytes > MAX_DATA_BYTES) {
    throw errors.payloadTooLarge(`Workspace data must be ${Math.floor(MAX_DATA_BYTES / 1024)} KB or smaller.`);
  }
}

function serialize(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    version: row.version,
    data: row.data,
    createdBy: row.created_by_name || null,
    updatedBy: row.updated_by_name || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    archivedAt: row.archived_at,
  };
}

async function findWorkspace(orgId, id) {
  const { rows } = await query(
    `SELECT w.*, cu.name AS created_by_name, uu.name AS updated_by_name
       FROM workspaces w
       LEFT JOIN users cu ON cu.id = w.created_by
       LEFT JOIN users uu ON uu.id = w.updated_by
      WHERE w.id = $1 AND w.org_id = $2`,
    [id, orgId],
  );
  return rows[0];
}

router.get('/', asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  const { limit, offset, includeArchived } = parse(z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).default(0),
    includeArchived: z.enum(['true', 'false']).default('false'),
  }), req.query);
  const { rows } = await query(
    `SELECT w.id, w.name, w.description, w.version, w.created_at, w.updated_at, w.archived_at,
            (SELECT count(*)::int FROM workspace_revisions r WHERE r.workspace_id = w.id) AS revision_count
       FROM workspaces w
      WHERE w.org_id = $1 AND ($2::boolean OR w.archived_at IS NULL)
      ORDER BY w.updated_at DESC
      LIMIT $3 OFFSET $4`,
    [membership.org_id, includeArchived === 'true', limit, offset],
  );
  res.json({ workspaces: rows.map((row) => ({ ...row, revisionCount: row.revision_count })) });
}));

router.post('/', asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  requireRole(membership, 'member');
  const body = parse(createSchema, req.body);
  assertDataSize(body.data);
  const { rows: counts } = await query('SELECT count(*)::int AS count FROM workspaces WHERE org_id = $1 AND archived_at IS NULL', [membership.org_id]);
  await enforceLimit(membership, 'workspaces', counts[0].count);

  const { rows } = await query(
    `INSERT INTO workspaces (org_id, name, description, data, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $5) RETURNING *`,
    [membership.org_id, body.name, body.description, body.data || {}, req.user.id],
  );
  const workspace = rows[0];
  await query(
    'INSERT INTO workspace_revisions (workspace_id, version, data, created_by) VALUES ($1, $2, $3, $4)',
    [workspace.id, workspace.version, workspace.data, req.user.id],
  );
  await recordUsage({ orgId: membership.org_id, userId: req.user.id, type: 'workspace.created', workspaceId: workspace.id });
  await audit({ orgId: membership.org_id, actorUserId: req.user.id, action: 'workspace.created', targetType: 'workspace', targetId: workspace.id, ip: req.ip });
  res.status(201).json({ workspace: serialize(workspace) });
}));

router.get('/:id', asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  const workspace = await findWorkspace(membership.org_id, req.params.id);
  if (!workspace) throw errors.notFound('Workspace not found.');
  res.json({ workspace: serialize(workspace) });
}));

router.put('/:id', asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  requireRole(membership, 'member');
  const body = parse(updateSchema, req.body);
  assertDataSize(body.data);
  const existing = await findWorkspace(membership.org_id, req.params.id);
  if (!existing) throw errors.notFound('Workspace not found.');
  if (existing.archived_at) throw errors.conflict('This workspace is archived. Restore it before saving.');
  if (body.expectedVersion && body.expectedVersion !== existing.version) {
    throw errors.conflict('This workspace changed since you loaded it.', {
      expectedVersion: body.expectedVersion,
      currentVersion: existing.version,
    });
  }
  const nextVersion = existing.version + 1;
  const revisionLimit = planFor(membership.plan).limits.revisions;

  const updated = await tx(async (client) => {
    const { rows } = await client.query(
      `UPDATE workspaces
          SET name = COALESCE($2, name), description = COALESCE($3, description),
              data = COALESCE($4, data), version = $5, updated_by = $6, updated_at = now()
        WHERE id = $1 AND org_id = $7 AND version = $8
        RETURNING *`,
      [existing.id, body.name ?? null, body.description ?? null, body.data ?? null, nextVersion, req.user.id, membership.org_id, existing.version],
    );
    if (!rows.length) throw errors.conflict('This workspace changed since you loaded it.');
    await client.query(
      'INSERT INTO workspace_revisions (workspace_id, version, data, created_by) VALUES ($1, $2, $3, $4)',
      [existing.id, nextVersion, rows[0].data, req.user.id],
    );
    await client.query(
      `DELETE FROM workspace_revisions
        WHERE workspace_id = $1 AND version NOT IN (
          SELECT version FROM workspace_revisions WHERE workspace_id = $1 ORDER BY version DESC LIMIT $2
        )`,
      [existing.id, revisionLimit],
    );
    return rows[0];
  });

  await recordUsage({ orgId: membership.org_id, userId: req.user.id, type: 'workspace.saved', workspaceId: existing.id, meta: { version: nextVersion } });
  res.json({ workspace: serialize(updated) });
}));

router.delete('/:id', asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  requireRole(membership, 'member');
  const { rows } = await query(
    'UPDATE workspaces SET archived_at = now(), updated_by = $3 WHERE id = $1 AND org_id = $2 AND archived_at IS NULL RETURNING id',
    [req.params.id, membership.org_id, req.user.id],
  );
  if (!rows.length) throw errors.notFound('Workspace not found or already archived.');
  await audit({ orgId: membership.org_id, actorUserId: req.user.id, action: 'workspace.archived', targetType: 'workspace', targetId: req.params.id, ip: req.ip });
  res.status(204).end();
}));

router.post('/:id/restore', asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  requireRole(membership, 'member');
  const { rows: counts } = await query('SELECT count(*)::int AS count FROM workspaces WHERE org_id = $1 AND archived_at IS NULL', [membership.org_id]);
  await enforceLimit(membership, 'workspaces', counts[0].count);
  const { rows } = await query(
    'UPDATE workspaces SET archived_at = NULL WHERE id = $1 AND org_id = $2 RETURNING *',
    [req.params.id, membership.org_id],
  );
  if (!rows.length) throw errors.notFound('Workspace not found.');
  res.json({ workspace: serialize(rows[0]) });
}));

router.get('/:id/revisions', asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  const workspace = await findWorkspace(membership.org_id, req.params.id);
  if (!workspace) throw errors.notFound('Workspace not found.');
  const { rows } = await query(
    `SELECT r.version, r.created_at, u.name AS created_by_name
       FROM workspace_revisions r LEFT JOIN users u ON u.id = r.created_by
      WHERE r.workspace_id = $1 ORDER BY r.version DESC`,
    [workspace.id],
  );
  res.json({ revisions: rows });
}));

router.post('/:id/revisions/:version/restore', asyncRoute(async (req, res) => {
  const membership = await resolveMembership(req);
  requireRole(membership, 'member');
  const version = Number.parseInt(req.params.version, 10);
  if (!Number.isInteger(version)) throw errors.badRequest('Invalid revision version.');
  const workspace = await findWorkspace(membership.org_id, req.params.id);
  if (!workspace) throw errors.notFound('Workspace not found.');
  const { rows: revisions } = await query(
    'SELECT data FROM workspace_revisions WHERE workspace_id = $1 AND version = $2',
    [workspace.id, version],
  );
  if (!revisions.length) throw errors.notFound('Revision not found.');

  const nextVersion = workspace.version + 1;
  const { rows } = await query(
    `UPDATE workspaces SET data = $2, version = $3, updated_by = $4, updated_at = now()
      WHERE id = $1 RETURNING *`,
    [workspace.id, revisions[0].data, nextVersion, req.user.id],
  );
  await query(
    'INSERT INTO workspace_revisions (workspace_id, version, data, created_by) VALUES ($1, $2, $3, $4)',
    [workspace.id, nextVersion, revisions[0].data, req.user.id],
  );
  await audit({ orgId: membership.org_id, actorUserId: req.user.id, action: 'workspace.revision_restored', targetType: 'workspace', targetId: workspace.id, ip: req.ip, meta: { restoredVersion: version } });
  res.json({ workspace: serialize(rows[0]) });
}));

export default router;
