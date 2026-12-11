#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const config = {
  mcpServers: {
    'spectral-plinko': {
      command: process.execPath,
      args: [path.join(projectRoot, 'mcp-server.mjs')],
      env: { SPECTRAL_PLINKO_AGENT_NAME: process.env.SPECTRAL_PLINKO_AGENT_NAME || 'Plinko Agent' }
    }
  }
};
process.stdout.write(`${JSON.stringify(config, null, 2)}\n`);
