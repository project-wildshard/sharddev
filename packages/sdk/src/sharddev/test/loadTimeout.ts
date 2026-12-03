/**
 * A test limit that grows with the machine's load (PUSH-GATE PG6): the base on a quiet machine or hosted CI, up to 4x
 * when the one-minute load is four times the cores. For files under 20 s quiet that time out only in a loaded pre-push;
 * callers pass `loadavg()[0]` and `availableParallelism()`.
 */
export function loadScaled(ms: number, load: number, cores: number): number {
  return Math.round(ms * Math.min(4, Math.max(1, load / Math.max(1, cores))));
}
