// Each row states the legs it demands. No measurement is stored here.

import { ROW_DEMANDS } from './fall-rule.mjs';

const LEG_WORDS = Object.freeze({
  math: 'a math leg',
  physics: 'a physics leg',
  data: 'a data receipt',
});

export function rowEvidence(row) {
  const demand = ROW_DEMANDS.find((item) => item.row === Number(row));
  if (!demand) {
    return {
      row: Number(row),
      demanded: [],
      measurement: null,
      text: 'No measurement is attached to this row.',
    };
  }
  const demanded = ['math', 'physics', 'data'].filter((leg) => demand[leg]);
  const tag = `R${String(demand.row).padStart(2, '0')}`;
  const ask = demanded.length
    ? `${tag} asks for ${demanded.map((leg) => LEG_WORDS[leg]).join(', ')} together.`
    : `${tag} asks for no legs, so a disk can leave the spawn point.`;
  return {
    row: demand.row,
    demanded,
    measurement: null,
    text: `${ask} No measurement is attached to this row.`,
  };
}

export function stallLesson(disk) {
  if (!disk) {
    return 'No disk is selected. A stop names the legs that row demands and this disk does not have. It is not a measured score.';
  }
  const missing = Array.isArray(disk.missingLegs) ? disk.missingLegs : [];
  const name = disk.name || 'This disk';
  if (disk.passedAll && missing.length === 0) {
    return `${name} may reach the bottom floor because math, physics, and a data receipt are all present. That is the fall rule. It is not a measured score.`;
  }
  if (disk.settled !== true) {
    return `${name} is still moving. The stop, once it settles, will name the legs this disk does not have. It is not a measured score.`;
  }
  if (missing.length === 0) {
    return `${name} has no missing-leg list. The stop is not a measured score.`;
  }
  const words = missing.map((leg) => LEG_WORDS[leg] || leg);
  const list = words.length === 1 ? words[0] : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
  const verb = missing.length === 1 ? 'is' : 'are';
  return `${name} stopped because ${list} ${verb} missing. The stop is that missing leg. It is not a measured score.`;
}
