import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PKG_VERSION = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const TOKEN = 'hardening-test-token-0123456789abcdef0123456789abcdef';
const SEEDED_EVENTS = 5200;
const RETAINED_EVENTS = 5000;
const MAX_QUEUE = 80;

let port;
let processHandle;
let base;
let testHome;
let dataDir;

const browserHeaders = { 'sec-fetch-site': 'same-origin' };
const agentHeaders = { authorization: `Bearer ${TOKEN}`, 'x-agent-name': 'Hardening' };

async function unusedPort() {
  const server = net.createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const value = server.address().port;
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return value;
}

function rawGet(rawPath) {
  return new Promise((resolve, reject) => {
    const request = http.get({ host: '127.0.0.1', port, path: rawPath, headers: { connection: 'close' } }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    request.on('error', reject);
  });
}

async function json(route, options = {}) {
  const response = await fetch(`${base}${route}`, options);
  return { response, body: await response.json() };
}

before(async () => {
  port = await unusedPort();
  testHome = await mkdtemp(path.join(os.tmpdir(), 'spectral-plinko-hardening-'));
  dataDir = path.join(testHome, 'data', 'spectral-plinko-lab');
  await mkdir(dataDir, { recursive: true });
  const lines = [];
  for (let id = 1; id <= SEEDED_EVENTS; id += 1) {
    lines.push(JSON.stringify({ id, at: new Date().toISOString(), timestamp: Date.now(), room: 'hardening-room', actor: 'seed', type: 'seed', experimentId: null, payload: {} }));
  }
  lines.splice(10, 0, '{ this line is not valid json');
  await writeFile(path.join(dataDir, 'events.jsonl'), `${lines.join('\n')}\n`);

  base = `http://127.0.0.1:${port}`;
  processHandle = spawn(process.execPath, ['bridge.mjs'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), SPECTRAL_PLINKO_TOKEN: TOKEN, XDG_CONFIG_HOME: path.join(testHome, 'config'), XDG_DATA_HOME: path.join(testHome, 'data'), SPECTRAL_PLINKO_ROOM: 'hardening-room' },
    stdio: 'ignore'
  });
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${base}/api/health`, { headers: browserHeaders });
      if (response.ok) return;
    } catch { /* server is still starting */ }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('Local companion did not start for hardening tests.');
});

after(async () => {
  if (processHandle && !processHandle.killed) processHandle.kill('SIGTERM');
  if (testHome) await rm(testHome, { recursive: true, force: true });
});

test('health reports the single-sourced package version with hardening headers', async () => {
  const { response, body } = await json('/api/health', { headers: browserHeaders });
  assert.equal(response.status, 200);
  assert.equal(body.version, PKG_VERSION);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(response.headers.get('cross-origin-opener-policy'), 'same-origin');
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('static responses carry validators and revalidate instead of serving stale assets', async () => {
  const first = await fetch(`${base}/`);
  assert.equal(first.status, 200);
  assert.match(first.headers.get('content-security-policy') || '', /frame-ancestors 'none'/);
  assert.equal(first.headers.get('x-frame-options'), 'DENY');
  assert.equal(first.headers.get('cache-control'), 'no-cache');
  const etag = first.headers.get('etag');
  assert.ok(etag, 'static responses should include an ETag');

  const second = await fetch(`${base}/`, { headers: { 'if-none-match': etag } });
  assert.equal(second.status, 304);
  assert.equal(await second.text(), '');
});

test('HEAD requests return headers and no body', async () => {
  const response = await fetch(`${base}/vendor/matter.min.js`, { method: 'HEAD' });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), '');
  assert.ok(Number(response.headers.get('content-length')) > 0);
});

test('path traversal, malformed paths, directories, and missing files are refused safely', async () => {
  const traversal = await rawGet('/..%2f..%2fetc/passwd');
  assert.equal(traversal.status, 403);
  const encoded = await rawGet('/%E0%A4%A');
  assert.equal(encoded.status, 400);
  const directory = await rawGet('/vendor');
  assert.equal(directory.status, 404);
  const missing = await rawGet('/missing-page.html');
  assert.equal(missing.status, 404);
});

test('unknown API routes and wrong methods answer 404 and 405', async () => {
  const unknown = await json('/api/not-a-route', { headers: browserHeaders });
  assert.equal(unknown.response.status, 404);

  const wrongHealthMethod = await json('/api/health', { method: 'POST', headers: { ...browserHeaders, 'content-type': 'application/json' }, body: '{}' });
  assert.equal(wrongHealthMethod.response.status, 405);
  assert.equal(wrongHealthMethod.response.headers.get('allow'), 'GET');

  const wrongStateMethod = await json('/api/state', { method: 'PUT', headers: { ...browserHeaders, 'content-type': 'application/json' }, body: '{}' });
  assert.equal(wrongStateMethod.response.status, 405);
  assert.equal(wrongStateMethod.response.headers.get('allow'), 'GET, POST');

  const wrongCommandMethod = await json('/api/command', { headers: agentHeaders });
  assert.equal(wrongCommandMethod.response.status, 405);
  assert.equal(wrongCommandMethod.response.headers.get('allow'), 'POST');

  const malformedId = await json('/api/command/abc', { headers: agentHeaders });
  assert.equal(malformedId.response.status, 404);
});

test('malformed query cursors fall back instead of producing NaN', async () => {
  const events = await json('/api/events?after=abc&limit=abc', { headers: agentHeaders });
  assert.equal(events.response.status, 200);
  assert.equal(events.body.retained, RETAINED_EVENTS);
  assert.equal(events.body.events.length, 100);
  assert.ok(events.body.oldestId >= SEEDED_EVENTS - RETAINED_EVENTS + 1, 'oldest retained id stays in the retained window');
  assert.ok(events.body.latestId >= SEEDED_EVENTS, 'seeded history remains visible');
  assert.equal(events.body.events[0].id, events.body.oldestId);
  assert.equal(events.body.nextCursor, events.body.events[events.body.events.length - 1].id);
  assert.equal(Number.isInteger(events.body.nextCursor), true);
  assert.equal(Number.isNaN(events.body.nextCursor), false);

  const clamped = await json('/api/events?after=5199&limit=9999', { headers: agentHeaders });
  assert.ok(clamped.body.events.length >= 1 && clamped.body.events.length <= 200);
  assert.equal(clamped.body.events.every((event) => event.id > 5199), true);
  assert.equal(clamped.body.nextCursor, clamped.body.events[clamped.body.events.length - 1].id);

  const commands = await json('/api/commands?after=abc', { headers: browserHeaders });
  assert.equal(commands.response.status, 200);
  assert.equal(Number.isInteger(commands.body.latestId), true);
  assert.deepEqual(commands.body.commands, []);
});

test('the event ledger is compacted at boot and keeps only the retained window', async () => {
  const ledgerPath = path.join(dataDir, 'events.jsonl');
  const contents = await readFile(ledgerPath, 'utf8');
  const lines = contents.split('\n').filter((line) => line.trim().length > 0);
  // Boot compaction keeps the 5000-event window; later test requests may append a few events.
  assert.ok(lines.length >= RETAINED_EVENTS && lines.length <= RETAINED_EVENTS + 10, `ledger line count was ${lines.length}`);
  const parsed = lines.map((line) => JSON.parse(line));
  assert.ok(parsed[0].id >= SEEDED_EVENTS - RETAINED_EVENTS + 1, 'pre-window events are dropped');
  assert.ok(parsed[parsed.length - 1].id >= SEEDED_EVENTS, 'recent history is retained');
  assert.equal(parsed.some((event) => event.type === 'seed' && event.id < SEEDED_EVENTS - RETAINED_EVENTS), false);
  if (process.platform !== 'win32') {
    const info = await stat(ledgerPath);
    assert.equal(info.mode & 0o777, 0o600);
  }
});

test('oversized and malformed request bodies are rejected', async () => {
  const oversized = await json('/api/state', {
    method: 'POST', headers: { ...browserHeaders, 'content-type': 'application/json' },
    body: JSON.stringify({ disks: [], padding: 'x'.repeat(40000) })
  });
  assert.equal(oversized.response.status, 413);

  const malformed = await json('/api/state', {
    method: 'POST', headers: { ...browserHeaders, 'content-type': 'application/json' }, body: '{'
  });
  assert.equal(malformed.response.status, 400);

  const wrongShape = await json('/api/state', {
    method: 'POST', headers: { ...browserHeaders, 'content-type': 'application/json' }, body: '[]'
  });
  assert.equal(wrongShape.response.status, 400);
});

test('the command queue rejects work beyond its bound instead of growing without limit', async () => {
  const heartbeat = await json('/api/state', {
    method: 'POST', headers: { ...browserHeaders, 'content-type': 'application/json' },
    body: JSON.stringify({ paused: false, gravityPercent: 100, total: 0, settled: 0, disks: [] })
  });
  assert.equal(heartbeat.response.status, 200);

  let accepted = 0;
  let rejected = 0;
  for (let index = 0; index < MAX_QUEUE + 1; index += 1) {
    const result = await json('/api/command', {
      method: 'POST', headers: { ...agentHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'action', action: 'pause' })
    });
    if (result.response.status === 202) accepted += 1;
    else if (result.response.status === 429) rejected += 1;
    else assert.fail(`unexpected status ${result.response.status}`);
  }
  assert.equal(accepted, MAX_QUEUE);
  assert.equal(rejected, 1);
});

test('the MCP client refuses to send its bearer token to a non-loopback host', () => {
  const result = spawnSync(process.execPath, ['mcp-server.mjs'], {
    cwd: ROOT,
    env: { ...process.env, SPECTRAL_PLINKO_URL: 'https://example.com' },
    encoding: 'utf8',
    timeout: 10000
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /local companion/);
});
