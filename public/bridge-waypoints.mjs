// Coordinates of the drawn connector. A waypoint is a mark on that drawing.
// It is not a force, a ranking, or a new fusion link.

export function bridgeWaypoints(xA, rowY, xB, yTop, yBottom) {
  if (!Array.isArray(rowY) || rowY.length < 12) throw new Error('rowY must include rows 1 through 11');
  const points = [{ row: 0, x: xA, y: yTop }];
  for (let row = 1; row <= 11; row += 1) {
    points.push({
      row,
      x: xA + (xB - xA) * (row / 12),
      y: rowY[row],
    });
  }
  points.push({ row: 12, x: xB, y: yBottom });
  return points;
}

const ROLE_LINE = Object.freeze({
  'shared-anchor': 'Both selected anchors name this row. The mark is a drawing stop.',
  'anchor-a': 'Theory A names this row. The mark is a drawing stop.',
  'anchor-b': 'Theory B names this row. The mark is a drawing stop.',
  transit: 'The connector crosses this row between the two anchors. The mark is a drawing stop.',
  outside: 'This row sits outside the anchor span. The drawing still passes through it.',
  unselected: 'Drawing stop.',
});

export function waypointExplanation(row, role, tierName = '') {
  const tag = `R${String(row).padStart(2, '0')}${tierName ? ` · ${tierName}` : ''}`;
  const line = ROLE_LINE[role] || ROLE_LINE.unselected;
  return `${tag}. ${line} Not a force and not a new fusion link.`;
}
