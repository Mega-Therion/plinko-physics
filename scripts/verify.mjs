#!/usr/bin/env node
// Static release checks that run without a network or a browser.
// CI runs this before the test suite; `npm run verify` does the same locally.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const failures = [];

function check(condition, message) {
  if (condition) {
    console.log(`ok - ${message}`);
  } else {
    failures.push(message);
    console.error(`not ok - ${message}`);
  }
}

function collectModules(directory) {
  const found = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) found.push(...collectModules(full));
    else if (entry.isFile() && entry.name.endsWith('.mjs')) found.push(full);
  }
  return found;
}

const modules = [
  path.join(ROOT, 'bridge.mjs'),
  path.join(ROOT, 'mcp-server.mjs'),
  ...collectModules(path.join(ROOT, 'scripts')),
  ...collectModules(path.join(ROOT, 'public'))
];

for (const file of modules) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  check(result.status === 0, `syntax: ${path.relative(ROOT, file)}${result.status === 0 ? '' : `\n${result.stderr.trim()}`}`);
}

function sameBytes(a, b, message) {
  try {
    check(readFileSync(path.join(ROOT, a)).equals(readFileSync(path.join(ROOT, b))), message);
  } catch (error) {
    check(false, `${message} (${error.message})`);
  }
}

sameBytes('index.html', 'public/index.html', 'mirror: index.html === public/index.html');
sameBytes('vendor/matter.min.js', 'public/vendor/matter.min.js', 'mirror: Matter.js build');
sameBytes('vendor/matter-js.LICENSE.txt', 'public/vendor/matter-js.LICENSE.txt', 'mirror: Matter.js license');
sameBytes('vendor/math.js', 'public/vendor/math.js', 'mirror: math.js build');
sameBytes('vendor/math-js.LICENSE.txt', 'public/vendor/math-js.LICENSE.txt', 'mirror: math.js license');

const installedMathjs = path.join(ROOT, 'node_modules/mathjs/lib/browser/math.js');
if (existsSync(installedMathjs)) {
  sameBytes('vendor/math.js', 'node_modules/mathjs/lib/browser/math.js', 'vendor: math.js mirror === installed mathjs browser build');
}

const manifest = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
check(typeof manifest.version === 'string' && /^\d+\.\d+\.\d+$/.test(manifest.version), `version: package.json is ${manifest.version}`);
check(Number.parseInt(manifest.engines?.node?.replace(/[^0-9]/g, '') || '0', 10) >= 20, 'engines: Node.js >= 20');
check(statSync(path.join(ROOT, 'package-lock.json')).isFile(), 'lockfile: package-lock.json is committed');

if (failures.length) {
  console.error(`\n${failures.length} check(s) failed.`);
  process.exit(1);
}
console.log(`\nAll ${modules.length + 6} checks passed.`);
