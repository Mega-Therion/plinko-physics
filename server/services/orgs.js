import { query } from '../db.js';
import { planFor } from '../plans.js';

export async function orgUsage(orgId) {
  const { rows } = await query(
    `SELECT
       (SELECT count(*)::int FROM workspaces WHERE org_id = $1 AND archived_at IS NULL) AS workspaces,
       (SELECT count(*)::int FROM memberships WHERE org_id = $1) AS members,
       (SELECT count(*)::int FROM api_keys WHERE org_id = $1 AND revoked_at IS NULL) AS api_keys,
       (SELECT count(*)::int FROM usage_events WHERE org_id = $1 AND type LIKE 'agent.%' AND created_at > now() - interval '24 hours') AS agent_events_today`,
    [orgId],
  );
  const row = rows[0];
  return {
    workspaces: row.workspaces,
    members: row.members,
    apiKeys: row.api_keys,
    agentEventsToday: row.agent_events_today,
  };
}

export async function orgSummary(membership, user) {
  const usage = await orgUsage(membership.org_id);
  const plan = planFor(membership.plan);
  return {
    id: membership.org_id,
    name: membership.name,
    slug: membership.slug,
    plan: membership.plan,
    role: membership.role,
    subscriptionStatus: membership.subscription_status,
    currentPeriodEnd: membership.current_period_end,
    limits: plan.limits,
    usage,
    user: user ? { id: user.id, email: user.email, name: user.name } : undefined,
  };
}

export async function enforceLimit(membership, resource, current) {
  const limit = planFor(membership.plan).limits[resource];
  if (Number.isFinite(limit) && current >= limit) {
    const { LimitError } = await import('../plans.js');
    throw new LimitError(resource, limit);
  }
}
