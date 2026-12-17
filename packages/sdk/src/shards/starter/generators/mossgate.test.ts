import { expect, test } from 'vitest';
import { sceneSummary } from '@wildshard/sdk/scene/lower';
import { builtSceneShardfile } from '@wildshard/sdk/scene/shardfile';
// the build hands the compiler in (`ctx.compileScript`); a test passes the sdk's own
import { compileNumericScriptV2 } from '@wildshard/sdk/numericScriptV2';
import { parseShardfile } from '@wildshard/format/shardSchema';
import { parseCompletion } from '@wildshard/format/completion';
import { MOSSGATE_COMPLETION } from './completion';
import { gameplay } from './gameplay';
import { mossgate } from './shard';
import { groundHeight } from './hollow';
import { DECISIONS, ENCOUNTERS, WARDEN_FIELDS } from './fights';
import { BOSS_RESPAWN } from './creatures';
// oxlint-disable-next-line import/no-nodejs-modules -- MZ25 reads the template's own files to hold each under 400 lines.
import { readdirSync, readFileSync } from 'node:fs';

/** MOSSGATE-ZONE MZ25: still a template: a file per region and mechanic, each under 400 lines, so a new author reads one. */
test('every Mossgate generator file is under 400 lines', () => {
  const dir = import.meta.dirname;
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
    expect(readFileSync(`${dir}/${name}`, 'utf8').split('\n').length, name).toBeLessThan(400);
  }
});

/** SHARD-SOURCE AP15: the whole cleanroom (mossgate-cleanroom 9cb4dc6 src/world.js) lowers with no refusal, one part per
 *  section, with the colliders, lights, water and sky the cleanroom has. */
test('Mossgate whole lowers with every section', () => {
  const t0 = performance.now();
  const shard = mossgate.describe();
  console.info(`lowered in ${(performance.now() - t0).toFixed(0)} ms`, sceneSummary(shard));
  const names = shard.parts.map((p) => p.name);
  for (const name of ['light', 'walls', 'paths', 'braziers', 'hut', 'sign', 'gate', 'lamplighter', 'pond', 'arena', 'trees', 'boulders', 'flora', 'fireflies']) expect(names).toContain(name);
  const part = (name: string) => shard.parts.find((p) => p.name === name);
  // the walls' runs, the gate's pillars and bars, the arena's ring: colliders said at the cleanroom's numbers
  expect(part('walls')?.colliders.length).toBeGreaterThan(8);
  expect(part('arena')?.colliders.length).toBeGreaterThan(30);
  // the gate's two pillars; its bars are their own panel (TR-12: brazier A's field sinks them)
  expect(part('gate')?.colliders).toHaveLength(2);
  expect(part('gate-bars')?.colliders).toHaveLength(1);
  // TR-12: every brazier starts cold (no fire, no light): their flames are panels their fields show
  expect(part('braziers')?.lights.filter((l) => l.kind === 'point')).toHaveLength(0);
  expect(part('pond')?.water).toHaveLength(1);
  // AP32d: the grass and the ferns are detail layers (counts per cell, the engine grows them round the camera)
  const layer = (id: string) => shard.details?.find((d) => d.id === id);
  // MZ24: the yard's ferns and grass, then one cover layer a region
  expect(shard.details?.map((d) => d.id)).toEqual(['ferns', 'grass', 'meadow-cover', 'thicket-cover', 'bog-cover', 'downs-cover', 'quarry-cover', 'ridge-cover']);
  expect(layer('grass')?.clumps).toBeGreaterThan(5);
  expect(layer('grass')?.sway).toEqual({ amount: 0.06, rate: 0.5 });
  expect(layer('ferns')?.shadow).toBe(true);
  expect(shard.look.sky?.graph.kind).toBe('material');
  expect(shard.ground).not.toBeNull();
  // SS8e: the gallows-post and bracket lanterns hang (5 posts, 6 brackets), each lamp with its lantern's swing
  const swings = shard.parts.flatMap((p) => p.swings ?? []);
  expect(swings).toHaveLength(11);
  expect(shard.parts.flatMap((p) => p.lights).filter((l) => l.swing !== undefined)).toHaveLength(11);
  // SS9e: the crate inside the yard gate is a touchable panel, its body fitted round it
  expect(part('crate')?.touch).toMatchObject({ material: 'wood', density: 250, shape: { cuboid: { x: expect.closeTo(0.41, 2), y: expect.closeTo(0.4, 2), z: expect.closeTo(0.41, 2) } } });
});

// The full cook walks all 23 lanes for 50 m. Keep the terrain samples
// beneath those walks flat too, including the interpolation margin.
test('Mossgate keeps every 50m edge approach at road height', () => {
  for (let lane = 0; lane <= 22; lane++) {
    const lateral = -3.65 + lane * 7.3 / 22;
    for (let inward = 0; inward <= 54; inward += 0.5) {
      const edge = 249.6 - inward;
      for (const [x, z] of [[lateral, edge], [lateral, -edge], [edge, lateral], [-edge, lateral]] as const) {
        expect(groundHeight(x, z), `road at ${x},${z}`).toBe(0);
      }
    }
  }
});

// TEMPLATE-E2E TR-12 (J434): the Template's gameplay (its TC-M rows) on Mossgate's scene, before `_template` goes (TR-11).
// The built shardfile carries every switch as scene state (SS-GF0: the sdk writes the fields, scenes, panels and script),
// the quests and both talks, and the rack's take of the moss blade; and it parses whole.
test('Mossgate carries the Template gameplay', { timeout: 120_000 }, async () => {
  const { shard } = await builtSceneShardfile(mossgate.describe(), compileNumericScriptV2, { extend: gameplay });
  // oxlint-disable-next-line unicorn/prefer-structured-clone -- JSON wire normalization, as the build writes it
  expect(() => parseShardfile(JSON.parse(JSON.stringify(shard)))).not.toThrow();
  const uses = new Map(shard.targets.interactions.map((row) => [row.id, row]));
  for (const id of ['mossgate.brazier-a.use', 'mossgate.brazier-b.use', 'mossgate.brazier-c.use', 'mossgate.lever.use', 'mossgate.chest.use', 'mossgate.rack.use']) expect(uses.has(id), id).toBe(true);
  // a lit brazier's prompt goes (spent), and so does the pulled lever's and the opened chest's
  expect(uses.get('mossgate.brazier-a.use')?.unless).toBe('mossgate.brazier-a.use.spent');
  const field = (name: string) => shard.state.shared.find((f) => f.name === name)?.id;
  const shown = (panel: string) => shard.targets.panels.find((p) => p.panel === panel);
  // brazier A's flames show, and the moss gate's bars (and their collider) go, once it burns
  expect(shown('mossgate.flame-a')).toMatchObject({ fieldId: field('mossgate.brazier-a'), equals: 1, visibleWhenMatched: true });
  expect(shown('mossgate.gate')).toMatchObject({ fieldId: field('mossgate.brazier-a'), equals: 0, colliders: ['mossgate.gate'] });
  expect(shown('mossgate.pond-stones')).toMatchObject({ fieldId: field('mossgate.brazier-b'), equals: 1, colliders: ['mossgate.pond-stones'] });
  // TC-M4a: the lever opens the north gate; TC-M4b: the lift rides to the ledge cache, whose region pays
  expect(shown('mossgate.north-gate')).toMatchObject({ fieldId: field('mossgate.north-gate.open'), equals: 0, colliders: ['mossgate.north-gate'] });
  expect(shard.movers?.map((m) => m.id)).toEqual(['mossgate.lift']);
  expect(shard.quests.triggers.find((t) => t.id === 'mossgate.ledge.found')).toMatchObject({ kind: 'region', radius: 1.4 });
  // TC-M5a, TC-M5b: the chest's lid opens; the rack hands over the moss blade, not in the loadout, and raises its flag
  expect(shown('mossgate.chest.lid-open')).toMatchObject({ fieldId: field('mossgate.chest.open'), equals: 1 });
  expect(shard.targets.itemActions).toContainEqual({ scene: 'mossgate.rack.take', item: 'weapon.moss-blade', action: 3, setsFlag: 'mossgate.rack.taken' });
  expect(shard.items.rows.map((r) => r.id)).toEqual(['weapon.sword-iron', 'weapon.moss-blade', 'tool.hut-lantern']);
  // the Template's held lantern: the hut lantern comes off its stand by the door (a pickup: the sdk's take of a tool)
  expect(shard.targets.itemActions).toContainEqual({ scene: 'mossgate.lantern.take', item: 'tool.hut-lantern', action: 3, setsFlag: 'mossgate.lantern.taken' });
  // the quests' facts pay achievements (the Template's ledger)
  expect(shard.ledger.map((row) => row.fact)).toEqual(['mossgate.first-light', 'mossgate.lamplighter', 'mossgate.hermit', 'mossgate.chest', 'mossgate.ledge', 'mossgate.warden', 'mossgate.greyback', 'mossgate.mosslings', 'mossgate.places',
    'mossgate.gritmaw', 'mossgate.quarry.camp', 'mossgate.stones-pack', 'mossgate.mere', 'mossgate.wallow', 'mossgate.glass', 'mossgate.bog.shrine', 'mossgate.cairn', 'mossgate.lore']);
  expect(shard.items.loadout.primary).toBe('weapon.sword-iron');
  // TC-M3, TC-M6: two talks, the Lamplighter drawn by her own figure panel; MZ13: the thicket's lore sign reads as a talk
  expect(shard.targets.talks?.map((t) => [t.id, t.dialogue, t.figure])).toEqual([['mossgate.lamplighter.talk', 'mossgate.lamplighter', 'mossgate.lamplighter'], ['mossgate.hermit.talk', 'mossgate.hermit', undefined],
    ['mossgate.quarrymaster.talk', 'mossgate.quarrymaster', undefined], ['mossgate.thicket.sign.read', 'mossgate.thicket.sign', undefined], ['mossgate.ridge.view.read', 'mossgate.ridge.view', undefined],
    ['mossgate.shrine.tablet.read', 'mossgate.shrine.tablet', undefined], ['mossgate.quarry.notice.read', 'mossgate.quarry.notice', undefined]]);
  expect(shard.props?.panels.map((p) => p.id)).toContain('mossgate.lamplighter');
  // TC-M7a: the quests chain (the starter's hut, the first flame, the Lamplighter's relighting, the Hermit's gate, three side quests)
  expect(shard.quests.quests.map((q) => q.id)).toEqual(['hut.visit', 'mossgate.first-light', 'mossgate.lamplighter', 'mossgate.hermit', 'mossgate.chest', 'mossgate.ledge', 'mossgate.rack',
    'mossgate.blob', 'mossgate.mosslings', 'mossgate.meadow.den', 'mossgate.bog.shrine', 'mossgate.greyback', 'mossgate.warden', 'mossgate.gritmaw', 'mossgate.quarry.camp', 'mossgate.stones-pack', 'mossgate.mere', 'mossgate.wallow', 'mossgate.places',
    'mossgate.glass', 'mossgate.cairn', 'mossgate.lore']);
  // MOSSGATE-ZONE MZ1 (J453): Cinder Orchard's legacy-Template chain folds in: the relighting ends at the Warden, and the
  // mossling pack turns in at the Pond Hermit
  const quest = (id: string) => shard.quests.quests.find((q) => q.id === id);
  expect(quest('mossgate.lamplighter')?.steps.map((s) => s.id)).toEqual(['a', 'b', 'c', 'hermit', 'stones', 'shrine', 'beacon', 'quarrymaster', 'warden', 'report']);
  expect(quest('mossgate.mosslings')?.steps.map((s) => s.id)).toEqual(['pack', 'report']);
  const hermit = shard.quests.dialogue.find((d) => d.id === 'mossgate.hermit');
  expect(hermit?.nodes.find((n) => n.id === 'offer')?.choices.map((c) => c.id)).toEqual(['accept', 'pests', 'warden', 'lore']);
  // a lit brazier raises its flag through the condition the sdk wrote for its prompt
  const conditions = new Set(shard.hooks.conditions.map((c) => c.id));
  for (const t of shard.quests.triggers) if (t.kind === 'script') expect(conditions.has(t.condition), t.condition).toBe(true);
});

// TEMPLATE-E2E TR-12b (J434): the Template's creatures and the Barrow Warden's fight on Mossgate. Each species is a
// `world.creature` (a skinned body, its skin file, its species and look rows); the brains, the pack, both encounters and
// the Warden's script's fields are rows `extend` adds; its decision script is a `decisions` row (MZ15 adds Gritmaw's).
test('Mossgate carries the Template creatures and the Warden fight', { timeout: 120_000 }, async () => {
  const { shard } = await builtSceneShardfile(mossgate.describe(), compileNumericScriptV2, { extend: gameplay });
  // oxlint-disable-next-line unicorn/prefer-structured-clone -- JSON wire normalization, as the build writes it
  expect(() => parseShardfile(JSON.parse(JSON.stringify(shard)))).not.toThrow();
  const species = new Map(shard.rows.species.map((row) => [row.id, row]));
  // five hostile species, the Warden, Gritmaw (MZ15) and the Warden's crawlers (MZ20), each with its own skin look
  expect([...species.keys()]).toEqual(['grey.blob', 'mossling', 'bog.wisp', 'mere.wisp', 'boar', 'barrow.warden', 'quarry.gritmaw', 'barrow.crawler']);
  for (const row of species.values()) {
    expect(row.aggressive, row.id).toBe(true);
    expect(shard.rows.looks.find((look) => look.id === row.body?.look)?.recipe, row.id).toBe('platform.skin');
  }
  expect(Math.max(...(species.get('barrow.warden')?.variants.map((v) => v.hp) ?? []))).toBeGreaterThanOrEqual(400);
  // forty-six bodies: four blobs, two mossling packs of four (MZ12), two sows by the pond and six in the thicket (MZ13, MZ21),
  // two wisps by the pond and three over Wisp Mere (MZ14), Greyback, the Warden, its four crawlers (MZ20), Gritmaw and its
  // camp's four blobs (MZ15), and MZ21's ridge camp of five blobs and cairn camp of five crawlers
  const spawns = shard.creatures.spawns;
  expect(spawns).toHaveLength(46);
  expect(spawns.filter((row) => row.species === 'boar').map((row) => row.variant)).toEqual(['sow', 'sow', 'sow', 'sow', 'sow', 'sow', 'sow', 'sow', 'greyback']);
  // MZ21: every body but the Warden's adds comes back (a camp you cleared fills again for the next player)
  const adds = new Set(shard.encounters.flatMap((row) => (row as { phases?: { adds?: string[] }[] }).phases?.flatMap((ph) => ph.adds ?? []) ?? []));
  for (const row of spawns) if (!adds.has(row.id)) expect(row.respawn, row.id).toBeGreaterThan(0);
  // MZ21: eight camps or more: bodies standing within 15 m of each other, three or more to a camp, the adds asleep apart
  const awake = spawns.filter((row) => !adds.has(row.id)).map((row) => ({ id: row.id, x: row.at[0], z: row.at[2] }));
  const camp = awake.map((_, i) => i), root = (i: number): number => (camp[i] === i ? i : (camp[i] = root(camp[i] ?? i)));
  for (let i = 0; i < awake.length; i++) for (let j = i + 1; j < awake.length; j++) {
    const a = awake[i], b = awake[j];
    if (a !== undefined && b !== undefined && Math.hypot(a.x - b.x, a.z - b.z) <= 15) camp[root(i)] = root(j);
  }
  const sizes = new Map<number, number>();
  for (let i = 0; i < awake.length; i++) sizes.set(root(i), (sizes.get(root(i)) ?? 0) + 1);
  expect([...sizes.values()].filter((n) => n >= 3).length).toBeGreaterThanOrEqual(8);
  // three brain kinds and the pack
  expect(new Set(shard.creatures.brains.map((row) => row.kind))).toEqual(new Set(['pursue', 'ram-grazer', 'orbit-diver']));
  expect(shard.creatures.groups.map((row) => [row.id, row.members.length])).toEqual([['mossgate.mosslings', 4], ['mossgate.mosslings-stones', 4]]);
  for (const row of spawns) if (row.brain !== null) expect(shard.creatures.brains.some((b) => b.id === row.brain) || shard.creatures.groups.some((g) => g.id === row.brain), row.id).toBe(true);
  // Greyback and Gritmaw are elites, the Warden a boss with two phases and a panel, three strikes its script names
  expect(shard.encounters.map((row) => [row.id, row.kind, row.entity])).toEqual([[ENCOUNTERS.greyback, 'elite', 'greyback'], [ENCOUNTERS.gritmaw, 'elite', 'gritmaw'], [ENCOUNTERS.warden, 'boss', 'barrow-warden']]);
  // MZ1: a shared world's fight comes back for the next player (a body that respawns re-arms its encounter)
  for (const row of shard.encounters) expect(spawns.find((s) => s.id === row.entity)?.respawn, row.entity).toBe(BOSS_RESPAWN);
  const strikes = new Set(shard.rows.strikes.map((row) => row.id));
  for (const decision of DECISIONS) for (const id of Object.values(decision.strikes ?? {})) expect(strikes.has(id), id).toBe(true);
  for (const field of Object.values(WARDEN_FIELDS)) expect(shard.state.shared.find((row) => row.name === field.name)?.id).toBe(field.id);
  // its tell shows the ground ring, its open core the gem
  expect(shard.targets.panels.filter((row) => row.fieldId === WARDEN_FIELDS.tell.id || row.fieldId === WARDEN_FIELDS.core.id).map((row) => row.panel)).toEqual(['mossgate.warden-ring', 'mossgate.warden-core']);
  // MZ20: the sweep and the stone each show their own tell
  expect(shard.targets.panels.filter((row) => row.fieldId === WARDEN_FIELDS.sweep.id || row.fieldId === WARDEN_FIELDS.stone.id).map((row) => row.panel)).toEqual(['mossgate.warden-sweep', 'mossgate.warden-stone']);
  expect(shard.props?.panels.map((p) => p.id)).toEqual(expect.arrayContaining(['mossgate.warden-ring', 'mossgate.warden-core']));
  // every quest marker's place is a POI: at least eight
  const markers = shard.quests.quests.flatMap((q) => (q.intro?.markers ?? []).concat(q.steps.flatMap((step) => step.markers ?? [])));
  const places = new Set(markers.map((m) => `${m.at.x},${m.at.z}`));
  expect(places.size).toBeGreaterThanOrEqual(8);
});

/** MOSSGATE-ZONE MZ31 (QA 11-19 rows 26, 35): a lit brazier lights the ground round it, and the Warden's fall relights the
 *  Hollow: its script raises the shared `relit` field, which shows the rune ring and the trail back to the Lamplighter. */
test('Mossgate pays off a step and the chain', () => {
  const shard = mossgate.describe(), part = (name: string) => shard.parts.find((p) => p.name === name);
  for (const letter of ['a', 'b', 'c']) expect(part(`flame-${letter}`)?.draws.length ?? 0).toBeGreaterThan(8);
  // MZ34: a lit bowl carries one lamp, naming its flame panel, so the page lights it only while the fire burns; C's bowl
  // has none, since it was the 17th lamp a shard never carries (CLEAN-TEMPLATE CT1)
  for (const letter of ['a', 'b']) expect(part(`flame-${letter}`)?.lights.filter((l) => l.panel === `mossgate.flame-${letter}`)).toHaveLength(1);
  expect(part('flame-c')?.lights).toHaveLength(0);
  const relit = part('hollow-relit');
  expect(relit?.panel).toBe('mossgate.hollow-relit');
  expect(relit?.draws.length ?? 0).toBeGreaterThan(20);
  const decision = DECISIONS[0] as unknown as { fields: Record<string, string> };
  expect(decision.fields['relit']).toBe(WARDEN_FIELDS.relit.name);
});

/** MOSSGATE-ZONE MZ23 and MZ31's sound: the engine's piano score (pine by day, island by night, the title theme while the
 *  Warden fights) and a wind bed, so quest-step stings are heard; no audio bytes of its own (J304). */
test('Mossgate plays its score and a wind', () => {
  const sound = mossgate.describe().sound;
  expect(sound?.ambience?.winds).toHaveLength(2);
  expect(sound?.music?.base).toBe('pine');
  expect(sound?.music?.lifecycle?.bossScene).toBe('boss');
  expect(sound?.music?.selection.map((row) => row.slots[0])).toEqual(['title', 'island', 'pine']);
});

/** MOSSGATE-ZONE MZ31, wired by MZ23: the quest beats land in the built shard (each brazier's step and both payoffs). */
test('Mossgate lands its quest beats', () => {
  const shard = mossgate.describe(), landings = shard.anchored.landings ?? [];
  expect(shard.parts.map((p) => p.name)).toContain('hollow-lanterns');
  // three braziers' steps, the first flame's brazier and gate, seven legs of the rite, and two payoffs
  expect(landings.length).toBe(14);
});

/** MOSSGATE-ZONE MZ4 (J454, QA 11-19 row 26: "you go to the heart and then you complete ... you can't do that"): no quest
 *  but the starter's `hut.visit` completes on one trigger. Each has two steps or more, or a fight; and nothing completes
 *  the zone before the main chain, which ends at the Warden. */
test('Mossgate has no one-step quest', { timeout: 120_000 }, async () => {
  const { shard } = await builtSceneShardfile(mossgate.describe(), compileNumericScriptV2, { extend: gameplay }), quests = shard.quests.quests;
  const fightFlags = new Set(shard.quests.triggers.filter((t) => t.kind === 'death').map((t) => t.flag));
  const fight = (flag: string): boolean => flag.startsWith('dead:') || fightFlags.has(flag);
  for (const quest of quests) {
    if (quest.id === 'hut.visit') continue;
    const fought = quest.steps.some((step) => (step.done.all ?? []).some(fight));
    // MZ16: "The lay of the Hollow" is one step, but it needs every place, twelve triggers across the cell, not one
    const walked = quest.steps.some((step) => (step.done.all ?? []).length >= 12);
    expect(quest.steps.length >= 2 || fought || walked, quest.id).toBe(true);
  }
  // the first flame ends past the gate it opens, not at its bowl
  expect(quests.find((q) => q.id === 'mossgate.first-light')?.steps.map((s) => s.id)).toEqual(['a', 'gate']);
  // the main chain: the three braziers, the Warden down, then the turn-in; the completion card waits on its done flag
  // (MZ35), a platform section, not a shardfile row
  const chain = quests.find((q) => q.id === 'mossgate.lamplighter');
  expect(chain?.steps.at(-2)?.done.all).toEqual(['dead:barrow-warden']);
  expect(chain?.steps.at(-1)?.id).toBe('report');
  expect('completion' in shard).toBe(false);
  expect(MOSSGATE_COMPLETION.doneFlag).toBe(quests.find((q) => q.id === 'mossgate.lamplighter')?.completeFlag);
  expect(parseCompletion(MOSSGATE_COMPLETION)).toEqual(MOSSGATE_COMPLETION);
});
