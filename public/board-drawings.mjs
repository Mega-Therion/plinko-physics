// Lab drawings. A lane, a graph, and a ring select catalog entries that already exist.
// They do not grant a leg, a data receipt, a fusion link, or a verdict.

export const LANE_NOTE = 'Choosing a lane selects the drawing anchors. It does not settle a disk.';
export const RING_NOTE = 'The ring is a drawing of selected theories by spectrum. It is not a sky and it is not a force.';
export const GRAPH_NOTE = 'The graph draws only the relationships already listed. It does not add a link.';

export const GRAPH_LAYOUT = Object.freeze([
  Object.freeze({ name: 'Differential geometry', x: 110, y: 28 }),
  Object.freeze({ name: 'General relativity', x: 320, y: 28 }),
  Object.freeze({ name: 'Quantum mechanics', x: 110, y: 68 }),
  Object.freeze({ name: 'Hilbert spaces', x: 320, y: 68 }),
  Object.freeze({ name: 'Electromagnetism', x: 110, y: 108 }),
  Object.freeze({ name: 'Differential forms', x: 320, y: 108 }),
  Object.freeze({ name: 'Classical mechanics', x: 110, y: 148 }),
  Object.freeze({ name: 'Symplectic geometry', x: 320, y: 148 }),
]);

export function assignLane(lane, theoryId) {
  if (lane !== 'A' && lane !== 'B') return null;
  if (typeof theoryId !== 'string' || !theoryId.includes(':')) return null;
  return {
    lane,
    theoryId,
    grantsData: false,
    decides: false,
    status: 'selection',
  };
}

export function relationGraph(relationships) {
  const edges = [];
  for (const rel of Array.isArray(relationships) ? relationships : []) {
    if (!rel || !rel.source || !rel.target) continue;
    edges.push({
      source: rel.source,
      target: rel.target,
      type: rel.type,
      basis: rel.basis,
    });
  }
  return { edges, invented: false, note: GRAPH_NOTE };
}

function theoryForLabel(label, catalog) {
  const want = String(label || '').trim().toLowerCase();
  if (!want || !Array.isArray(catalog)) return null;
  const exact = catalog.find((theory) => String(theory.name).toLowerCase() === want);
  if (exact) return exact;
  const partial = catalog
    .filter((theory) => {
      const name = String(theory.name).toLowerCase();
      return name.includes(want) || want.includes(name);
    })
    .sort((left, right) => left.name.length - right.name.length);
  return partial[0] || null;
}

export function selectGraphNode(name, catalog, relationships) {
  const self = theoryForLabel(name, catalog);
  if (!self) return null;
  const edges = Array.isArray(relationships) ? relationships : [];
  const edge = edges.find((rel) => {
    const source = String(rel?.source || '').toLowerCase();
    const target = String(rel?.target || '').toLowerCase();
    const want = String(name).toLowerCase();
    return source === want || target === want;
  });
  if (!edge) {
    return { aId: self.id, bId: null, grantsData: false, decides: false, status: 'selection' };
  }
  const otherLabel = String(edge.source).toLowerCase() === String(name).toLowerCase() ? edge.target : edge.source;
  const other = theoryForLabel(otherLabel, catalog);
  return {
    aId: self.id,
    bId: other && other.id !== self.id ? other.id : null,
    grantsData: false,
    decides: false,
    status: 'selection',
  };
}

export function spectrumRing(items, turn) {
  const list = Array.isArray(items) ? items : [];
  const angle = Number.isFinite(turn) ? turn : 0;
  const points = list.map((item, index) => {
    const spectrum = Number(item?.spectrum);
    const theta = (Number.isFinite(spectrum) ? spectrum : index / Math.max(1, list.length)) * Math.PI * 2 + angle;
    return {
      id: item?.id ?? null,
      name: item?.name ?? '',
      spectrum: Number.isFinite(spectrum) ? spectrum : null,
      x: Math.cos(theta),
      y: Math.sin(theta),
    };
  });
  return { points, turn: angle, note: RING_NOTE };
}

export function moveCard(order, fromId, toId) {
  const next = Array.isArray(order) ? order.slice() : [];
  const from = next.indexOf(fromId);
  if (from < 0 || toId == null || fromId === toId || !next.includes(toId)) return next;
  const [card] = next.splice(from, 1);
  next.splice(next.indexOf(toId), 0, card);
  return next;
}
