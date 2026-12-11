// Stable, inspectable trajectory export contract. Coordinates remain simulation-space values.
export function trajectoryRecord(disk) {
  if (!disk || !Array.isArray(disk.trail) || !Array.isArray(disk.history)) throw new TypeError('A disk with trail and history arrays is required.');
  return {
    id: disk.id ?? null, uid: String(disk.uid || ''), name: String(disk.name || 'Unnamed disk'),
    kind: String(disk.kind || 'unknown'), category: disk.category ?? null, domain: disk.domain ?? null,
    spectrum: Number(disk.spectrum), maxTier: Number(disk.maxTier), settleRow: Number(disk.settleRow),
    missingLegs: Array.isArray(disk.missingLegs) ? [...disk.missingLegs] : [],
    passedAll: Boolean(disk.passedAll), settled: Boolean(disk.settled), archived: Boolean(disk.archived),
    collisionCount: Number(disk.collisionCount) || 0, maxDepthY: Number(disk.maxDepthY) || 0,
    coordinates: disk.trail.map(p => ({ x: Number(p.x), y: Number(p.y), step: Number(p.step) || 0 })),
    events: disk.history.map(e => ({ ...e })),
    stopReason: disk.stopReason || null,
  };
}
export function trajectoryExport(disks, exportedAt = new Date().toISOString()) {
  if (!Array.isArray(disks)) throw new TypeError('disks must be an array');
  return { schema: 'spectral-plinko-trajectories/v2', exportedAt,
    simulation: { engine: 'Matter.js 0.20.0', fixedStepHz: 60, coordinateSpace: 'board-canvas-pixels' },
    count: disks.length, disks: disks.map(trajectoryRecord) };
}
