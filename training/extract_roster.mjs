// extract_roster.mjs — provenance script for roster386.json.
// Reads the production Plinko chat-matrix export and emits the canonical disc
// roster verbatim: founding THINKERS + wider MORE roster, in production order.
//
// Usage: node extract_roster.mjs <path-to-chat-matrix.html> <output.json>
// Reference source: Mega-Therion/plinko-physics @ d8bd483, public/chat-matrix.html
// (approved 385-disc build, BLK-3543/BLK-3561, live in production since 2026-12-19).
import fs from 'fs';

const [,, srcPath, outPath] = process.argv;
if (!srcPath || !outPath) {
  console.error('usage: node extract_roster.mjs <chat-matrix.html> <output.json>');
  process.exit(2);
}
const s = fs.readFileSync(srcPath, 'utf8');

function grab(varName) {
  const start = s.indexOf('var ' + varName + ' = [');
  if (start < 0) throw new Error('missing ' + varName);
  const arrStart = s.indexOf('[', start);
  let depth = 0, i = arrStart, inStr = false, esc = false;
  for (; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') { inStr = true; continue; }
    if (c === '[') depth++;
    else if (c === ']') { depth--; if (depth === 0) break; }
  }
  return eval(s.slice(arrStart, i + 1));
}

const thinkers = grab('THINKERS');
const more = grab('MORE');
const roster = [];
for (const t of thinkers) {
  roster.push({ name: t.name, field: t.field, p: t.p, origin: 'founding' });
}
for (const m of more) {
  roster.push({ name: m[0], field: m[1], p: m[2], work: m[3] || '', blurb: m[4] || '', origin: 'wider' });
}
const names = new Set(roster.map(r => r.name));
if (names.size !== roster.length) throw new Error('duplicate names in production roster');
for (const r of roster) {
  if (!Array.isArray(r.p) || r.p.length !== 6 || !r.p.every(v => typeof v === 'number')) {
    throw new Error('bad strength vector for ' + r.name);
  }
}
fs.writeFileSync(outPath, JSON.stringify({ thinkers: roster }, null, 1) + '\n');
console.error('extracted', thinkers.length, 'founding +', more.length, 'wider =', roster.length, 'discs');
