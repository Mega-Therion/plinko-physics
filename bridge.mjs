#!/usr/bin/env node
import http from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { appendFile, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const VERSION = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;
const ROOM_ID = (process.env.SPECTRAL_PLINKO_ROOM || 'main').trim().slice(0, 48) || 'main';
const HOST = (process.env.HOST || '127.0.0.1').trim();
const PORT = Number(process.env.PORT || 8787);
if (!Number.isInteger(PORT) || PORT < 1024 || PORT > 65535) {
  throw new Error('PORT must be an integer between 1024 and 65535.');
}

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(ROOT, 'public');
const NODE_MODULES = path.join(ROOT, 'node_modules');
// Browser builds of the two libraries the board runs on. Serving them from the
// installed packages keeps the lab offline-capable and pins versions through
// package.json instead of a CDN URL.
const VENDOR_FILES = new Map([
  ['/vendor/matter.min.js', path.join(NODE_MODULES, 'matter-js', 'build', 'matter.min.js')],
  ['/vendor/math.js', path.join(NODE_MODULES, 'mathjs', 'lib', 'browser', 'math.js')],
]);
const CONFIG_DIR = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'spectral-plinko-lab');
const TOKEN_PATH = path.join(CONFIG_DIR, 'token');
const DATA_DIR = path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'spectral-plinko-lab');
const EVENT_LOG_PATH = path.join(DATA_DIR, 'events.jsonl');
const MAX_BODY_BYTES = 32 * 1024;
const MAX_QUEUE = 80;
const MAX_HISTORY = 300;
const COMMAND_TTL_MS = 2 * 60 * 1000;
const MAX_EVENTS = 5000;
const PARTICIPANT_TTL_MS = 5 * 60 * 1000;
const PARTICIPANT_ANNOUNCE_MS = 15 * 1000;
const CONTENT_SECURITY_POLICY = "default-src 'self' https://cdnjs.cloudflare.com https://fonts.googleapis.com https://fonts.gstatic.com; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";
const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()'
};

let token = process.env.SPECTRAL_PLINKO_TOKEN?.trim();
if (!token) {
  await mkdir(CONFIG_DIR, { recursive: true, mode: 0o700 });
  try {
    token = (await readFile(TOKEN_PATH, 'utf8')).trim();
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    token = randomBytes(32).toString('base64url');
    await writeFile(TOKEN_PATH, `${token}\n`, { mode: 0o600, flag: 'wx' }).catch(async (writeError) => {
      if (writeError.code !== 'EEXIST') throw writeError;
      token = (await readFile(TOKEN_PATH, 'utf8')).trim();
    });
  }
}
if (token.length < 32) throw new Error('SPECTRAL_PLINKO_TOKEN must contain at least 32 characters.');

await mkdir(DATA_DIR, { recursive: true, mode: 0o700 });
await writeFile(EVENT_LOG_PATH, '', { flag: 'wx', mode: 0o600 }).catch((error) => { if (error.code !== 'EEXIST') throw error; });

async function writeEventLogFile(events) {
  const temporary = `${EVENT_LOG_PATH}.${process.pid}.tmp`;
  const body = events.map((event) => `${JSON.stringify(event)}\n`).join('');
  await writeFile(temporary, body, { mode: 0o600 });
  await rename(temporary, EVENT_LOG_PATH);
}

async function loadEventLog() {
  let contents = '';
  try { contents = await readFile(EVENT_LOG_PATH, 'utf8'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const lines = contents.split('\n').filter((line) => line.trim().length > 0);
  const events = [];
  let rejected = 0;
  for (const line of lines) {
    try {
      const event = JSON.parse(line);
      if (Number.isInteger(event.id) && event.id > 0) events.push(event);
      else rejected += 1;
    } catch { rejected += 1; }
  }
  const retained = events.slice(-MAX_EVENTS);
  if (rejected > 0 || retained.length !== lines.length) {
    // Compact once at boot: drop corrupt lines and bound both disk and memory use.
    await writeEventLogFile(retained);
  }
  return retained;
}

const persistedEvents = await loadEventLog();
let nextEventId = persistedEvents.reduce((max, item) => Math.max(max, item.id), 0) + 1;
const eventLog = persistedEvents;
const participants = new Map();
let nextCommandId = 1;
let stateSnapshot = null;
let stateUpdatedAt = 0;
const commands = [];
const acknowledgements = new Map();
const commandActors = new Map();
let eventWriteQueue = Promise.resolve();
let appendedSinceCompaction = 0;
let compactionQueued = false;

function queueEventWrite(task) {
  // The chain must never stay rejected, or one failed append would silently stop all later writes.
  eventWriteQueue = eventWriteQueue.then(task).catch((error) => {
    console.error(`Event ledger write failed: ${error.message}`);
  });
  return eventWriteQueue;
}

function scheduleEventLogCompaction() {
  appendedSinceCompaction += 1;
  if (compactionQueued || appendedSinceCompaction < MAX_EVENTS) return;
  appendedSinceCompaction = 0;
  compactionQueued = true;
  const retained = eventLog.slice();
  queueEventWrite(() => writeEventLogFile(retained)).finally(() => { compactionQueued = false; });
}

function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store'
  });
  res.end(body);
}

function methodNotAllowed(res, allowed) {
  res.setHeader('allow', allowed.join(', '));
  return sendJson(res, 405, { error: 'Method not allowed.' });
}

function nonNegativeInt(value, fallback = 0) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return fallback;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : fallback;
}

function sameOriginBrowser(req) {
  const host = String(req.headers.host || '').toLowerCase();
  if (host !== `127.0.0.1:${PORT}` && host !== `localhost:${PORT}`) return false;
  const expectedOrigin = `http://${host}`;
  const origin = req.headers.origin;
  if (origin) return origin === expectedOrigin;
  return req.headers['sec-fetch-site'] === 'same-origin';
}

function hasValidBearer(req) {
  const header = String(req.headers.authorization || '');
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) return false;
  const supplied = Buffer.from(match[1]);
  const expected = Buffer.from(token);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function requireBrowser(req, res) {
  if (sameOriginBrowser(req)) return true;
  sendJson(res, 403, { error: 'This route is restricted to the local Spectral Plinko browser tab.' });
  return false;
}

function requireAgent(req, res) {
  if (hasValidBearer(req)) return true;
  sendJson(res, 401, { error: 'Missing or invalid Spectral Plinko bearer token.' });
  return false;
}

function normalizeActor(value) {
  const actor = String(value || 'CLI agent').replace(/[^a-zA-Z0-9 _.-]/g, '').trim().replace(/\s+/g, ' ').slice(0, 40);
  return actor || 'CLI agent';
}

function agentActor(req) {
  return normalizeActor(req.headers['x-agent-name'] || process.env.SPECTRAL_PLINKO_AGENT_NAME || 'CLI agent');
}

function touchParticipant(name) {
  const now = Date.now();
  const actor = normalizeActor(name);
  const previous = participants.get(actor) || { name: actor, firstSeenAt: now, commandCount: 0 };
  previous.lastSeenAt = now;
  participants.set(actor, previous);
  if (!previous.lastAnnouncedAt || now - previous.lastAnnouncedAt >= PARTICIPANT_ANNOUNCE_MS) {
    previous.lastAnnouncedAt = now;
    void recordEvent('participant_seen', actor, { participant: actor });
  }
  return previous;
}

async function recordEvent(type, actor, payload = {}, experimentId = undefined) {
  const event = {
    id: nextEventId++, at: new Date().toISOString(), timestamp: Date.now(),
    room: ROOM_ID, actor: normalizeActor(actor), type: String(type).slice(0, 48),
    experimentId: experimentId === undefined ? (stateSnapshot?.experiment?.id || null) : experimentId,
    payload
  };
  eventLog.push(event);
  if (eventLog.length > MAX_EVENTS) eventLog.splice(0, eventLog.length - MAX_EVENTS);
  await queueEventWrite(() => appendFile(EVENT_LOG_PATH, `${JSON.stringify(event)}\n`, { mode: 0o600 }));
  scheduleEventLogCompaction();
  return event;
}

function activeParticipants() {
  const cutoff = Date.now() - PARTICIPANT_TTL_MS;
  for (const [name, item] of participants) if (item.lastSeenAt < cutoff) participants.delete(name);
  return [...participants.values()].filter((item) => item.lastSeenAt >= cutoff)
    .sort((a, b) => b.lastSeenAt - a.lastSeenAt)
    .map(({ name, firstSeenAt, lastSeenAt, commandCount }) => ({ name, firstSeenAt, lastSeenAt, commandCount }));
}

async function recordStateDiff(previous, next, actor) {
  if (!previous || !next) return;
  const experimentId = next.experiment?.id || previous.experiment?.id || null;
  const before = new Map((previous.disks || []).map((disk) => [String(disk.id), disk]));
  const after = new Map((next.disks || []).map((disk) => [String(disk.id), disk]));
  for (const [id, disk] of after) {
    if (!before.has(id)) await recordEvent('disk_added', actor, {
      disk: { id: disk.id, name: disk.name, spectrum: disk.spectrum, maxTier: disk.maxTier, domain: disk.domain }
    }, experimentId);
  }
  const removed = [...before.keys()].filter((id) => !after.has(id));
  if (removed.length) await recordEvent(removed.length === before.size && after.size === 0 ? 'board_cleared' : 'disk_removed', actor, { diskIds: removed.map(Number) }, experimentId);
  if (previous.paused !== next.paused) await recordEvent(next.paused ? 'simulation_paused' : 'simulation_resumed', actor, {}, experimentId);
  if (previous.gravityPercent !== next.gravityPercent) await recordEvent('gravity_changed', actor, { from: previous.gravityPercent, to: next.gravityPercent }, experimentId);
  const oldExperiment = previous.experiment || null;
  const newExperiment = next.experiment || null;
  if (newExperiment && newExperiment.id !== oldExperiment?.id && newExperiment.status === 'active') {
    await recordEvent('experiment_started', actor, { experiment: newExperiment }, newExperiment.id);
  } else if (newExperiment && newExperiment.id === oldExperiment?.id && newExperiment.status === 'completed' && oldExperiment.status !== 'completed') {
    await recordEvent('experiment_completed', actor, { experiment: newExperiment }, newExperiment.id);
  }
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error('Request body is too large.'), { status: 413 });
    chunks.push(chunk);
  }
  if (size === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw Object.assign(new Error('Request body must be valid JSON.'), { status: 400 });
  }
}

function validateAgentCommand(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Command must be a JSON object.';
  if (body.type === 'text') {
    if (typeof body.text !== 'string' || body.text.trim().length < 1 || body.text.length > 1000) return 'Text commands must contain 1–1000 characters.';
    return null;
  }
  if (body.type !== 'action') return 'Command type must be text or action.';
  const { action } = body;
  if (!['drop', 'drop_many', 'pause', 'resume', 'clear', 'set_gravity', 'start_experiment', 'stop_experiment'].includes(action)) return 'Unsupported board action.';
  if (action === 'drop') {
    const spec = body.spec;
    if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return 'drop requires a spec object.';
    if (typeof spec.name !== 'string' || spec.name.trim().length < 1 || spec.name.length > 80) return 'Disk name must contain 1–80 characters.';
    if (typeof spec.spectrum !== 'number' || !Number.isFinite(spec.spectrum) || spec.spectrum < 0 || spec.spectrum > 1) return 'spectrum must be a number between 0 and 1.';
    if (spec.maxTier !== undefined && (!Number.isInteger(spec.maxTier) || spec.maxTier < 1 || spec.maxTier > 11)) return 'maxTier must be an integer from 1 to 11.';
  }
  if (action === 'drop_many') {
    if (!Array.isArray(body.specs) || body.specs.length < 1 || body.specs.length > 20) return 'drop_many requires 1–20 disk specs.';
    for (const spec of body.specs) {
      if (!spec || typeof spec.name !== 'string' || !spec.name.trim() || spec.name.length > 80 || typeof spec.spectrum !== 'number' || !Number.isFinite(spec.spectrum) || spec.spectrum < 0 || spec.spectrum > 1) return 'Each disk requires a name and spectrum between 0 and 1.';
      if (spec.maxTier !== undefined && (!Number.isInteger(spec.maxTier) || spec.maxTier < 1 || spec.maxTier > 11)) return 'Each maxTier must be an integer from 1 to 11.';
    }
  }
  if (action === 'set_gravity' && (!Number.isFinite(body.percent) || body.percent < 25 || body.percent > 200)) return 'Gravity must be between 25 and 200 percent.';
  if (action === 'start_experiment') {
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 100) return 'Experiment name must contain 1–100 characters.';
    if (!Number.isInteger(body.seed) || body.seed < 0 || body.seed > 4294967295) return 'Experiment seed must be an unsigned 32-bit integer.';
  }
  return null;
}

function activeBoard() {
  return stateUpdatedAt > 0 && Date.now() - stateUpdatedAt < 3500;
}

function trimHistory() {
  const cutoff = Date.now() - COMMAND_TTL_MS;
  while (commands.length && (commands.length > MAX_HISTORY || commands[0].createdAt < cutoff)) {
    const expired = commands.shift();
    commandActors.delete(expired.id);
  }
  while (acknowledgements.size > MAX_HISTORY) acknowledgements.delete(acknowledgements.keys().next().value);
}

function enqueue(body) {
  trimHistory();
  const item = { id: nextCommandId++, ...body, createdAt: Date.now() };
  commands.push(item);
  if (commands.length > MAX_QUEUE) commands.shift();
  return item;
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8'
};

const API_METHODS = new Map([
  ['/api/health', ['GET']],
  ['/api/team', ['GET']],
  ['/api/commands', ['GET']],
  ['/api/state', ['GET', 'POST']],
  ['/api/ack', ['POST']],
  ['/api/command', ['POST']],
  ['/api/participants', ['GET']],
  ['/api/events', ['GET']]
]);

async function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return methodNotAllowed(res, ['GET', 'HEAD']);
  const vendorTarget = VENDOR_FILES.get(pathname);
  if (vendorTarget) {
    try {
      const data = await readFile(vendorTarget);
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        'content-type': 'text/javascript; charset=utf-8',
        'content-length': data.length,
        'cache-control': 'public, max-age=86400'
      });
      if (req.method === 'HEAD') res.end(); else res.end(data);
      return;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      // Fall through to the repository's mirrored asset when the package is not installed.
    }
  }
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch { return sendJson(res, 400, { error: 'Malformed URL path.' }); }
  if (decoded.includes('\0')) return sendJson(res, 400, { error: 'Malformed URL path.' });
  const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const target = path.resolve(PUBLIC_DIR, relative);
  if (target === PUBLIC_DIR || !target.startsWith(`${PUBLIC_DIR}${path.sep}`)) return sendJson(res, 403, { error: 'Path not allowed.' });
  let info;
  try { info = await stat(target); }
  catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return sendJson(res, 404, { error: 'Not found.' });
    throw error;
  }
  if (!info.isFile()) return sendJson(res, 404, { error: 'Not found.' });
  const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
  const headers = {
    ...SECURITY_HEADERS,
    'content-type': MIME[path.extname(target).toLowerCase()] || 'application/octet-stream',
    'cache-control': 'no-cache',
    etag,
    'last-modified': info.mtime.toUTCString(),
    'content-security-policy': CONTENT_SECURITY_POLICY
  };
  const ifNoneMatch = String(req.headers['if-none-match'] || '');
  const matches = ifNoneMatch === '*' || ifNoneMatch.split(',').some((value) => value.trim() === etag);
  if (matches) { res.writeHead(304, headers); return res.end(); }
  if (req.method === 'HEAD') { headers['content-length'] = info.size; res.writeHead(200, headers); return res.end(); }
  const data = await readFile(target);
  headers['content-length'] = data.length;
  res.writeHead(200, headers);
  res.end(data);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || `${HOST}:${PORT}`}`);
    if (url.pathname.startsWith('/api/')) {
      if (url.pathname === '/api/health' && req.method === 'GET') {
        if (!requireBrowser(req, res)) return;
        return sendJson(res, 200, { ok: true, version: VERSION, room: ROOM_ID, browserConnected: activeBoard(), updatedAt: stateUpdatedAt || null });
      }
      if (url.pathname === '/api/team' && req.method === 'GET') {
        if (!requireBrowser(req, res)) return;
        return sendJson(res, 200, { room: ROOM_ID, participants: activeParticipants(), experiment: stateSnapshot?.experiment || null, boardConnected: activeBoard() });
      }
      if (url.pathname === '/api/commands' && req.method === 'GET') {
        if (!requireBrowser(req, res)) return;
        trimHistory();
        if (url.searchParams.get('latest') === '1') { const pendingCursor = commands.length ? Math.max(0, commands[0].id - 1) : nextCommandId - 1; return sendJson(res, 200, { latestId: pendingCursor, commands: [] }); }
        const after = nonNegativeInt(url.searchParams.get('after'), 0);
        return sendJson(res, 200, { latestId: nextCommandId - 1, commands: commands.filter((item) => item.id > after) });
      }
      if (url.pathname === '/api/state' && req.method === 'POST') {
        if (!requireBrowser(req, res)) return;
        const body = await readJson(req);
        if (!body || typeof body !== 'object' || !Array.isArray(body.disks) || body.disks.length > 100) return sendJson(res, 400, { error: 'Invalid simulation state payload.' });
        const previous = stateSnapshot;
        stateSnapshot = body;
        stateUpdatedAt = Date.now();
        await recordStateDiff(previous, stateSnapshot, 'Board operator');
        return sendJson(res, 200, { ok: true, updatedAt: stateUpdatedAt });
      }
      if (url.pathname === '/api/ack' && req.method === 'POST') {
        if (!requireBrowser(req, res)) return;
        const body = await readJson(req);
        if (!Number.isInteger(body.id) || body.id < 1 || !['ok', 'error'].includes(body.status)) return sendJson(res, 400, { error: 'Acknowledgement requires id and status.' });
        const result = typeof body.result === 'string' ? body.result.slice(0, 2000) : '';
        const previous = stateSnapshot;
        if (body.state && typeof body.state === 'object' && Array.isArray(body.state.disks)) {
          stateSnapshot = body.state;
          stateUpdatedAt = Date.now();
        }
        const acknowledgement = { id: body.id, status: body.status, result, acknowledgedAt: Date.now() };
        acknowledgements.set(body.id, acknowledgement);
        const queued = commands.find((item) => item.id === body.id);
        const actor = queued?.actor || commandActors.get(body.id) || 'CLI agent';
        await recordStateDiff(previous, stateSnapshot, actor);
        await recordEvent('command_executed', actor, { commandId: body.id, commandType: queued?.type || 'unknown', action: queued?.action || null, status: body.status, result }, stateSnapshot?.experiment?.id || null);
        const pendingIndex = commands.findIndex((item) => item.id === body.id);
        if (pendingIndex >= 0) commands.splice(pendingIndex, 1);
        commandActors.delete(body.id);
        trimHistory();
        return sendJson(res, 200, { ok: true });
      }
      if (url.pathname === '/api/command' && req.method === 'POST') {
        if (!requireAgent(req, res)) return;
        if (!activeBoard()) return sendJson(res, 409, { error: 'No active board tab. Open http://127.0.0.1:8787 first.' });
        const body = await readJson(req);
        const validationError = validateAgentCommand(body);
        if (validationError) return sendJson(res, 400, { error: validationError });
        trimHistory();
        if (commands.length >= MAX_QUEUE) return sendJson(res, 429, { error: 'Command queue is full; try again shortly.' });
        const actor = normalizeActor(body.actor || agentActor(req));
        const item = enqueue({ ...body, actor });
        commandActors.set(item.id, actor);
        const participant = touchParticipant(actor);
        participant.commandCount += 1;
        await recordEvent('command_queued', actor, { commandId: item.id, commandType: item.type, action: item.action || null, text: item.text || null, specs: item.specs || (item.spec ? [item.spec] : null), name: item.name || null, seed: item.seed ?? null });
        return sendJson(res, 202, { id: item.id, status: 'queued', actor, room: ROOM_ID });
      }
      if (url.pathname === '/api/state' && req.method === 'GET') {
        if (!requireAgent(req, res)) return;
        const actor = touchParticipant(agentActor(req));
        return sendJson(res, 200, { connected: activeBoard(), room: ROOM_ID, actor: actor.name, participants: activeParticipants(), updatedAt: stateUpdatedAt || null, state: stateSnapshot });
      }
      if (url.pathname === '/api/participants' && req.method === 'GET') {
        if (!requireAgent(req, res)) return;
        const actor = touchParticipant(agentActor(req));
        return sendJson(res, 200, { room: ROOM_ID, actor: actor.name, participants: activeParticipants() });
      }
      if (url.pathname === '/api/events' && req.method === 'GET') {
        if (!requireAgent(req, res)) return;
        touchParticipant(agentActor(req));
        const after = nonNegativeInt(url.searchParams.get('after'), 0);
        const limit = Math.min(200, Math.max(1, nonNegativeInt(url.searchParams.get('limit'), 100)));
        const events = eventLog.filter((item) => item.id > after).slice(0, limit);
        return sendJson(res, 200, { room: ROOM_ID, events, nextCursor: events.length ? events[events.length - 1].id : after, oldestId: eventLog[0]?.id ?? null, latestId: nextEventId - 1, retained: eventLog.length });
      }
      const ackMatch = /^\/api\/command\/(\d+)$/.exec(url.pathname);
      if (ackMatch) {
        if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
        if (!requireAgent(req, res)) return;
        const id = Number(ackMatch[1]);
        const acknowledgement = acknowledgements.get(id);
        return sendJson(res, acknowledgement ? 200 : 202, acknowledgement || { id, status: 'pending' });
      }
      const allowedMethods = API_METHODS.get(url.pathname);
      if (allowedMethods) return methodNotAllowed(res, allowedMethods);
      return sendJson(res, 404, { error: 'Unknown API route.' });
    }
    return await serveStatic(req, res, url.pathname);
  } catch (error) {
    const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600 ? error.status : 500;
    if (status >= 500) console.error(`${req.method} ${req.url} failed: ${error.stack || error.message}`);
    if (!res.headersSent) sendJson(res, status, { error: status >= 500 ? 'Internal server error.' : (error.message || 'Request failed.') });
    else res.destroy();
  }
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') console.error(`Port ${PORT} is already in use. Stop the other process or set PORT to a free port.`);
  else if (error.code === 'EACCES') console.error(`Port ${PORT} cannot be bound: permission denied.`);
  else console.error(`Server error: ${error.message}`);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.error(`Spectral Plinko local companion ${VERSION}`);
  console.error(`Board: http://${HOST}:${PORT}`);
  console.error(`MCP token file: ${TOKEN_PATH}`);
  console.error(`Event ledger: ${EVENT_LOG_PATH} (retains ${MAX_EVENTS} events)`);
  console.error(`Bound to ${HOST}:${PORT}. Do not expose this process to the LAN or internet.`);
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.error(`Received ${signal}; closing the local companion.`);
  server.close(() => process.exit(0));
  setTimeout(() => {
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    process.exit(1);
  }, 3000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => { console.error('Unhandled promise rejection:', reason); });
process.on('uncaughtException', (error) => { console.error('Uncaught exception:', error); shutdown('uncaughtException'); });
