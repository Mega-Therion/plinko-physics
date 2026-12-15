import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const served = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

test('math, physics, and fusion stay in one scene', () => {
  assert.equal(served, html);
  assert.match(html, /id="physicsBoxes" class="box-grid" data-catalog="physics"/);
  assert.match(html, /id="mathBoxes" class="box-grid" data-catalog="math"/);
  assert.match(html, /id="fusionMap" class="fusion-list" data-catalog="fusion"/);
  assert.equal(html.includes('physicsBoxes" class="box-grid" hidden'), false);
  assert.equal(html.includes('mathBoxes" class="box-grid" hidden'), false);
  assert.equal(html.includes(".hidden=name!=="), false);
  assert.match(html, /Filters sit underneath the one combined view/);
  assert.match(html, /id="combinedCatalog"/);
  assert.match(html, /lens-focus/);
  assert.equal(html.includes("state.activeLayer==='fusion'"), false);
});
