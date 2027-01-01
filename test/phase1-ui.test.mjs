import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');

test('the persistent simulation status bar renders the required count format and visible legend', () => {
  assert.match(html, /aria-label="Simulation status"/);
  assert.match(html, /SIMULATION — 0 active · 0 settled · 0 archived/);
  for (const label of ['Active', 'Settled', 'Archived']) assert.match(html, new RegExp(`>${label}<`), label);
  assert.match(html, /aria-label="Path state legend"/);
  assert.match(html, /formatSimulationCounts\(counts\)/);
  assert.match(html, /pathCounts\(disks\)/);
});

test('archived paths have explicit visibility controls and a read-only badge', () => {
  assert.match(html, /Show archived paths/);
  assert.match(html, /Hide archived/);
  assert.match(html, /ARCHIVED · VIEW ONLY/);
  assert.match(html, /stroke-dasharray|setLineDash\(archived\?\[6,5\]:\[\]\)/);
  assert.match(html, /d\.archived&&!state\.showArchived/);
  assert.match(html, /archived-path-button/);
  assert.match(html, /filter\(d=>!d\.archived\)/);
  assert.match(html, /d\.settled&&!d\.archived/);
  assert.equal(html.includes('Unarchive'), false);
  assert.equal(html.includes('Replay as current'), false);
});

test('the workshop tools are collapsible and custom composition is separated', () => {
  assert.match(html, /id="toggleWorkshop"/);
  assert.match(html, /aria-label="Toggle workshop tools"/);
  assert.match(html, /aria-expanded="true"/);
  assert.match(html, /aria-controls="theoryBridge"/);
  assert.match(html, /Advanced tools/);
  assert.match(html, /Custom composer/);
  assert.match(html, /setWorkshopOpen\(!state\.workshopOpen\)/);
});

test('the inspector exposes accessible Path, Data, and Outcome tabs', () => {
  for (const tab of ['Path', 'Data', 'Outcome']) assert.match(html, new RegExp(`data-tab="${tab.toLowerCase()}"[^>]*>${tab}<`), tab);
  assert.match(html, /role="tablist"/);
  assert.match(html, /role="tabpanel"/);
  assert.match(html, /ArrowRight/);
  assert.match(html, /ArrowLeft/);
  assert.match(html, /Not recorded/);
});

test('first-run guidance, outcome scope, and the Einstein R02 lesson are present', () => {
  assert.match(html, /A disk moves across the board using the selected physics engine/);
  assert.match(html, /Meet the board',text:'[^']*The existing gate decides where the disk stops when the math and physics agree with the data\. A fresh drop shows one recorded run; it does not count as a complete theory\.'/);
  assert.match(html, /Skip/);
  assert.match(html, /Got it/);
  assert.match(html, /Drop outcome/);
  assert.match(html, /What this means/);
  assert.match(html, /One drop does not count as a complete theory\./);
  assert.match(html, /Einstein — read one fresh drop/);
  assert.match(html, /Open the fresh-drop row R02/);
  assert.match(html, /R07-vs-R02 reconciliation/);
  assert.equal(html.includes('substitute R07 silently'), false);
});

test('Matter.js is the selected standard game physics engine and custom bounce ownership is removed', () => {
  assert.match(html, /<script src="\.\/vendor\/matter\.min\.js"><\/script>/);
  assert.doesNotMatch(html, /cdnjs\.cloudflare\.com\/ajax\/libs\/matter-js/);
  assert.match(html, /Engine\.update\(state\.engine/);
  assert.match(html, /Matter\.js 0\.20\.0 handles motion and bounce/);
  assert.equal(html.includes('inwardBias'), false);
  assert.equal(html.includes('bounceKick'), false);
  assert.equal(html.includes('travelQueue'), false);
});
