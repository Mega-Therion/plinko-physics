import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import path from 'node:path';
import os from 'node:os';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PKG_VERSION = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const TOKEN = 'phase-two-test-token-0123456789abcdef0123456789abcdef';
let port;
let processHandle;
let base;
let testHome;

async function unusedPort() {
  const server = net.createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const value = server.address().port;
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return value;
}

async function json(route, options = {}) {
  const response = await fetch(`${base}${route}`, options);
  return { response, body: await response.json() };
}

before(async () => {
  port = await unusedPort();
  testHome = await mkdtemp(path.join(os.tmpdir(), 'spectral-plinko-test-'));
  base = `http://127.0.0.1:${port}`;
  processHandle = spawn(process.execPath, ['bridge.mjs'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), SPECTRAL_PLINKO_TOKEN: TOKEN, XDG_CONFIG_HOME: path.join(testHome, 'config'), XDG_DATA_HOME: path.join(testHome, 'data'), SPECTRAL_PLINKO_ROOM: 'integration-room' },
    stdio: 'ignore'
  });
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${base}/api/health`, { headers: { 'sec-fetch-site': 'same-origin', host: `127.0.0.1:${port}` } });
      if (response.ok) return;
    } catch { /* server is still starting */ }
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error('Local companion did not start for tests.');
});

after(async () => {
  if (processHandle && !processHandle.killed) processHandle.kill('SIGTERM');
  if (testHome) await rm(testHome, { recursive: true, force: true });
});

test('same-origin browser health route responds', async () => {
  const { response, body } = await json('/api/health', { headers: { 'sec-fetch-site': 'same-origin' } });
  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.version, PKG_VERSION);
  assert.equal(body.room, 'integration-room');
  assert.equal(body.browserConnected, false);
});

test('cross-origin browser API access is rejected', async () => {
  const { response } = await json('/api/commands?latest=1', { headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' } });
  assert.equal(response.status, 403);
});

test('agent API rejects missing bearer token', async () => {
  const { response } = await json('/api/state');
  assert.equal(response.status, 401);
});

test('agent commands require a live browser and acknowledge execution', async () => {
  const origin = `${base}`;
  const browserHeaders = { origin, 'content-type': 'application/json' };
  const statePush = await json('/api/state', {
    method: 'POST', headers: browserHeaders,
    body: JSON.stringify({ paused: false, gravityPercent: 100, total: 0, settled: 0, disks: [] })
  });
  assert.equal(statePush.response.status, 200);

  const queued = await json('/api/command', {
    method: 'POST', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json', 'x-agent-name': 'Muse' },
    body: JSON.stringify({ type: 'text', text: 'drop Einstein' })
  });
  assert.equal(queued.response.status, 202);
  const id = queued.body.id;
  const queuedBySafa = await json('/api/command', {
    method: 'POST', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json', 'x-agent-name': 'Safa' },
    body: JSON.stringify({ type: 'text', text: 'pause' })
  });
  assert.equal(queuedBySafa.response.status, 202);
  const secondId = queuedBySafa.body.id;
  assert.equal(secondId > id, true);

  const reconnect = await json('/api/commands?latest=1', { headers: { origin, 'sec-fetch-site': 'same-origin' } });
  assert.equal(reconnect.response.status, 200);
  assert.equal(reconnect.body.latestId < id, true, 'reconnecting browser must not skip an unacknowledged command');
  const batch = await json('/api/commands?after=0', { headers: { origin, 'sec-fetch-site': 'same-origin' } });
  assert.equal(batch.response.status, 200);
  assert.equal(batch.body.commands.some(item => item.id === id && item.actor === 'Muse' && item.text === 'drop Einstein'), true);
  assert.equal(batch.body.commands.some(item => item.id === secondId && item.actor === 'Safa' && item.text === 'pause'), true);

  const ack = await json('/api/ack', {
    method: 'POST', headers: browserHeaders,
    body: JSON.stringify({ id, status: 'ok', result: 'Dropped Einstein at 62.0% spectrum (R7).', state: { paused: false, gravityPercent: 100, total: 1, settled: 0, experiment: null, disks: [{ id: 1, name: 'Einstein', spectrum: 0.62, maxTier: 7, domain: 'relativistic' }] } })
  });
  assert.equal(ack.response.status, 200);

  const completed = await json(`/api/command/${id}`, { headers: { authorization: `Bearer ${TOKEN}` } });
  assert.equal(completed.response.status, 200);
  assert.equal(completed.body.status, 'ok');
  assert.match(completed.body.result, /Dropped Einstein/);
  const ackSafa = await json('/api/ack', {
    method: 'POST', headers: browserHeaders,
    body: JSON.stringify({ id: secondId, status: 'ok', result: 'Simulation paused.', state: { paused: true, gravityPercent: 100, total: 1, settled: 0, experiment: null, disks: [{ id: 1, name: 'Einstein', spectrum: 0.62, maxTier: 7, domain: 'relativistic' }] } })
  });
  assert.equal(ackSafa.response.status, 200);
  const afterAck = await json('/api/commands?after=0', { headers: { origin, 'sec-fetch-site': 'same-origin' } });
  assert.equal(afterAck.body.commands.length, 0, 'acknowledged commands should leave the pending queue');

  const events = await json('/api/events?after=0&limit=50', { headers: { authorization: `Bearer ${TOKEN}`, 'x-agent-name': 'Muse' } });
  assert.equal(events.response.status, 200);
  assert.equal(events.body.room, 'integration-room');
  assert.equal(events.body.events.some(event => event.type === 'command_queued' && event.actor === 'Muse'), true);
  assert.equal(events.body.events.some(event => event.type === 'command_queued' && event.actor === 'Safa'), true);
  assert.equal(events.body.events.some(event => event.type === 'disk_added' && event.actor === 'Muse' && event.payload.disk.name === 'Einstein'), true);
  assert.equal(events.body.events.some(event => event.type === 'command_executed' && event.actor === 'Muse' && event.payload.status === 'ok'), true);
  assert.equal(events.body.events.some(event => event.type === 'simulation_paused' && event.actor === 'Safa'), true);
  const ledger = await readFile(path.join(testHome, 'data', 'spectral-plinko-lab', 'events.jsonl'), 'utf8');
  assert.equal(ledger.split('\n').filter(Boolean).some(line => JSON.parse(line).type === 'disk_added'), true);

  const participants = await json('/api/participants', { headers: { authorization: `Bearer ${TOKEN}`, 'x-agent-name': 'Muse' } });
  assert.equal(participants.response.status, 200);
  assert.equal(participants.body.participants.some(person => person.name === 'Muse' && person.commandCount === 1), true);
  assert.equal(participants.body.participants.some(person => person.name === 'Safa' && person.commandCount === 1), true);
});

test('invalid agent command payload is rejected', async () => {
  const { response, body } = await json('/api/command', {
    method: 'POST', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'action', action: 'drop', spec: { name: 'Bad', spectrum: 5 } })
  });
  assert.equal(response.status, 400);
  assert.match(body.error, /spectrum/);
});

test('experiment commands validate names and 32-bit seeds', async () => {
  const invalid = await json('/api/command', {
    method: 'POST', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json', 'x-agent-name': 'Safa' },
    body: JSON.stringify({ type: 'action', action: 'start_experiment', name: 'Bad seed', seed: 4294967296 })
  });
  assert.equal(invalid.response.status, 400);
  assert.match(invalid.body.error, /32-bit/);

  const accepted = await json('/api/command', {
    method: 'POST', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json', 'x-agent-name': 'Safa' },
    body: JSON.stringify({ type: 'action', action: 'start_experiment', name: 'Shared test', seed: 20261211 })
  });
  assert.equal(accepted.response.status, 202);
  assert.equal(accepted.body.actor, 'Safa');
  assert.equal(accepted.body.room, 'integration-room');
});

test('browser team endpoint is same-origin restricted and reports the shared room', async () => {
  const good = await json('/api/team', { headers: { origin: base, 'sec-fetch-site': 'same-origin' } });
  assert.equal(good.response.status, 200);
  assert.equal(good.body.room, 'integration-room');
  const bad = await json('/api/team', { headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' } });
  assert.equal(bad.response.status, 403);
});

test('board page is served with same-origin hardening headers', async () => {
  const response = await fetch(`${base}/`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/html/);
  assert.match(response.headers.get('content-security-policy') || '', /connect-src 'self'/);
  const html = await response.text();
  assert.match(html, /startLocalAgentBridge/);
  assert.match(html, /plinko_start_experiment|start_experiment/);
  assert.match(html, /collabMembers/);
});
