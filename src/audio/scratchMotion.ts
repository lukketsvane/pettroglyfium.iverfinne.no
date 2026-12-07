export const SCRATCH_FRICTION = 3.4;
export const SCRATCH_MAX_RATE = 72;

export function scratchMovement(deltaNormX: number, interval: number): { deltaSec: number; velocity: number } {
  const dt = Math.max(.008, Math.min(.08, interval));
  const speed = Math.abs(deltaNormX) / dt;
  const acceleration = Math.min(1, Math.max(0, (speed - .45) / 3));
  const gain = 1.8 + 28.2 * acceleration * acceleration;
  const velocity = Math.max(-SCRATCH_MAX_RATE, Math.min(SCRATCH_MAX_RATE, deltaNormX * gain / dt));
  return { deltaSec: velocity * dt, velocity };
}

export function scratchReleaseVelocity(velocity: number, ageSec: number): number {
  if (ageSec > .16) return 0;
  return velocity * Math.exp(-Math.max(0, ageSec - .025) / .065);
}
