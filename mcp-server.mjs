#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const VERSION = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;

function resolveBaseUrl(raw) {
  const value = String(raw || 'http://127.0.0.1:8787').replace(/\/+$/, '');
  let url;
  try { url = new URL(value); }
  catch { throw new Error(`SPECTRAL_PLINKO_URL is not a valid URL: ${value}`); }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('SPECTRAL_PLINKO_URL must use http or https.');
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host !== '127.0.0.1' && host !== '::1' && host !== 'localhost') {
    throw new Error('SPECTRAL_PLINKO_URL must point at the local companion (127.0.0.1, ::1, or localhost). The bearer token is a local credential and must never be sent to a remote host.');
  }
  return value;
}

let BASE_URL;
try { BASE_URL = resolveBaseUrl(process.env.SPECTRAL_PLINKO_URL); }
catch (error) { console.error(error.message); process.exit(1); }
let agentName = String(process.env.SPECTRAL_PLINKO_AGENT_NAME || 'CLI agent').replace(/[^a-zA-Z0-9 _.-]/g, '').trim().slice(0, 40) || 'CLI agent';
const CONFIG_DIR = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'spectral-plinko-lab');
const TOKEN_PATH = path.join(CONFIG_DIR, 'token');

async function readToken() {
  const fromEnv = process.env.SPECTRAL_PLINKO_TOKEN?.trim();
  if (fromEnv) return fromEnv;
  try {
    const value = (await readFile(TOKEN_PATH, 'utf8')).trim();
    if (value.length < 32) throw new Error('Token file is invalid. Restart the local companion to regenerate it.');
    return value;
  } catch (error) {
    throw new Error(`Cannot read ${TOKEN_PATH}. Start the local companion once before launching its MCP server. ${error.message}`, { cause: error });
  }
}

let tokenPromise;
async function api(route, options = {}) {
  tokenPromise ||= readToken();
  const token = await tokenPromise;
  const response = await fetch(`${BASE_URL}${route}`, {
    ...options,
    redirect: 'error',
    headers: {
      authorization: `Bearer ${token}`,
      'x-agent-name': agentName,
      ...(options.body ? { 'content-type': 'application/json' } : {}),
      ...options.headers
    },
    signal: AbortSignal.timeout(5000)
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Local bridge returned HTTP ${response.status}.`);
  return body;
}

async function waitForCommand(id, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const result = await api(`/api/command/${id}`);
    if (result.status === 'ok') return result.result || `Command ${id} executed.`;
    if (result.status === 'error') throw new Error(result.result || `Command ${id} failed.`);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Command ${id} was queued but not acknowledged. Confirm the local board tab is open and active.`);
}

async function sendCommand(payload) {
  const accepted = await api('/api/command', { method: 'POST', body: JSON.stringify(payload) });
  return waitForCommand(accepted.id);
}

function createServer() {
  const server = new McpServer({ name: 'spectral-plinko-lab', version: VERSION });

  server.registerTool('plinko_get_state', {
    description: 'Read current Plinko simulation state, disk positions, velocities, trajectory trails, pause state, and gravity. Requires the local board page to be open.',
    inputSchema: z.object({})
  }, async () => {
    try {
      const result = await api('/api/state');
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      return { content: [{ type: 'text', text: error.message }], isError: true };
    }
  });

  server.registerTool('plinko_identify_agent', {
    description: 'Set this MCP connection’s display name in the shared Plinko room. Use one distinct name per agent, such as Safa, Muse, OmegA, or Chyren.',
    inputSchema: z.object({ name: z.string().min(1).max(40) })
  }, async ({ name }) => {
    const clean = String(name).replace(/[^a-zA-Z0-9 _.-]/g, '').trim().slice(0, 40);
    if (!clean) return { content: [{ type: 'text', text: 'Agent name must contain at least one supported character.' }], isError: true };
    agentName = clean;
    try {
      const result = await api('/api/participants');
      return { content: [{ type: 'text', text: `Identified as ${agentName} in room ${result.room}. Active collaborators: ${(result.participants || []).map((item) => item.name).join(', ') || 'none yet'}.` }] };
    } catch (error) {
      return { content: [{ type: 'text', text: error.message }], isError: true };
    }
  });

  server.registerTool('plinko_get_participants', {
    description: 'List agents that have recently interacted with the shared Plinko room, including their recent command counts.',
    inputSchema: z.object({})
  }, async () => {
    try {
      const result = await api('/api/participants');
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      return { content: [{ type: 'text', text: error.message }], isError: true };
    }
  });

  server.registerTool('plinko_get_events', {
    description: 'Read the append-only shared room event ledger. Use afterId to continue from a prior nextCursor; events identify the acting agent and include board actions, experiment lifecycle, and state changes.',
    inputSchema: z.object({ afterId: z.number().int().min(0).optional(), limit: z.number().int().min(1).max(200).optional() })
  }, async ({ afterId = 0, limit = 100 }) => {
    try {
      const result = await api(`/api/events?after=${encodeURIComponent(afterId)}&limit=${encodeURIComponent(limit)}`);
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      return { content: [{ type: 'text', text: error.message }], isError: true };
    }
  });

  server.registerTool('plinko_start_experiment', {
    description: 'Start a named experiment with a reproducible unsigned 32-bit seed. During the experiment, random disk placement and drop jitter use a seeded generator. This reproduces setup randomness, not bit-identical trajectories across different browsers or hardware.',
    inputSchema: z.object({ name: z.string().min(1).max(100), seed: z.number().int().min(0).max(4294967295) })
  }, async ({ name, seed }) => {
    try {
      const result = await sendCommand({ type: 'action', action: 'start_experiment', name, seed });
      return { content: [{ type: 'text', text: result }] };
    } catch (error) {
      return { content: [{ type: 'text', text: error.message }], isError: true };
    }
  });

  server.registerTool('plinko_stop_experiment', {
    description: 'Mark the active experiment complete and retain its identifier, seed, timing, and random draw count in the shared board state and event ledger.',
    inputSchema: z.object({})
  }, async () => {
    try {
      const result = await sendCommand({ type: 'action', action: 'stop_experiment' });
      return { content: [{ type: 'text', text: result }] };
    } catch (error) {
      return { content: [{ type: 'text', text: error.message }], isError: true };
    }
  });

  server.registerTool('plinko_export_experiment', {
    description: 'Export the current or most recently completed experiment as JSON with its setup metadata, current disk state, and matching retained event history.',
    inputSchema: z.object({ afterId: z.number().int().min(0).optional() })
  }, async ({ afterId = 0 }) => {
    try {
      const [stateResult, eventResult] = await Promise.all([api('/api/state'), api(`/api/events?after=${encodeURIComponent(afterId)}&limit=200`)]);
      const experiment = stateResult.state?.experiment || null;
      const events = (eventResult.events || []).filter((event) => !experiment?.id || event.experimentId === experiment.id || ['experiment_started', 'experiment_completed'].includes(event.type));
      const output = { exportedAt: new Date().toISOString(), room: stateResult.room, experiment, currentBoardState: stateResult.state, events, nextCursor: eventResult.nextCursor };
      return { content: [{ type: 'text', text: JSON.stringify(output, null, 2) }] };
    } catch (error) {
      return { content: [{ type: 'text', text: error.message }], isError: true };
    }
  });

  server.registerTool('plinko_command', {
    description: 'Send a natural-language command to the board, such as “drop Einstein”, “pause”, “resume”, or “clear”.',
    inputSchema: z.object({ prompt: z.string().min(1).max(1000) })
  }, async ({ prompt }) => {
    try {
      const result = await sendCommand({ type: 'text', text: prompt });
      return { content: [{ type: 'text', text: result }] };
    } catch (error) {
      return { content: [{ type: 'text', text: error.message }], isError: true };
    }
  });

  server.registerTool('plinko_drop_disk', {
    description: 'Drop one named disk at a spectral coordinate. spectrum is normalized from 0 to 1; maxTier is an optional conceptual stopping row from 1 to 11.',
    inputSchema: z.object({
      name: z.string().min(1).max(80),
      spectrum: z.number().min(0).max(1),
      maxTier: z.number().int().min(1).max(11).optional(),
      domain: z.string().max(40).optional()
    })
  }, async ({ name, spectrum, maxTier, domain }) => {
    try {
      const spec = { name, spectrum, ...(maxTier === undefined ? {} : { maxTier }), ...(domain ? { domain } : {}) };
      const result = await sendCommand({ type: 'action', action: 'drop', spec });
      return { content: [{ type: 'text', text: result }] };
    } catch (error) {
      return { content: [{ type: 'text', text: error.message }], isError: true };
    }
  });

  server.registerTool('plinko_drop_batch', {
    description: 'Drop 1–20 named disks in one board update. Each disk needs a name and normalized spectrum coordinate from 0 to 1.',
    inputSchema: z.object({
      disks: z.array(z.object({
        name: z.string().min(1).max(80),
        spectrum: z.number().min(0).max(1),
        maxTier: z.number().int().min(1).max(11).optional(),
        domain: z.string().max(40).optional()
      })).min(1).max(20)
    })
  }, async ({ disks }) => {
    try {
      const result = await sendCommand({ type: 'action', action: 'drop_many', specs: disks });
      return { content: [{ type: 'text', text: result }] };
    } catch (error) {
      return { content: [{ type: 'text', text: error.message }], isError: true };
    }
  });

  server.registerTool('plinko_set_gravity', {
    description: 'Set gravity to 25–200 percent of the board baseline.',
    inputSchema: z.object({ percent: z.number().min(25).max(200) })
  }, async ({ percent }) => {
    try {
      const result = await sendCommand({ type: 'action', action: 'set_gravity', percent });
      return { content: [{ type: 'text', text: result }] };
    } catch (error) {
      return { content: [{ type: 'text', text: error.message }], isError: true };
    }
  });

  for (const [toolName, action, description] of [
    ['plinko_pause', 'pause', 'Pause the live simulation.'],
    ['plinko_resume', 'resume', 'Resume the live simulation.'],
    ['plinko_clear', 'clear', 'Remove all disks and particle effects from the board.']
  ]) {
    server.registerTool(toolName, { description, inputSchema: z.object({}) }, async () => {
      try {
        const result = await sendCommand({ type: 'action', action });
        return { content: [{ type: 'text', text: result }] };
      } catch (error) {
        return { content: [{ type: 'text', text: error.message }], isError: true };
      }
    });
  }

  return server;
}

void serveStdio(createServer);
console.error('Spectral Plinko MCP server connected over stdio.');
