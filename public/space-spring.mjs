// Damped spring for the flattened glass-panel tilt.
// Semi-implicit Euler: a = -k (x - target) - c v.
// Visual only. It does not change peg hit geometry or fall rules.

export const SPRING_DEFAULTS = Object.freeze({
  tilt: 6,
  stiffness: 140,
  damping: 16,
  minTilt: 0,
  maxTilt: 14,
});

function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}

export function createSpring(options = {}) {
  const tilt = clamp(Number(options.tilt ?? SPRING_DEFAULTS.tilt), SPRING_DEFAULTS.minTilt, SPRING_DEFAULTS.maxTilt);
  const stiffness = Math.max(1, Number(options.stiffness ?? SPRING_DEFAULTS.stiffness));
  const damping = Math.max(0, Number(options.damping ?? SPRING_DEFAULTS.damping));
  return {
    value: tilt,
    velocity: 0,
    target: tilt,
    rest: tilt,
    stiffness,
    damping,
  };
}

export function setSpringTarget(spring, tilt) {
  spring.target = clamp(Number(tilt), SPRING_DEFAULTS.minTilt, SPRING_DEFAULTS.maxTilt);
  return spring;
}

export function setSpringParams(spring, params = {}) {
  if (params.stiffness != null) spring.stiffness = Math.max(1, Number(params.stiffness));
  if (params.damping != null) spring.damping = Math.max(0, Number(params.damping));
  return spring;
}

export function resetSpring(spring) {
  spring.target = spring.rest;
  spring.value = spring.rest;
  spring.velocity = 0;
  spring.stiffness = SPRING_DEFAULTS.stiffness;
  spring.damping = SPRING_DEFAULTS.damping;
  return spring;
}

export function stepSpring(spring, dtSeconds) {
  const dt = clamp(Number(dtSeconds) || 0, 0, 0.05);
  const displacement = spring.value - spring.target;
  const acceleration = -spring.stiffness * displacement - spring.damping * spring.velocity;
  spring.velocity += acceleration * dt;
  spring.value += spring.velocity * dt;
  if (Math.abs(spring.value - spring.target) < 0.001 && Math.abs(spring.velocity) < 0.001) {
    spring.value = spring.target;
    spring.velocity = 0;
  }
  return spring;
}

export function springSettled(spring) {
  return spring.value === spring.target && spring.velocity === 0;
}
