// R.W. Yett is coin #386.
// Strengths [7, 6, 9, 8, 9, 5] are the provisional placeholder recorded in
// Hood artifact plinko-training-game-v2-roster-386-yett (BLK-4020). They are
// not a canon ranking. The stall at layer 9 is the Space design rule.

export const YETT_NUMBER = 386;
export const YETT_STALL_LAYER = 9;
export const YETT_NAME = "R.W. Yett";

export const YETT_COIN = Object.freeze({
  name: YETT_NAME,
  field: "Physics · Math",
  p: Object.freeze([7, 6, 9, 8, 9, 5]),
  alias: Object.freeze(["yett", "rw yett", "r w yett"]),
  number: YETT_NUMBER,
  gold: true,
  provisional: true,
});

export function isYett(thinker) {
  if (!thinker) return false;
  if (thinker.number === YETT_NUMBER) return true;
  return normName(thinker.name) === normName(YETT_NAME);
}

function normName(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

// row is the 0-based layer the coin is currently on.
// Layer 9 is row 8. Once the coin is on layer 9, it stalls.
export function yettShouldStall(thinker, row) {
  if (!isYett(thinker)) return false;
  if (!Number.isFinite(row)) return false;
  return row + 1 >= YETT_STALL_LAYER;
}

const NEON = Object.freeze([
  "#35e7f2",
  "#ff4fd8",
  "#7cff6b",
  "#ffb020",
  "#8b7cff",
  "#ff5d73",
  "#3dffc8",
  "#f2f25a",
  "#4da3ff",
  "#ff7a3d",
  "#d46bff",
  "#9dff3d",
]);

export const YETT_GOLD = "#ffd60a";

export function neonPathwayFor(name, index = 0) {
  // Space design: the R.W. Yett coin and its pathway are gold, always.
  if (normName(name) === normName(YETT_NAME)) return YETT_GOLD;
  const text = String(name || "");
  let hash = index * 17;
  for (let i = 0; i < text.length; i++) hash = (hash * 33 + text.charCodeAt(i)) >>> 0;
  return NEON[hash % NEON.length];
}

export function distinctPathways(names) {
  const used = new Set();
  return names.map((name, index) => {
    let color = neonPathwayFor(name, index);
    let bump = 0;
    while (used.has(color) && bump < NEON.length) {
      bump += 1;
      color = NEON[(NEON.indexOf(color) + 1) % NEON.length];
    }
    used.add(color);
    return color;
  });
}
