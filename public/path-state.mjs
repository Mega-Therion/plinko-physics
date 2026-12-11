// Every disk has exactly one presentation state. Archived records are
// historical and never count as active or settled live simulation results.

export function pathState(disk) {
  if (disk?.archived) return 'archived';
  if (disk?.settled) return 'settled';
  return 'active';
}

export function pathCounts(disks) {
  const counts = { active: 0, settled: 0, archived: 0 };
  for (const disk of disks || []) counts[pathState(disk)] += 1;
  return counts;
}

export function formatSimulationCounts(counts) {
  const safe = {
    active: Math.max(0, Number(counts?.active) || 0),
    settled: Math.max(0, Number(counts?.settled) || 0),
    archived: Math.max(0, Number(counts?.archived) || 0),
  };
  return `SIMULATION — ${safe.active} active · ${safe.settled} settled · ${safe.archived} archived`;
}
