// Live physics + mathematics readouts for the lab, computed with math.js.
//
// math.js is loaded once from /vendor/math.js and exposes `window.math`. Keeping
// the arithmetic here (rather than inline in the page) means the same formulas
// are covered by the node test suite.

export const ENGINE = Object.freeze({ physics: 'Matter.js 0.20.0', math: 'math.js 14' });

function lib() {
  const math = globalThis.math;
  if (!math || typeof math.combinations !== 'function') {
    throw new Error('math.js is not loaded');
  }
  return math;
}

// Descriptive statistics for the settled rows: sample size, mean row and the
// population standard deviation of the row index. This describes what happened
// on the board; it is not a prediction of where a disk will stop.
export function rowStats(counts = []) {
  const math = lib();
  const rows = counts.filter((item) => Number(item.count) > 0);
  const n = rows.length ? Number(math.sum(rows.map((item) => Number(item.count)))) : 0;
  if (!n) return { n: 0, mean: null, deviation: null };
  const mean = Number(math.divide(
    math.sum(rows.map((item) => Number(item.row) * Number(item.count))),
    n,
  ));
  const variance = Number(math.divide(
    math.sum(rows.map((item) => Number(item.count) * math.square(Number(item.row) - mean))),
    n,
  ));
  return { n, mean, deviation: Number(math.sqrt(variance)) };
}

// Total kinetic energy of the disks still in motion: sum of 1/2 m v^2, in the
// simulation's own units. Matter.js supplies mass and velocity for each body.
export function kineticEnergy(disks = []) {
  const math = lib();
  return Number(math.sum(disks
    .filter((disk) => disk && !disk.settled && disk.body && disk.body.velocity)
    .map((disk) => {
      const { x, y } = disk.body.velocity;
      const speed = math.sqrt(math.add(math.square(x), math.square(y)));
      return math.multiply(0.5, Number(disk.body.mass) || 0, math.square(speed));
    })));
}

// Compact display value for the kinetic readout. Units are arbitrary, so the
// number is scaled rather than given a fabricated physical unit.
export function energyLabel(value) {
  const math = lib();
  const v = Number(value) || 0;
  if (v >= 100000) return `${math.round(v / 1000)}k`;
  if (v >= 1000) return `${math.round(v / 100, 1)}k`;
  if (v >= 100) return String(math.round(v));
  return math.round(v, 1).toFixed(1);
}
