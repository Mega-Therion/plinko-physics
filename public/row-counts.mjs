// Counts of settled disks on each row. A count is not a likelihood.

export function rowCounts(disks) {
  const counts = Array.from({ length: 11 }, (_, index) => ({ row: index + 1, count: 0 }));
  let total = 0;
  for (const disk of Array.isArray(disks) ? disks : []) {
    if (disk?.settled !== true) continue;
    const row = Number(disk.settleRow);
    if (row < 1 || row > 11) continue;
    counts[row - 1].count += 1;
    total += 1;
  }
  let peak = null;
  for (const item of counts) {
    if (item.count > 0 && (!peak || item.count > peak.count)) peak = item;
  }
  const text = peak
    ? `${total} settled disks. The highest count is ${peak.count} on R${String(peak.row).padStart(2, '0')}. A count of disks on the board. Not a likelihood.`
    : 'No settled disks. A count of disks on the board. Not a likelihood.';
  return { counts, total, peakRow: peak ? peak.row : null, text };
}
