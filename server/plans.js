export const PLANS = {
  free: {
    id: 'free',
    name: 'Free',
    priceMonthly: 0,
    tagline: 'For exploring the lab on your own.',
    limits: { workspaces: 3, members: 1, revisions: 5, apiKeys: 1, agentEventsPerDay: 1000 },
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    priceMonthly: 2900,
    tagline: 'For individual researchers who need history and agent access.',
    limits: { workspaces: 25, members: 3, revisions: 100, apiKeys: 5, agentEventsPerDay: 50000 },
  },
  team: {
    id: 'team',
    name: 'Team',
    priceMonthly: 9900,
    tagline: 'For labs collaborating on shared theory maps.',
    limits: { workspaces: 100, members: 25, revisions: 500, apiKeys: 20, agentEventsPerDay: 250000 },
  },
};

export const PLAN_IDS = Object.keys(PLANS);

export function planFor(planId) {
  return PLANS[planId] || PLANS.free;
}

export function publicPlans() {
  return PLAN_IDS.map((id) => {
    const plan = PLANS[id];
    return {
      id: plan.id,
      name: plan.name,
      priceMonthly: plan.priceMonthly,
      tagline: plan.tagline,
      limits: plan.limits,
    };
  });
}

export class LimitError extends Error {
  constructor(resource, limit) {
    super(`Plan limit reached: ${resource} (max ${limit}). Upgrade to continue.`);
    this.name = 'LimitError';
    this.code = 'plan_limit';
    this.status = 402;
    this.details = { resource, limit };
  }
}
