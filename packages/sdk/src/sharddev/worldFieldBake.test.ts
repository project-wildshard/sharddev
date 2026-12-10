// HOST-AUDIT HA7: a baked world field's bytes in the format's layout (shard-format 0.101 `worldFieldBytes`).
import { expect, test } from 'vitest';
import { worldFieldByteErrors, worldFieldByteLength } from '@wildshard/format/worldFieldBytes';
import { bakeWorldField } from './hostRows';

const AREA = { channels: 1, cell: 1, min: [0, 10] as [number, number], max: [3, 12] as [number, number] };

test('cells run row by row from min z, each row from min x, sampled at their centres', () => {
  const seen: [number, number][] = [];
  const bytes = bakeWorldField(AREA, (x, z) => { seen.push([x, z]); return x / 10 + (z - 10.5) / 2; });
  expect(seen).toEqual([[0.5, 10.5], [1.5, 10.5], [2.5, 10.5], [0.5, 11.5], [1.5, 11.5], [2.5, 11.5]]);
  expect(bytes.byteLength).toBe(worldFieldByteLength({ id: 'f', ...AREA }));
  // u8 (the default): 0 to 255 for 0 to 1, rounded and clamped
  expect([...bytes]).toEqual([0.05, 0.15, 0.25, 0.55, 0.65, 0.75].map((share) => Math.round(share * 255)));
  expect([...bakeWorldField(AREA, () => 2)]).toEqual([255, 255, 255, 255, 255, 255]);
});

test('each encoding is little-endian at its size, channels together, and the format takes its length', () => {
  const two = { ...AREA, channels: 2, max: [1, 11] as [number, number] };
  const u16 = new DataView(bakeWorldField({ ...two, encoding: 'u16' }, () => [1, 0.5]).buffer);
  expect([u16.getUint16(0, true), u16.getUint16(2, true)]).toEqual([65535, 32768]);
  const f32 = new DataView(bakeWorldField({ ...two, encoding: 'f32' }, () => [0.915, 3]).buffer);
  expect([f32.getFloat32(0, true), f32.getFloat32(4, true)]).toEqual([Math.fround(0.915), 3]);
  // f16: 1 is 0x3c00, 0.5 is 0x3800, -2 is 0xc000
  const f16 = new DataView(bakeWorldField({ ...AREA, channels: 3, max: [1, 11] as [number, number], encoding: 'f16' }, () => [1, 0.5, -2]).buffer);
  expect([f16.getUint16(0, true), f16.getUint16(2, true), f16.getUint16(4, true)]).toEqual([0x3c00, 0x3800, 0xc000]);
  for (const encoding of ['u8', 'u16', 'f16', 'f32'] as const) {
    const row = { id: 'grass', ...AREA, encoding, file: 'h' };
    expect(worldFieldByteErrors([row], () => bakeWorldField(row, () => 0.5))).toEqual([]);
  }
});

test('a cell that is not a finite number, or answers the wrong channels, is refused', () => {
  expect(() => bakeWorldField({ ...AREA, encoding: 'f32' }, () => Number.NaN)).toThrow(/not a finite number/u);
  expect(() => bakeWorldField(AREA, () => [0, 1])).toThrow(/answered 2 channels, not 1/u);
});
