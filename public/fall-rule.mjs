// A disk earns a row only when every leg that row demands is present.
// Row 1 lets a disk enter the board. From row 2 on, the row demands
// a math leg, a physics leg, and a data receipt together.
// A missing leg stops the disk on that row. This is not a measured score.

export const ROW_DEMANDS = Array.from({ length: 11 }, (_, index) => {
  const row = index + 1;
  if (row === 1) return { row, math: false, physics: false, data: false };
  return { row, math: true, physics: true, data: true };
});

export function settleRow(legs) {
  const present = {
    math: Boolean(legs?.math),
    physics: Boolean(legs?.physics),
    data: Boolean(legs?.data),
  };
  for (const demand of ROW_DEMANDS) {
    const missing = ['math', 'physics', 'data'].filter((leg) => demand[leg] && !present[leg]);
    if (missing.length) {
      return {
        row: demand.row,
        missing,
        passedAll: false,
        reason: `Stops on R${String(demand.row).padStart(2, '0')}. Missing ${missing.join(', ')}. No row is earned without the legs it demands.`,
      };
    }
  }
  return {
    row: 11,
    missing: [],
    passedAll: true,
    reason: 'Math, physics, and a data receipt are all present, so the disk may reach the bottom floor.',
  };
}
