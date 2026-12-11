// Workshop preview. The checkboxes are the viewer's claim.
// Checking data does not invent a receipt, and the preview does not
// state a measurement or drop a disk.

import { settleRow } from './fall-rule.mjs';

export function workshopPreview(input = {}) {
  const name = String(input.name || '').trim() || 'Workshop disk';
  const legs = {
    math: Boolean(input.math),
    physics: Boolean(input.physics),
    data: Boolean(input.data),
  };
  const stop = settleRow(legs);
  const receipt = legs.data
    ? 'The data box is the viewer saying they have a receipt. The workshop did not invent one.'
    : 'The data box is unchecked. The workshop does not attach a receipt.';
  return {
    name,
    legs,
    stop,
    prediction: null,
    catalogReceipt: false,
    text: `${name}. ${stop.reason} ${receipt} This preview does not drop a disk and does not state a measurement.`,
  };
}
