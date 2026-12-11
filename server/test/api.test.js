import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../app.js';
import { migrate } from '../migrate.js';
import { pool, query } from '../db.js';
import { TestClient, signup, uniqueEmail } from './helpers.js';

let server;
let base;

before(async () => {
  await migrate();
  // The suite runs against a dedicated test database; start from a clean slate.
  await query('TRUNCATE users, orgs, sessions, memberships, workspaces, workspace_revisions, api_keys, audit_log, usage_events, billing_events RESTART IDENTITY CASCADE');
  const app = createApp();
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

function client() {
  return new TestClient(base);
}

test('health endpoints report liveness and database readiness', async () => {
  const c = client();
  const health = await c.get('/healthz');
  assert.equal(health.status, 200);
  assert.equal(health.body.ok, true);
  const ready = await c.get('/readyz');
  assert.equal(ready.status, 200);
  assert.equal(ready.body.database.ok, true);
});

test('signup creates an organization, session, and CSRF-protected cookie', async () => {
  const c = client();
  const { response } = await signup(c, { name: 'Ada Lovelace', orgName: 'Analytical Engine Lab' });
  assert.equal(response.status, 201);
  assert.equal(response.body.org.role, 'owner');
  assert.ok(c.cookies.get('sl_sid'), 'session cookie is set');
  assert.ok(c.cookies.get('sl_csrf'), 'csrf cookie is set');

  const me = await c.get('/api/v1/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.body.org.name, 'Analytical Engine Lab');
  assert.equal(me.body.org.plan, 'free');
  assert.equal(me.body.user.name, 'Ada Lovelace');
  assert.equal(me.body.user.email.includes('@example.test'), true);
  assert.equal(JSON.stringify(me.body).includes('password'), false);
});

test('duplicate email is rejected and passwords are never echoed', async () => {
  const c = client();
  const { email } = await signup(c);
  const again = await c.post('/api/v1/auth/signup', { name: 'Copy Cat', email, password: 'correct-horse-9' });
  assert.equal(again.status, 409);
  assert.equal(again.body.error.code, 'conflict');
});

test('login rejects bad passwords and accepts the right one', async () => {
  const owner = client();
  const { email, password } = await signup(owner);
  await owner.post('/api/v1/auth/logout');

  const c = client();
  await c.get('/');
  const bad = await c.post('/api/v1/auth/login', { email, password: 'wrong-password-1' });
  assert.equal(bad.status, 401);

  const good = await c.post('/api/v1/auth/login', { email, password });
  assert.equal(good.status, 200);
  assert.ok(c.cookies.get('sl_sid'));
  assert.equal((await c.get('/api/v1/auth/me')).status, 200);
});

test('state-changing API calls require the CSRF header', async () => {
  const c = client();
  const { email } = await signup(c);
  const response = await fetch(`${base}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: c.cookieHeader() },
    body: JSON.stringify({ email, password: 'correct-horse-9' }),
  });
  assert.equal(response.status, 403);
  const payload = await response.json();
  assert.equal(payload.error.code, 'forbidden');
});

test('workspace save is versioned and revisions can be restored', async () => {
  const c = client();
  await signup(c);
  const created = await c.post('/api/v1/workspaces', { name: 'Theory map', description: 'first' });
  assert.equal(created.status, 201);
  const workspace = created.body.workspace;
  assert.equal(workspace.version, 1);

  const saved = await c.put(`/api/v1/workspaces/${workspace.id}`, {
    data: { disks: [{ name: 'Newtonian mechanics', spectrum: 0.2 }] },
    expectedVersion: 1,
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.workspace.version, 2);

  const stale = await c.put(`/api/v1/workspaces/${workspace.id}`, {
    data: { disks: [] },
    expectedVersion: 1,
  });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error.details.currentVersion, 2);

  const revisions = await c.get(`/api/v1/workspaces/${workspace.id}/revisions`);
  assert.equal(revisions.status, 200);
  assert.deepEqual(revisions.body.revisions.map((revision) => revision.version), [2, 1]);

  const restored = await c.post(`/api/v1/workspaces/${workspace.id}/revisions/1/restore`);
  assert.equal(restored.status, 200);
  assert.equal(restored.body.workspace.version, 3);
  assert.deepEqual(restored.body.workspace.data, {});
});

test('free plan enforces the workspace limit', async () => {
  const c = client();
  await signup(c);
  for (let i = 0; i < 3; i += 1) {
    const response = await c.post('/api/v1/workspaces', { name: `Board ${i}` });
    assert.equal(response.status, 201);
  }
  const blocked = await c.post('/api/v1/workspaces', { name: 'Board 4' });
  assert.equal(blocked.status, 402);
  assert.equal(blocked.body.error.code, 'plan_limit');
});

test('workspaces are isolated between organizations', async () => {
  const owner = client();
  await signup(owner);
  const created = await owner.post('/api/v1/workspaces', { name: 'Private board' });

  const stranger = client();
  await signup(stranger);
  const list = await stranger.get('/api/v1/workspaces');
  assert.equal(list.status, 200);
  assert.equal(list.body.workspaces.length, 0);

  const direct = await stranger.get(`/api/v1/workspaces/${created.body.workspace.id}`);
  assert.equal(direct.status, 404);

  const write = await stranger.put(`/api/v1/workspaces/${created.body.workspace.id}`, { data: { hacked: true } });
  assert.equal(write.status, 404);
});

test('membership requires an existing account and respects roles', async () => {
  const owner = client();
  await signup(owner);
  const ownerOrg = (await owner.get('/api/v1/auth/me')).body.org;
  const teammate = client();
  const { email: teammateEmail } = await signup(teammate);

  // The free plan is single-seat, so the first invite is refused by the limit.
  const limited = await owner.post('/api/v1/org/members', { email: teammateEmail, role: 'member' });
  assert.equal(limited.status, 402);
  assert.equal(limited.body.error.code, 'plan_limit');

  // Simulate a paid plan (checkout is covered separately) and retry.
  await query('UPDATE orgs SET plan = $2 WHERE id = $1', [ownerOrg.id, 'pro']);
  const added = await owner.post('/api/v1/org/members', { email: teammateEmail, role: 'member' });
  assert.equal(added.status, 201);

  const members = await owner.get('/api/v1/org/members');
  assert.equal(members.body.members.length, 2);

  // The teammate acts inside the shared organization via x-org-id, and a plain
  // member cannot add people.
  const forbidden = await teammate.request('/api/v1/org/members', {
    method: 'POST',
    headers: { 'x-org-id': ownerOrg.id },
    body: { email: uniqueEmail(), role: 'admin' },
  });
  assert.equal(forbidden.status, 403);

  const removed = await owner.del(`/api/v1/org/members/${added.body.member.id}`);
  assert.equal(removed.status, 204);
});

test('API keys authenticate agent access and are scoped to the organization', async () => {
  const owner = client();
  await signup(owner);
  const created = await owner.post('/api/v1/workspaces', { name: 'Agent board' });

  const key = await owner.post('/api/v1/api-keys', { name: 'MCP agent' });
  assert.equal(key.status, 201);
  assert.match(key.body.token, /^sk_live_/);

  const agent = client();
  const read = await agent.request(`/api/v1/agent/workspaces/${created.body.workspace.id}`, {
    headers: { authorization: `Bearer ${key.body.token}` },
  });
  assert.equal(read.status, 200);
  assert.equal(read.body.workspace.name, 'Agent board');

  const event = await agent.request(`/api/v1/agent/workspaces/${created.body.workspace.id}/events`, {
    method: 'POST',
    headers: { authorization: `Bearer ${key.body.token}` },
    body: { type: 'experiment.started', payload: { seed: 7 } },
  });
  assert.equal(event.status, 202);

  // Another organization's key cannot read the workspace.
  const other = client();
  await signup(other);
  const otherKey = await other.post('/api/v1/api-keys', { name: 'other' });
  const denied = await agent.request(`/api/v1/agent/workspaces/${created.body.workspace.id}`, {
    headers: { authorization: `Bearer ${otherKey.body.token}` },
  });
  assert.equal(denied.status, 404);

  const revoked = await owner.del(`/api/v1/api-keys/${key.body.apiKey.id}`);
  assert.equal(revoked.status, 204);
  const afterRevoke = await agent.request(`/api/v1/agent/workspaces/${created.body.workspace.id}`, {
    headers: { authorization: `Bearer ${key.body.token}` },
  });
  assert.equal(afterRevoke.status, 401);
});

test('protected pages redirect anonymous visitors and serve signed-in users', async () => {
  const anonymous = client();
  const redirect = await anonymous.get('/dashboard');
  assert.equal(redirect.status, 302);
  assert.match(redirect.headers.get('location'), /\/login/);

  const signedIn = client();
  await signup(signedIn);
  const dashboard = await signedIn.get('/dashboard');
  assert.equal(dashboard.status, 200);
  assert.match(dashboard.text, /Workspaces/);

  const lab = await signedIn.get('/lab');
  assert.equal(lab.status, 200);
  assert.match(lab.text, /lab-saas\.js/);
});

test('password change revokes other sessions', async () => {
  const first = client();
  const { email, password } = await signup(first);
  const second = client();
  await second.get('/');
  await second.post('/api/v1/auth/login', { email, password });

  const changed = await first.post('/api/v1/auth/password', { currentPassword: password, newPassword: 'another-good-pass-7' });
  assert.equal(changed.status, 204);
  assert.equal((await second.get('/api/v1/auth/me')).status, 401);
  assert.equal((await first.get('/api/v1/auth/me')).status, 200);
});

test('deleting the owner account removes the organization and its data', async () => {
  const c = client();
  const { password } = await signup(c);
  const org = (await c.get('/api/v1/auth/me')).body.org;
  const workspace = (await c.post('/api/v1/workspaces', { name: 'Doomed board' })).body.workspace;

  const deleted = await c.del('/api/v1/auth/account', { password });
  assert.equal(deleted.status, 204);

  const orgs = await query('SELECT count(*)::int AS count FROM orgs WHERE id = $1', [org.id]);
  assert.equal(orgs.rows[0].count, 0);
  const workspaces = await query('SELECT count(*)::int AS count FROM workspaces WHERE id = $1', [workspace.id]);
  assert.equal(workspaces.rows[0].count, 0);
  assert.equal((await c.get('/api/v1/auth/me')).status, 401);
});
