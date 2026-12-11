// Local deterministic proposal generator. Suggestions never mutate the scene or merge theories.
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function suggestBridges(catalog, relationships, { limit = 5 } = {}) {
  if (!Array.isArray(catalog) || !Array.isArray(relationships)) throw new TypeError('Catalog and relationships are required.');
  const proposals = [];
  for (const rel of relationships) {
    const source = catalog.find(x => norm(x.name) === norm(rel.source));
    const target = catalog.find(x => norm(x.name) === norm(rel.target));
    if (!source || !target || source.kind === target.kind) continue;
    proposals.push({ aId: source.id, bId: target.id, source: source.name, target: target.name, type: rel.type, score: 1, reasons: [`Named catalog relationship: ${rel.type}.`, String(rel.basis || 'Relationship basis not supplied.')], proposalOnly: true });
  }
  return proposals.sort((a,b) => b.score-a.score || a.source.localeCompare(b.source)).slice(0, Math.max(0, limit));
}
