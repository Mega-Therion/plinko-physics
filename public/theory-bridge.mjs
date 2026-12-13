// Visual bridge readings for the spectral board.
// The connector is a drawing. It is not a force, a ranking, or an equivalence.

export const ZOOM_LADDER = Object.freeze([
  Object.freeze({ id: 'ontology', label: 'Ontology', place: 'center' }),
  Object.freeze({ id: 'branches', label: 'Branches / topologies', place: 'one level out' }),
  Object.freeze({ id: 'categories', label: 'Categories', place: 'two levels out' }),
  Object.freeze({ id: 'spectrum', label: 'Full spectrum', place: 'widest' }),
]);

export const BRIDGE_FILTERS = Object.freeze(['math', 'physics', 'combined']);

export function buildCatalog(physicsBoxes, mathBoxes) {
  const theories = [];
  for (const box of physicsBoxes) {
    for (const [name, spectrum, maxTier] of box.items) {
      theories.push({
        id: `physics:${name}`,
        name,
        kind: 'physics',
        category: box.name,
        branch: box.name,
        domain: box.id,
        spectrum,
        maxTier,
      });
    }
  }
  for (const box of mathBoxes) {
    for (const [name, spectrum] of box.items) {
      theories.push({
        id: `math:${name}`,
        name,
        kind: 'math',
        category: box.name,
        branch: box.name,
        domain: 'mathematics',
        spectrum,
        maxTier: Math.max(2, Math.round(spectrum * 10) + 1),
      });
    }
  }
  return theories;
}

export function theoriesForFilter(catalog, filter) {
  if (filter === 'math') return catalog.filter((theory) => theory.kind === 'math');
  if (filter === 'physics') return catalog.filter((theory) => theory.kind === 'physics');
  if (filter === 'combined') return catalog.slice();
  throw new Error(`Unknown bridge filter: ${filter}`);
}

export function partnerFor(list, kept) {
  if (!kept) return list[0] || null;
  return list.find((theory) => theory.id !== kept.id && theory.category !== kept.category)
    || list.find((theory) => theory.id !== kept.id)
    || kept;
}

export function defaultPair(catalog, filter) {
  if (filter === 'combined') {
    const math = catalog.find((theory) => theory.id === 'math:Differential geometry');
    const physics = catalog.find((theory) => theory.id === 'physics:General relativity');
    if (math && physics) return { a: math, b: physics };
  }
  const list = theoriesForFilter(catalog, filter);
  const a = list[0];
  const b = list.find((theory) => theory.id !== a?.id && theory.category !== a?.category) || list[1] || a;
  return { a, b };
}

function namesMatch(theoryName, label) {
  const theory = String(theoryName).toLowerCase();
  const other = String(label).toLowerCase();
  return theory === other || theory.includes(other) || other.includes(theory);
}

export function matchingFusion(a, b, relationships) {
  if (!a || !b || !Array.isArray(relationships)) return null;
  return relationships.find((rel) =>
    (namesMatch(a.name, rel.source) && namesMatch(b.name, rel.target))
    || (namesMatch(a.name, rel.target) && namesMatch(b.name, rel.source))
  ) || null;
}

export function rowRole(row, a, b) {
  if (!a || !b || row == null) return 'unselected';
  const low = Math.min(a.maxTier, b.maxTier);
  const high = Math.max(a.maxTier, b.maxTier);
  if (row === a.maxTier && row === b.maxTier) return 'shared-anchor';
  if (row === a.maxTier) return 'anchor-a';
  if (row === b.maxTier) return 'anchor-b';
  if (row > low && row < high) return 'transit';
  return 'outside';
}

function rowPrefix(row, tierName, role, a, b) {
  if (!row) return '';
  const tag = `R${String(row).padStart(2, '0')}${tierName ? ` · ${tierName}` : ''}`;
  const roleLine = {
    'shared-anchor': 'Both anchors sit on this row.',
    'anchor-a': `${a.name} anchors this row.`,
    'anchor-b': `${b.name} anchors this row.`,
    transit: 'The connector crosses this row between the two anchors.',
    outside: 'This row sits outside the anchor span. The drawing still runs through every row from top to bottom.',
    unselected: '',
  }[role] || '';
  return `${tag}. ${roleLine} `;
}

function rowTag(row, tierName) {
  if (!row) return '';
  return `R${String(row).padStart(2, '0')}${tierName ? ` · ${tierName}` : ''}. `;
}

function overlayReading(members, filter, zoom, row, tierName, relationships) {
  if (members.length >= 2) {
    return bridgeReading({ a: members[0], b: members[1], filter, zoom, row, tierName, relationships });
  }
  if (members.length === 1) {
    const one = members[0];
    return {
      headline: one.name,
      detail: `${rowTag(row, tierName)}${one.name} is the ${filter} member, in ${one.category}. The other end of the pair is on the other overlay. The connector is a drawing, not a physical force.`,
      role: 'single',
      cross: false,
      link: null,
    };
  }
  return {
    headline: `No ${filter} member`,
    detail: `${rowTag(row, tierName)}This pair does not include a ${filter} theory. This line stays visible inside the one combined view. The connector is a drawing, not a physical force.`,
    role: 'empty',
    cross: false,
    link: null,
  };
}

export function combinedView({ a, b, zoom, row = null, tierName = '', relationships = [] }) {
  const chosen = [a, b].filter(Boolean);
  return {
    math: overlayReading(chosen.filter((theory) => theory.kind === 'math'), 'math', zoom, row, tierName, relationships),
    physics: overlayReading(chosen.filter((theory) => theory.kind === 'physics'), 'physics', zoom, row, tierName, relationships),
    combined: bridgeReading({ a, b, filter: 'combined', zoom, row, tierName, relationships }),
  };
}

export function bridgeReading({ a, b, filter, zoom, row = null, tierName = '', relationships = [] }) {
  if (!BRIDGE_FILTERS.includes(filter)) throw new Error(`Unknown bridge filter: ${filter}`);
  if (!ZOOM_LADDER.some((stop) => stop.id === zoom)) throw new Error(`Unknown zoom stop: ${zoom}`);
  if (!a || !b) {
    return {
      headline: 'Pick two theories.',
      detail: 'Theory A anchors the top of the board. Theory B anchors the bottom. The connector is a drawing, not a physical force.',
      role: 'empty',
      cross: false,
      link: null,
    };
  }
  if (a.id === b.id) {
    return {
      headline: 'One theory twice',
      detail: `${a.name} is selected on both ends. Pick a second theory. The connector is a drawing, not a physical force.`,
      role: 'same',
      cross: false,
      link: null,
    };
  }
  const role = rowRole(row, a, b);
  const link = matchingFusion(a, b, relationships);
  const cross = a.kind !== b.kind;
  const sameFamily = a.kind === b.kind && a.category === b.category;
  // Every zoom stop below assigns both fields; ZOOM_LADDER has no other stops.
  let headline;
  let detail;
  if (zoom === 'ontology') {
    if (filter === 'combined') {
      if (!cross) {
        headline = 'Same overlay';
        detail = `${a.name} and ${b.name} are both ${a.kind}. The combined filter reads across mathematics and physics. Choose one theory from each overlay.`;
      } else if (link) {
        headline = `${link.source} ${link.type} ${link.target}`;
        detail = `${link.basis} This typed relationship is already on the fusion map. It is not a physical force and it is not an equivalence.`;
      } else {
        headline = 'No typed fusion link';
        detail = `${a.name} (${a.kind}) and ${b.name} (${b.kind}) do not share a fusion-map relationship. The path is still drawn. A missing link is not a hidden law.`;
      }
    } else if (sameFamily) {
      headline = `Shared family: ${a.category}`;
      detail = `${a.name} and ${b.name} share one family on the ${filter} overlay. That shared family is the center of the zoom. It is not a proof that the two theories are the same.`;
    } else {
      headline = 'Distinct families';
      detail = `${a.name} sits in ${a.category}. ${b.name} sits in ${b.category}. On the ${filter} overlay those are the two closest separate ontologies.`;
    }
  } else if (zoom === 'branches') {
    headline = sameFamily ? `One branch: ${a.category}` : `Two branches: ${a.category} · ${b.category}`;
    detail = sameFamily
      ? `Branches and topologies stay on this one stop. Both theories use the ${a.category} shape.`
      : `Branches and topologies stay on this one stop. ${a.name} follows ${a.category}. ${b.name} follows ${b.category}.`;
  } else if (zoom === 'categories') {
    headline = `${a.kind} · ${a.category} / ${b.kind} · ${b.category}`;
    detail = `${a.name} is class ${a.kind}, category ${a.category}. ${b.name} is class ${b.kind}, category ${b.category}. Categories are organizational labels, not equivalence classes.`;
  } else {
    const aPercent = Math.round(a.spectrum * 100);
    const bPercent = Math.round(b.spectrum * 100);
    headline = `${a.name} ${aPercent}% · ${b.name} ${bPercent}%`;
    detail = `${a.name} is a visualization coordinate at ${aPercent}% spectrum, row R${String(a.maxTier).padStart(2, '0')}. ${b.name} is at ${bPercent}% spectrum, row R${String(b.maxTier).padStart(2, '0')}. The full board is rows R01–R11. These coordinates are not a scientific ranking.`;
  }
  return {
    headline,
    detail: `${rowPrefix(row, tierName, role, a, b)}${detail} The connector is a drawing, not a physical force.`,
    role,
    cross,
    link: link ? { type: link.type, source: link.source, target: link.target } : null,
  };
}
