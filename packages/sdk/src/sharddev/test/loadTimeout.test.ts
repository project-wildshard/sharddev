import { expect, test } from 'vitest';
import { loadScaled } from './loadTimeout';

test('a quiet machine keeps the base limit', () => {
  expect(loadScaled(30_000, 2, 18)).toBe(30_000);
});

test('the limit grows with load per core and stops at 4x', () => {
  expect(loadScaled(10_000, 36, 18)).toBe(20_000);
  expect(loadScaled(10_000, 100, 18)).toBe(40_000);
});
