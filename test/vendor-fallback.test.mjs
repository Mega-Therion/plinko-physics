import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOKEN = 'vendor-fallback-test-token-0123456789abcdef0123456789';
const MIRROR_SENTINEL = '/* mirrored Matter.js stand-in used by the fallback test */\n';
const HEALTH_HEADERS = { 'sec-fetch-site': 'same-origin' };

async function unusedPort() {
  const server = net.createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const value = server.address().port;
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return value;
}

async function startBridge(cwd, home, port) {
  const handle = spawn(process.execPath, [path.join(cwd, 'bridge.mjs')], {
    cwd,
    env: {
      ...process.env,
      PORT: String(port),
      SPECTRAL_PLINKO_TOKEN: TOKEN,
      XDG_CONFIG_HOME: path.join(home, 'config'),
      XDG_DATA_HOME: path.join(home, 'data'),
      SPECTRAL_PLINKO_ROOM: 'vendor-fallback-room'
    },
    stdio: 'ignore'
  });
  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${base}/api/health`, { headers: HEALTH_HEADERS });
      if (response.ok) return { handle, base };
    } catch { /* server is still starting */ }
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  handle.kill('SIGTERM');
  throw new Error('Local companion did not start for the vendor fallback test.');
}

let repoBridge;
let repoHome;
let base;

before(async () => {
  const port = await unusedPort();
  repoHome = await mkdtemp(path.join(os.tmpdir(), 'spectral-plinko-vendor-'));
  ({ handle: repoBridge, base } = await startBridge(ROOT, repoHome, port));
});

after(async () => {
  if (repoBridge && !repoBridge.killed) repoBridge.kill('SIGTERM');
  if (repoHome) await rm(repoHome, { recursive: true, force: true });
});

test('the installed Matter.js build is served from /vendor/ instead of a CDN', async () => {
  const response = await fetch(`${base}/vendor/matter.min.js`);
  const body = await response.text();
  const mirror = await readFile(path.join(ROOT, 'public', 'vendor', 'matter.min.js'), 'utf8');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.match(response.headers.get('cache-control'), /max-age=86400/);
  assert.equal(body, mirror);
  assert.match(body, /matter-js 0\.20\.0/);
  assert.match(body, /License MIT/);
});

test('the installed math.js build is served from /vendor/ with its package bytes', async () => {
  const response = await fetch(`${base}/vendor/math.js`);
  const body = await response.text();
  const installed = await readFile(path.join(ROOT, 'node_modules', 'mathjs', 'lib', 'browser', 'math.js'), 'utf8');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal(body, installed);
  assert.ok(body.length > 100000, 'math.js browser build should be a full bundle');
});

test('the board entrypoint requests both vendor files from the same origin', async () => {
  const response = await fetch(`${base}/`);
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /<script src="\.\/vendor\/matter\.min\.js"><\/script>/);
  assert.match(html, /<script src="\.\/vendor\/math\.js"><\/script>/);
  assert.doesNotMatch(html, /cdnjs\.cloudflare\.com|unpkg\.com|jsdelivr/);
});

test('a missing package build falls back to the mirrored Matter.js file under public/', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'spectral-plinko-nomods-'));
  const tempHome = await mkdtemp(path.join(os.tmpdir(), 'spectral-plinko-nomods-home-'));
  let fallbackBridge;
  try {
    await copyFile(path.join(ROOT, 'bridge.mjs'), path.join(tempRoot, 'bridge.mjs'));
    // The bridge single-sources its version from the adjacent manifest.
    await copyFile(path.join(ROOT, 'package.json'), path.join(tempRoot, 'package.json'));
    await mkdir(path.join(tempRoot, 'public', 'vendor'), { recursive: true });
    await writeFile(path.join(tempRoot, 'public', 'vendor', 'matter.min.js'), MIRROR_SENTINEL);
    const port = await unusedPort();
    const started = await startBridge(tempRoot, tempHome, port);
    fallbackBridge = started.handle;

    const mirrored = await fetch(`${started.base}/vendor/matter.min.js`);
    assert.equal(mirrored.status, 200);
    assert.equal(mirrored.headers.get('content-type'), 'text/javascript; charset=utf-8');
    assert.equal(await mirrored.text(), MIRROR_SENTINEL);

    // math.js has no mirrored copy, so without the package the route is a 404
    // rather than a silently different file.
    const missingMath = await fetch(`${started.base}/vendor/math.js`);
    assert.equal(missingMath.status, 404);
  } finally {
    if (fallbackBridge && !fallbackBridge.killed) fallbackBridge.kill('SIGTERM');
    await rm(tempRoot, { recursive: true, force: true });
    await rm(tempHome, { recursive: true, force: true });
  }
});
