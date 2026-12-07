// The body and collider declaration of a decision row. WASM-HOST H26: the ABI 1 body ops these tests once ran on the
// v1 DecisionHost were deleted with ABI 1; the v2 frame's body ops are covered by its own binding tests.
import { expect, test } from 'vitest';
import { decisionScriptContract, parseDecisionScripts } from '@wildshard/format/decisionScripts';
import { decisionBindingMap } from '@wildshard/format/decisionBindings';

const row = { id: 'test.bodies', abi: '1.0', side: 'sim', module: `blobs/wasm/${'0'.repeat(64)}.wasm`,
  source: 'behaviour/bodies.as', binding: { shard: true }, onFail: 'hold', on: ['start'],
  reads: ['bodyX', 'bodyY', 'bodyZ', 'bodyAlive', 'bodyYaw', 'bodyVisible', 'playerIntent', 'x', 'z'],
  commands: ['body.spawn', 'body.teleport', 'body.place', 'body.visible', 'body.retire', 'collider.enabled'],
  bodies: { guide: 'actor.guide', crate: 'prop.crate', old: 'actor.old' }, colliders: { door: 'gate.door' },
  stateVersion: 1, state: [], params: {} };

test('pre-extension scripts keep the exact saved mechanical declaration', () => {
  const parsed = parseDecisionScripts([{ ...row, reads: [], commands: [], bodies: {}, colliders: {} }])[0];
  if (parsed === undefined) throw new Error('Missing admitted script');
  const { sourceHash: _sourceHash, bodies: _bodies, colliders: _colliders, ...old } = parsed;
  expect(JSON.stringify(decisionScriptContract(parsed))).toBe(JSON.stringify(old));
  const extended = parseDecisionScripts([row])[0];
  if (extended === undefined) throw new Error('Missing body script');
  expect(decisionScriptContract(extended).bodies).toEqual(row.bodies);
  expect(decisionScriptContract(extended).colliders).toEqual(row.colliders);
});

test('parsed programs omit unused additive maps from product JSON', () => {
  const { bodies: _bodies, colliders: _colliders, ...legacy } = row;
  const input = { ...legacy, reads: [], commands: [] }, parsed = parseDecisionScripts([input])[0];
  if (parsed === undefined) throw new Error('Missing legacy script');
  expect(parsed).not.toHaveProperty('bodies'); expect(parsed).not.toHaveProperty('colliders');
  expect(parseDecisionScripts([{ ...input, bodies: {}, colliders: {} }])[0]).toEqual(parsed);
  expect(JSON.stringify(parsed)).not.toContain('"bodies"'); expect(JSON.stringify(parsed)).not.toContain('"colliders"');
  expect(decisionBindingMap(parsed, {}).ids.bodies).toEqual({});
  expect(decisionBindingMap(parsed, {}).ids.colliders).toEqual({});
  const extended = parseDecisionScripts([row])[0]; if (extended === undefined) throw new Error('Missing extended script');
  expect(extended.bodies).toEqual(row.bodies); expect(extended.colliders).toEqual(row.colliders);
});
