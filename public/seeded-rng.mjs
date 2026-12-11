/**
 * Small unsigned 32-bit xorshift generator for repeatable Plinko setup choices.
 * It deliberately does not claim cross-browser deterministic rigid-body replay.
 */
export function createXorshift32(seed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
    throw new RangeError('Seed must be an unsigned 32-bit integer.');
  }
  let state = (seed >>> 0) || 0x6d2b79f5;
  let draws = 0;
  return {
    next() {
      let value = state >>> 0;
      value ^= value << 13;
      value ^= value >>> 17;
      value ^= value << 5;
      state = value >>> 0;
      draws += 1;
      return state / 0x100000000;
    },
    get draws() { return draws; },
    get state() { return state >>> 0; }
  };
}
