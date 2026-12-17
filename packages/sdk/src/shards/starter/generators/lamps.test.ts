// CLEAN-TEMPLATE CT1: a shard carries its 16 brightest point lights (`sceneLook`), and the build log names any past them.
// The template authors no lamp it cannot carry, so a new zone's build and check print no dropped-lamp line.
import { expect, test } from 'vitest';
import { mossgate } from './shard';

/** The most point lights a shardfile carries (`sceneLook` keeps the 16 brightest). */
const CARRIED = 16;

test('Mossgate authors no point light past the 16 a shard carries', () => {
  const lamps = mossgate.describe().parts.flatMap((p) => p.lights.filter((l) => l.kind === 'point').map((l) => `${p.name} ${String(l.intensity)}`));
  expect(lamps.length, `point lights by part: ${lamps.join(', ')}`).toBeLessThanOrEqual(CARRIED);
});
