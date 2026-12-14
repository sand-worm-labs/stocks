// How the colours round the robot turn as someone types: each key pushes them on, and they slow to a stop when the keys do.

// Degrees a second each key adds
const PUSH_PER_KEY = 55;
// The fastest they go, however fast the typing: beyond this the colours strobe
export const TOP_SPEED = 270;
// How long after a key its push has halved
const PUSH_HALF_LIFE_MS = 500;
// How quickly the turning catches up with the push, so that a key is a surge and not a jolt
const EASE_MS = 180;
// Below this many degrees a second it may as well be still
const STILL = 6;

export type Spin = { push: number; speed: number; angle: number };

export const AT_REST: Spin = { push: 0, speed: 0, angle: 0 };

export const pressKey = (spin: Spin): Spin => ({
  ...spin,
  push: Math.min(TOP_SPEED, spin.push + PUSH_PER_KEY),
});

/// Where the turning has got to `ms` later
export function turnFor({ push, speed, angle }: Spin, ms: number): Spin {
  const faster = speed + (push - speed) * Math.min(1, ms / EASE_MS);
  return {
    push: push * 0.5 ** (ms / PUSH_HALF_LIFE_MS),
    speed: faster,
    angle: (angle + (faster * ms) / 1000) % 360,
  };
}

export const isStill = ({ push, speed }: Spin) => push < STILL && speed < STILL;
