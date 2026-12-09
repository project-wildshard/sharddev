// oxlint-disable-next-line import/no-nodejs-modules -- Each scratch shard repo is a git repo, as `update --pins` needs.
import { execFileSync } from 'node:child_process';
// oxlint-disable-next-line import/no-nodejs-modules -- Scaffold shard repos, a fake installed sdk and fixture codemods.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
// oxlint-disable-next-line import/no-nodejs-modules -- Resolve the package root and scratch projects.
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeShardRepo } from '../../../sdk/src/sharddev/newProject';
import { SDK_NAMES, applyCodemods, movePins, sdkReleaseOf, updatePins, type PinsRunner, type SdkRelease } from '../../../sdk/src/sharddev/updatePins';
import { CODEMODS_FOLDER, codemodsBetween, compareVersions, readStamp } from '../../../sdk/src/sharddev/migrations';
import { runCli } from './cli';

// SHARD-AUTHORING SA18 (J314 Q27, J317 Q16): `wildshard update --pins` moves the pins, installs, applies the release's
// codemods, then runs the new sdk's `update` and `check`. pnpm and the registry are stood in for here; the real move
// (0.2.3 -> 0.2.4 from npm) is the row's proof.
// SDK-SPLIT SP8c: the GUIDE.md, skills and codemods `update` ships are the sdk's.
const ROOT = resolve(import.meta.dirname, '../../../sdk');
const NEXT: SdkRelease = { version: '9.9.9', pins: { '@wildshard/engine': 'github:project-wildshard/engine#next', '@wildshard/format': 'github:project-wildshard/shard-format#v9.0.0', three: '0.190.0', '@types/three': '0.190.0', vite: '8.3.0' } };

const pinsOf = (project: string): Record<string, string> => {
  const parsed = JSON.parse(readFileSync(resolve(project, 'package.json'), 'utf8')) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
  return { ...parsed.dependencies, ...parsed.devDependencies };
};
/** Make `project` a git repo with everything in it committed: `update --pins` refuses anything else. */
function commitRepo(project: string): void {
  const git = (...args: string[]): void => { execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: project, stdio: 'ignore' }); };
  git('init', '-q'); git('add', '.'); git('commit', '-q', '-m', 'new');
}
const writeJson = (file: string, value: unknown): void => { mkdirSync(resolve(file, '..'), { recursive: true }); writeFileSync(file, JSON.stringify(value)); };

/** A codemod that appends its own name to `codemods.log` in the repo, so a test sees which ran and in what order. */
const LOGGING_CODEMOD = `import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
export default ({ project, from, to }) => { appendFileSync(resolve(project, 'codemods.log'), \`\${import.meta.url.split('/').at(-1)} \${from}->\${to}\\n\`); return ['logged']; };
`;

/** The release a spec installs: an exact version, an `npm:@wildshard/sdk@<v>` alias, or a GitHub pin at a `v<version>` tag
 * or at the commit `tags` names. */
function versionOf(spec: string, tags: ReadonlyMap<string, string>): string {
  const alias = /^npm:@wildshard\/sdk@(.+)$/u.exec(spec)?.[1], ref = /#(.+)$/u.exec(spec)?.[1];
  if (alias !== undefined) return alias;
  if (ref === undefined) return spec;
  if (ref.startsWith('v')) return ref.slice(1);
  return [...tags].find(([, commit]) => commit === ref)?.[0].slice(1) ?? `commit-${ref}`;
}

/** A fake pnpm: `view` answers `release`; `pnpm install` installs what package.json pins (or `installs` and `three`
 * for the new sdk) under the name the repo lists the sdk as, and lays the fixture `codemods` into the new sdk. `tags`
 * stands in for `git ls-remote --tags` on the sdk's GitHub repo. */
function fakeRunner(project: string, release: SdkRelease, options: { installs?: string; three?: string; codemods?: readonly string[]; failCheck?: boolean; codemodSource?: string; tags?: ReadonlyMap<string, string>; agentFiles?: boolean } = {}): PinsRunner & { calls: string[]; lines: string[] } {
  const calls: string[] = [], lines: string[] = [], tags = options.tags ?? new Map<string, string>();
  return {
    calls, lines,
    view: spec => { calls.push(`view ${spec}`); return release; },
    tags: repo => { calls.push(`tags ${repo}`); return tags; },
    log: line => { lines.push(line); },
    run: (command, args) => {
      const verb = command === 'pnpm' ? `pnpm ${args.join(' ')}` : `sdk ${args.slice(1).join(' ')}`;
      calls.push(verb);
      if (verb === 'pnpm install') {
        const pins = pinsOf(project), name = SDK_NAMES.find(sdkName => pins[sdkName] !== undefined) ?? '@wildshard/sdk';
        const sdk = resolve(project, 'node_modules', name), wanted = versionOf(pins[name] ?? '', tags), moving = wanted === release.version;
        rmSync(resolve(project, 'node_modules'), { recursive: true, force: true });
        writeJson(resolve(sdk, 'package.json'), { name: '@wildshard/sdk', version: moving ? options.installs ?? release.version : wanted });
        if (pins.three !== undefined) writeJson(resolve(project, 'node_modules/three/package.json'), { name: 'three', version: moving ? options.three ?? pins.three : pins.three });
        // The new sdk's own GUIDE.md and skills, for a test where this CLI writes them from it.
        if (moving && options.agentFiles === true) for (const file of ['GUIDE.md', 'skills']) cpSync(resolve(ROOT, file), resolve(sdk, file), { recursive: true });
        if (moving) for (const version of options.codemods ?? []) { mkdirSync(resolve(sdk, CODEMODS_FOLDER), { recursive: true }); writeFileSync(resolve(sdk, CODEMODS_FOLDER, `${version}.mjs`), options.codemodSource ?? LOGGING_CODEMOD); }
      }
      if (verb === 'sdk check .' && options.failCheck === true) throw new Error('check fail');
      if (verb.startsWith('sdk ')) calls.push(`  codemods.log then: ${existsSync(resolve(project, 'codemods.log')) ? readFileSync(resolve(project, 'codemods.log'), 'utf8').trim().replaceAll('\n', ', ') : 'none'}`);
    },
  };
}

describe('wildshard update --pins (SA18)', () => {
  let scratch = '';
  beforeEach(() => { mkdirSync(resolve(ROOT, 'tmp'), { recursive: true }); scratch = mkdtempSync(resolve(ROOT, 'tmp', 'update-pins-')); });
  afterEach(() => { rmSync(scratch, { recursive: true, force: true }); });

  it('orders versions, prereleases before their release', () => {
    expect(['0.10.0', '0.2.4', '1.0.0-rc.10', '0.2.10', '1.0.0-rc.9', '1.0.0', '1.0.0-rc', '1.0.0-alpha', '0.2.3'].toSorted(compareVersions))
      .toEqual(['0.2.3', '0.2.4', '0.2.10', '0.10.0', '1.0.0-alpha', '1.0.0-rc', '1.0.0-rc.9', '1.0.0-rc.10', '1.0.0']);
    expect(() => compareVersions('latest', '1.0.0')).toThrow(/latest is not a version/u);
  });

  it('moves every pin the repo lists, keeps its field, and touches nothing else', () => {
    const text = `${JSON.stringify({ name: 'isle', version: '0.0.3', scripts: { check: 'wildshard check .' },
      dependencies: { '@wildshard/engine': 'github:project-wildshard/engine#old', '@wildshard/format': 'github:project-wildshard/shard-format#v0.4.6', '@wildshard/sdk': '0.2.3', 'my-lib': '1.0.0', three: '0.186.0' } }, null, 2)}\n`;
    const { text: after, moves } = movePins(text, NEXT);
    expect(JSON.parse(after)).toEqual({ ...JSON.parse(text), dependencies: { '@wildshard/engine': 'github:project-wildshard/engine#next', '@wildshard/format': 'github:project-wildshard/shard-format#v9.0.0', '@wildshard/sdk': '9.9.9', 'my-lib': '1.0.0', three: '0.190.0' } });
    expect(moves.map(move => move.name)).toEqual(['@wildshard/sdk', '@wildshard/engine', '@wildshard/format', 'three']);
    // A blender repo lists the sdk and format as dev dependencies; they stay there. vite, which the sdk pins, is not added.
    const blender = movePins(JSON.stringify({ devDependencies: { '@wildshard/format': 'x', '@wildshard/sdk': '0.2.3' } }), NEXT);
    expect(JSON.parse(blender.text)).toEqual({ devDependencies: { '@wildshard/format': 'github:project-wildshard/shard-format#v9.0.0', '@wildshard/sdk': '9.9.9' } });
    // A pin the release no longer names (engine, after SHARD-COMPAT's engine zero) is left and reported.
    const left = movePins(JSON.stringify({ dependencies: { '@wildshard/engine': 'old', '@wildshard/sdk': '9.9.9' } }), { version: '9.9.9', pins: {} });
    expect(left.moves).toEqual([{ name: '@wildshard/engine', field: 'dependencies', from: 'old', to: undefined }]);
    expect(movePins(after, NEXT)).toEqual({ text: after, moves: [] });
    // engines.node moves with the release (new writes it; .npmrc makes it strict), and a tab indent is kept.
    const tabbed = `{\n\t"engines": {\n\t\t"node": ">=24.18.0"\n\t},\n\t"dependencies": {\n\t\t"@wildshard/sdk": "0.2.3"\n\t}\n}\n`;
    const engines = movePins(tabbed, { ...NEXT, node: '>=26.0.0' });
    expect(engines.text).toBe(`{\n\t"engines": {\n\t\t"node": ">=26.0.0"\n\t},\n\t"dependencies": {\n\t\t"@wildshard/sdk": "9.9.9"\n\t}\n}\n`);
    expect(engines.moves.map(move => move.name)).toEqual(['@wildshard/sdk', 'engines.node']);
  });

  it('sets format and engine to the SDK release\'s pins in one move, either way (CP18)', () => {
    const release = { ...NEXT, pins: { ...NEXT.pins, '@wildshard/format': 'npm:@wildshard/shard-format@0.23.0', '@wildshard/engine': '0.1.70' } };
    for (const have of ['0.26.0', '0.22.0']) {
      const moved = movePins(JSON.stringify({ dependencies: { '@wildshard/sdk': '0.4.0', '@wildshard/format': `npm:@wildshard/shard-format@${have}` }, devDependencies: { '@wildshard/engine': '0.1.60' } }), release);
      const parsed = JSON.parse(moved.text) as { dependencies: Record<string, string>; devDependencies: Record<string, string> };
      expect(parsed.dependencies['@wildshard/format']).toBe('npm:@wildshard/shard-format@0.23.0');
      expect(parsed.devDependencies['@wildshard/engine']).toBe('0.1.70');
      expect(moved.moves.map(move => move.name)).toEqual(['@wildshard/sdk', '@wildshard/format', '@wildshard/engine']);
    }
  });

  it('moves a direct kit pin to the kit version carried by the SDK release', () => {
    const moved = movePins(JSON.stringify({ dependencies: { '@wildshard/sdk': '0.4.0', '@wildshard/kit': '0.1.0' } }),
      { ...NEXT, pins: { ...NEXT.pins, '@wildshard/kit': '0.2.0' } });
    expect(JSON.parse(moved.text).dependencies).toEqual({ '@wildshard/sdk': '9.9.9', '@wildshard/kit': '0.2.0' });
  });

  it('moves the cli pin to the release version with the sdk (SDK-SPLIT SP10, D5)', () => {
    const moved = movePins(JSON.stringify({ devDependencies: { '@wildshard/cli': '0.4.0', '@wildshard/sdk': '0.4.0' } }), NEXT);
    expect(JSON.parse(moved.text).devDependencies).toEqual({ '@wildshard/cli': '9.9.9', '@wildshard/sdk': '9.9.9' });
  });

  it('moves the sdk listed as @wildshard/sharddev, an npm alias or exact version, and keeps its name and form', () => {
    for (const [from, to] of [['npm:@wildshard/sdk@0.2.4', 'npm:@wildshard/sdk@9.9.9'], ['0.2.4', '9.9.9']] as const) {
      const moved = movePins(JSON.stringify({ dependencies: { '@wildshard/sharddev': from, '@wildshard/format': 'x' } }), NEXT);
      expect(JSON.parse(moved.text)).toEqual({ dependencies: { '@wildshard/sharddev': to, '@wildshard/format': NEXT.pins['@wildshard/format'] } });
      expect(moved.moves[0]).toEqual({ name: '@wildshard/sharddev', field: 'dependencies', from, to });
    }
    // A GitHub pin moves to the spec `updatePins` resolved for it (the release tag's commit).
    const github = movePins(JSON.stringify({ dependencies: { '@wildshard/sharddev': 'github:project-wildshard/sharddev#aaa' } }), NEXT, 'github:project-wildshard/sharddev#bbb');
    expect(JSON.parse(github.text)).toEqual({ dependencies: { '@wildshard/sharddev': 'github:project-wildshard/sharddev#bbb' } });
  });

  it('moves kit\'s override of the format under its real name with the format pin, as a bare version', () => {
    // shard-nalati on 0.4.33: `update --pins` moved every `>@wildshard/format` override but left
    // `@wildshard/kit>@wildshard/shard-format` at 0.74.1, so kit linked a second format and the build's named-JSON
    // provenance refused it.
    const release: SdkRelease = { version: '0.5.0', pins: { '@wildshard/format': 'npm:@wildshard/shard-format@0.78.0', '@wildshard/engine': '0.1.84', '@wildshard/kit': '0.5.0' } };
    const nalati = `${JSON.stringify({ dependencies: { '@wildshard/format': 'npm:@wildshard/shard-format@0.74.1', '@wildshard/sdk': '0.4.30', '@wildshard/kit': '0.4.30' },
      pnpm: { overrides: { '@wildshard/sdk>@wildshard/format': 'npm:@wildshard/shard-format@0.74.1', '@wildshard/kit>@wildshard/shard-format': '0.74.1',
        '@wildshard/format': 'npm:@wildshard/shard-format@0.74.1' } } }, null, 2)}\n`;
    const { text: after, moves } = movePins(nalati, release);
    expect(JSON.parse(after).pnpm.overrides).toEqual({ '@wildshard/sdk>@wildshard/format': 'npm:@wildshard/shard-format@0.78.0',
      '@wildshard/kit>@wildshard/shard-format': '0.78.0', '@wildshard/format': 'npm:@wildshard/shard-format@0.78.0' });
    expect(moves).toContainEqual({ name: '@wildshard/kit>@wildshard/shard-format', field: 'pnpm.overrides', from: '0.74.1', to: '0.78.0' });
    expect(movePins(after, release).moves).toEqual([]);
    // A GitHub format pin is already a real-name spec, so the override takes it as written.
    const github = movePins(JSON.stringify({ pnpm: { overrides: { '@wildshard/kit>@wildshard/shard-format': '0.74.1' } } }), NEXT);
    expect(JSON.parse(github.text).pnpm.overrides['@wildshard/kit>@wildshard/shard-format']).toBe(NEXT.pins['@wildshard/format']);
  });

  it('moves pnpm.overrides for the packages it moves, in the form they are written, and leaves the rest', () => {
    const format = 'github:project-wildshard/shard-format#629b9442dd9ec2298be041b322664af41c00dcd8';
    const text = `${JSON.stringify({ dependencies: { '@wildshard/format': format, '@wildshard/sdk': '0.2.4' }, pnpm: { ignoredOptionalDependencies: ['a'], overrides: {
      '@wildshard/format': format, 'some-tool>@wildshard/format': format, binaryen: 'npm:@pre-bundled/binaryen@132.0.0-patch-1', 'three@<1': '0.186.0', 'three@>=0.180': '0.186.0' } } }, null, 2)}\n`;
    const { text: after, moves } = movePins(text, NEXT);
    expect(JSON.parse(after)).toEqual({ dependencies: { '@wildshard/format': NEXT.pins['@wildshard/format'], '@wildshard/sdk': '9.9.9' }, pnpm: { ignoredOptionalDependencies: ['a'], overrides: {
      '@wildshard/format': NEXT.pins['@wildshard/format'], 'some-tool>@wildshard/format': NEXT.pins['@wildshard/format'], binaryen: 'npm:@pre-bundled/binaryen@132.0.0-patch-1', 'three@<1': '0.190.0', 'three@>=0.180': '0.190.0' } } });
    expect(moves.filter(move => move.field === 'pnpm.overrides').map(move => move.name)).toEqual(['@wildshard/format', 'some-tool>@wildshard/format', 'three@<1', 'three@>=0.180']);
    expect(movePins(after, NEXT).moves).toEqual([]);
    // An sdk override in a form it cannot move (a link, a $ reference, a GitHub pin with nothing resolved) is left and said.
    const sdkOverrides = { '@wildshard/sharddev': 'link:../sharddev', '@wildshard/sdk': '$@wildshard/sdk', 'x>@wildshard/sharddev': 'github:project-wildshard/sharddev#aaa' };
    const left = movePins(JSON.stringify({ dependencies: { '@wildshard/sdk': '0.2.4' }, pnpm: { overrides: sdkOverrides } }), NEXT);
    expect((JSON.parse(left.text) as { pnpm: unknown }).pnpm).toEqual({ overrides: sdkOverrides });
    expect(left.moves.filter(move => move.field === 'pnpm.overrides')).toEqual(Object.entries(sdkOverrides).map(([name, from]) => ({ name, field: 'pnpm.overrides', from, to: undefined })));
  });

  it('moves a GitHub commit pin of @wildshard/sharddev to the release tag\'s commit, with format in deps and overrides', async () => {
    const project = resolve(scratch, 'my-shard');
    writeShardRepo(project, 'my-shard', { empty: true });
    const parsed = JSON.parse(readFileSync(resolve(project, 'package.json'), 'utf8')) as { dependencies: Record<string, string> } & Record<string, unknown>;
    const old = 'a'.repeat(40), next = 'b'.repeat(40), between = 'c'.repeat(40), format = 'github:project-wildshard/shard-format#629b9442dd9ec2298be041b322664af41c00dcd8';
    const rest = Object.fromEntries(Object.entries(parsed.dependencies).filter(([name]) => name !== '@wildshard/sdk'));
    const manifest = { ...parsed, dependencies: { ...rest, '@wildshard/format': format, '@wildshard/sharddev': `github:project-wildshard/sharddev#${old}` }, pnpm: { overrides: { '@wildshard/format': format } } };
    writeFileSync(resolve(project, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    commitRepo(project);
    const tags = new Map([['v0.2.4', old], ['v9.9.9', next], ['v-not-a-version', between]]);
    const runner = fakeRunner(project, NEXT, { tags, codemods: ['0.2.5', '9.9.9'] });
    await updatePins(project, '9.9.9', runner);
    const after = JSON.parse(readFileSync(resolve(project, 'package.json'), 'utf8')) as { dependencies: Record<string, string>; pnpm: { overrides: Record<string, string> } };
    expect(after.dependencies['@wildshard/sharddev']).toBe(`github:project-wildshard/sharddev#${next}`);
    expect(after.dependencies['@wildshard/sdk']).toBeUndefined();
    expect(after.dependencies['@wildshard/format']).toBe(NEXT.pins['@wildshard/format']);
    expect(after.pnpm.overrides['@wildshard/format']).toBe(NEXT.pins['@wildshard/format']);
    // The old pin is v0.2.4's commit, so both codemods above it run; the tags are read once.
    expect(readFileSync(resolve(project, 'codemods.log'), 'utf8')).toBe('0.2.5.mjs 0.2.4->9.9.9\n9.9.9.mjs 0.2.4->9.9.9\n');
    expect(runner.calls.slice(0, 3)).toEqual(['tags project-wildshard/sharddev', 'view 9.9.9', 'pnpm install']);
    expect(runner.lines[0]).toBe('wildshard upgrade: @wildshard/sharddev 0.2.4 -> 9.9.9');
    expect(runner.lines.join('\n')).toMatch(/kept as a GitHub commit pin: the v9\.9\.9 tag's commit/u);
    expect(runner.lines.join('\n')).toContain(`pnpm.overrides @wildshard/format ${format} -> ${NEXT.pins['@wildshard/format'] ?? ''}`);
    expect(runner.lines.at(-1)).toBe('wildshard upgrade: on @wildshard/sdk 9.9.9, check pass');

    // A commit no release tag names: the installed sdk says which it is; with none installed, it refuses.
    execFileSync('git', ['checkout', '-q', '--', '.'], { cwd: project }); rmSync(resolve(project, 'codemods.log'), { force: true });
    const loose = { ...manifest, dependencies: { ...manifest.dependencies, '@wildshard/sharddev': `github:project-wildshard/sharddev#${between.slice(0, 7)}` } };
    writeFileSync(resolve(project, 'package.json'), `${JSON.stringify(loose, null, 2)}\n`);
    execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qam', 'loose'], { cwd: project });
    rmSync(resolve(project, 'node_modules'), { recursive: true, force: true });
    await expect(updatePins(project, '9.9.9', fakeRunner(project, NEXT, { tags }))).rejects.toThrow(/cannot tell which sdk .* is on: @wildshard\/sharddev github:project-wildshard\/sharddev#ccccccc is no release tag's commit and no sdk is installed: run pnpm install/u);
    writeJson(resolve(project, 'node_modules/@wildshard/sharddev/package.json'), { name: '@wildshard/sdk', version: '0.2.5' });
    const installed = fakeRunner(project, NEXT, { tags });
    await updatePins(project, '9.9.9', installed);
    expect(installed.lines[0]).toBe('wildshard upgrade: @wildshard/sharddev 0.2.5 -> 9.9.9');
    // The release must be tagged: a commit pin has nowhere to move otherwise.
    execFileSync('git', ['checkout', '-q', '--', '.'], { cwd: project });
    writeJson(resolve(project, 'node_modules/@wildshard/sharddev/package.json'), { name: '@wildshard/sdk', version: '0.2.5' });
    await expect(updatePins(project, '9.9.9', fakeRunner(project, NEXT, { tags: new Map([['v0.2.4', old]]) }))).rejects.toThrow(/project-wildshard\/sharddev has no tag v9\.9\.9/u);
  });

  it('writes the guide and skills itself for a sharddev-named repo moving to an sdk whose update does not know that name', async () => {
    const project = resolve(scratch, 'my-shard');
    writeShardRepo(project, 'my-shard', { empty: true });
    const parsed = JSON.parse(readFileSync(resolve(project, 'package.json'), 'utf8')) as { dependencies: Record<string, string> } & Record<string, unknown>;
    const rest = Object.fromEntries(Object.entries(parsed.dependencies).filter(([name]) => name !== '@wildshard/sdk'));
    writeFileSync(resolve(project, 'package.json'), `${JSON.stringify({ ...parsed, dependencies: { ...rest, '@wildshard/sharddev': 'npm:@wildshard/sdk@0.2.4' } }, null, 2)}\n`);
    rmSync(resolve(project, 'GUIDE.md'));
    commitRepo(project);
    const runner = fakeRunner(project, { ...NEXT, version: '0.2.5' }, { agentFiles: true });
    await updatePins(project, '0.2.5', runner);
    // No `sdk update` subprocess: this CLI wrote 0.2.5's guide; the new sdk's check still runs.
    expect(runner.calls.filter(call => call.startsWith('sdk '))).toEqual(['sdk check .']);
    expect(runner.lines).toContain('  added GUIDE.md');
    expect(readFileSync(resolve(project, 'GUIDE.md'), 'utf8')).toBe(readFileSync(resolve(ROOT, 'GUIDE.md'), 'utf8'));
  });

  it('picks the codemods above the old sdk and up to the new one, oldest first, and runs them in that order', async () => {
    const sdk = resolve(scratch, 'sdk'), project = resolve(scratch, 'repo');
    mkdirSync(resolve(sdk, CODEMODS_FOLDER), { recursive: true }); mkdirSync(project);
    for (const version of ['0.2.3', '0.2.4', '0.2.10', '0.3.0', '1.0.0']) writeFileSync(resolve(sdk, CODEMODS_FOLDER, `${version}.mjs`), LOGGING_CODEMOD);
    writeFileSync(resolve(sdk, CODEMODS_FOLDER, 'helpers.mjs'), 'throw new Error("not a codemod");\n');
    expect(codemodsBetween(sdk, '0.2.3', '0.3.0').map(file => file.split('/').at(-1))).toEqual(['0.2.4.mjs', '0.2.10.mjs', '0.3.0.mjs']);
    expect(codemodsBetween(sdk, '0.3.0', '0.3.0')).toEqual([]);
    expect(codemodsBetween(resolve(scratch, 'no-sdk'), '0.0.0', '9.0.0')).toEqual([]);
    expect(await applyCodemods(project, sdk, '0.2.3', '0.3.0')).toEqual(['  codemod 0.2.4.mjs', '    logged', '  codemod 0.2.10.mjs', '    logged', '  codemod 0.3.0.mjs', '    logged']);
    expect(readFileSync(resolve(project, 'codemods.log'), 'utf8')).toBe('0.2.4.mjs 0.2.3->0.3.0\n0.2.10.mjs 0.2.3->0.3.0\n0.3.0.mjs 0.2.3->0.3.0\n');
    writeFileSync(resolve(sdk, CODEMODS_FOLDER, '2.0.0.mjs'), 'export const notDefault = 1;\n');
    await expect(applyCodemods(project, sdk, '1.0.0', '2.0.0')).rejects.toThrow(/^upgrade: codemod 2\.0\.0\.mjs failed: it has no default export function/u);
  });

  it('moves a new repo: pins, install, codemods, then the new sdk rewrites the guide and checks', async () => {
    const project = resolve(scratch, 'my-shard');
    writeShardRepo(project, 'my-shard', { empty: true });
    commitRepo(project);
    const before = pinsOf(project), runner = fakeRunner(project, NEXT, { codemods: ['0.0.1', '9.9.9'] });
    // The repo pins the sdk this checkout is (its version); the codemod at or below it is skipped.
    await updatePins(project, '9.9.9', runner);
    // DT3a: a new repo pins oxlint at its sdk's pin; the release names no oxlint pin, so it stays put.
    expect(before.oxlint).toMatch(/^\d+\.\d+\.\d+$/u);
    expect(pinsOf(project)).toEqual({ '@wildshard/cli': '9.9.9', '@wildshard/format': NEXT.pins['@wildshard/format'], '@wildshard/sdk': '9.9.9', three: '0.190.0', '@types/three': '0.190.0', oxlint: before.oxlint });
    expect(before['@wildshard/sdk']).not.toBe('9.9.9');
    // Order: view, pins, install, codemods, then the new sdk's update and check, each seeing the codemod's edit.
    const ran = `  codemods.log then: 9.9.9.mjs ${before['@wildshard/sdk'] ?? ''}->9.9.9`;
    expect(runner.calls).toEqual(['view 9.9.9', 'pnpm install', `sdk update ${project}`, ran, 'sdk check .', ran]);
    expect(runner.lines[0]).toBe(`wildshard upgrade: @wildshard/sdk ${before['@wildshard/sdk'] ?? ''} -> 9.9.9`);
    expect(runner.lines.at(-1)).toBe('wildshard upgrade: on @wildshard/sdk 9.9.9, check pass');
    // M4: the repo is stamped as migrated to the release, before its check runs.
    expect(readStamp(project)).toBe('9.9.9');
  });

  it('runs a firing migration on a repo whose pin already says the release (bumped by hand), and stamps it (M4)', async () => {
    const project = resolve(scratch, 'my-shard');
    writeShardRepo(project, 'my-shard', { empty: true });
    const parsed = JSON.parse(readFileSync(resolve(project, 'package.json'), 'utf8')) as { dependencies: Record<string, string> } & Record<string, unknown>;
    const { wildshard: _stamp, ...unstamped } = parsed;
    writeFileSync(resolve(project, 'package.json'), `${JSON.stringify({ ...unstamped, dependencies: { ...parsed.dependencies, '@wildshard/sdk': '9.9.9' } }, null, 2)}\n`);
    writeFileSync(resolve(project, 'old-layout.txt'), 'the old layout\n');
    commitRepo(project);
    // A migration from 0.5.0 on: pending while old-layout.txt is there; it moves it and leaves one manual step.
    const codemodSource = `import { existsSync, renameSync } from 'node:fs';
import { resolve } from 'node:path';
export const title = 'the old layout moves';
export const guide = 'migrate-9-9-9';
export const pending = ({ project }) => existsSync(resolve(project, 'old-layout.txt')) ? 'old-layout.txt exists' : undefined;
export default ({ project, from, to }) => { renameSync(resolve(project, 'old-layout.txt'), resolve(project, 'new-layout.txt')); return { lines: [\`old-layout.txt -> new-layout.txt (\${from}->\${to})\`], manual: ['scripts/ci.mjs:3 still names old-layout.txt: drop it'] }; };
`;
    const runner = fakeRunner(project, NEXT, { codemods: ['9.9.9'], codemodSource });
    await updatePins(project, '9.9.9', runner);
    expect(existsSync(resolve(project, 'new-layout.txt'))).toBe(true);
    expect(runner.lines).toEqual(expect.arrayContaining([
      'wildshard upgrade: @wildshard/sdk 9.9.9 -> 9.9.9',
      '  codemod 9.9.9.mjs: the old layout moves\n    old-layout.txt -> new-layout.txt (9.9.9->9.9.9)\nManual steps (no script can make these edits safely; do each, then run check):\n  9.9.9  scripts/ci.mjs:3 still names old-layout.txt: drop it',
    ]));
    expect(readStamp(project)).toBe('9.9.9');
    expect(runner.lines.at(-1)).toBe('wildshard upgrade: on @wildshard/sdk 9.9.9, check pass');
    // Done once: the same move again (committed) finds nothing pending.
    execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'add', '-A'], { cwd: project });
    execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'upgraded'], { cwd: project });
    const again = fakeRunner(project, NEXT, { codemods: ['9.9.9'], codemodSource });
    await updatePins(project, '9.9.9', again);
    expect(again.lines).toContain('  no codemods between 9.9.9 and 9.9.9');
  });

  it('refuses a downgrade, another package manager, a wrong install and a failed check, each as update-pins', async () => {
    const project = resolve(scratch, 'my-shard');
    writeShardRepo(project, 'my-shard', { empty: true });
    commitRepo(project);
    const now = pinsOf(project)['@wildshard/sdk'] ?? '', manifest = readFileSync(resolve(project, 'package.json'), 'utf8');
    await expect(updatePins(project, '0.0.0', fakeRunner(project, { version: '0.0.0', pins: {} }))).rejects.toThrow(new RegExp(`is on @wildshard/sdk ${now.replaceAll('.', '\\.')}, newer than 0\\.0\\.0; upgrade moves forward only`, 'u'));
    // Each failure before the codemods finish puts package.json back and installs the old sdk again.
    for (const [options, refusal] of [
      [{ installs: '9.9.8' }, /pnpm installed @wildshard\/sdk 9\.9\.8, not 9\.9\.9/u],
      [{ three: '0.186.0' }, /sdk 9\.9\.9 pins three 0\.190\.0, but 0\.186\.0 is installed/u],
      [{ codemods: ['9.9.9'], codemodSource: 'export default () => { throw new Error("no such file"); };\n' }, /codemod 9\.9\.9\.mjs failed: no such file/u],
    ] as const) {
      const runner = fakeRunner(project, NEXT, options);
      const failed = await updatePins(project, '9.9.9', runner).then(() => 'resolved', String);
      expect(failed).toMatch(refusal);
      expect(failed).toContain(`package.json and pnpm-lock.yaml are back on @wildshard/sdk ${now}`);
      expect(readFileSync(resolve(project, 'package.json'), 'utf8')).toBe(manifest);
      expect(runner.calls).toEqual(['view 9.9.9', 'pnpm install', 'pnpm install']);
    }
    // After the codemods, the pins stay moved and the failure says what to run.
    await expect(updatePins(project, '9.9.9', fakeRunner(project, NEXT, { failCheck: true }))).rejects.toThrow(/the pins moved to @wildshard\/sdk 9\.9\.9, but check failed/u);
    expect(pinsOf(project)['@wildshard/sdk']).toBe('9.9.9');
    // A repo whose pin and install disagree (a half-done move) must install first, so no codemod is skipped.
    writeFileSync(resolve(project, 'package.json'), manifest);
    await expect(runCli(['update', project, '--pins=9.9.9'])).rejects.toThrow(new RegExp(`pins @wildshard/sdk ${now.replaceAll('.', '\\.')} but has 9\\.9\\.9 installed[\\s\\S]*\\[update-pins\\]`, 'u'));
    const parsed = JSON.parse(manifest) as Record<string, unknown>;
    writeFileSync(resolve(project, 'package.json'), JSON.stringify({ ...parsed, packageManager: 'npm@11.0.0' }));
    await expect(runCli(['update', project, '--pins=9.9.9'])).rejects.toThrow(/names npm@11\.0\.0 as its package manager[\s\S]*\[update-pins\] fix: .*GUIDE\.md#update-pins/u);
    writeFileSync(resolve(project, 'package.json'), JSON.stringify({ ...parsed, dependencies: { '@wildshard/sdk': 'link:../sdk' } }));
    await expect(runCli(['update', project, '--pins'])).rejects.toThrow(/cannot tell which sdk .* is on: pin @wildshard\/sdk to a version, an npm:@wildshard\/sdk@<version> alias or a github: commit \(not link:\.\.\/sdk\)[\s\S]*\[update-pins\]/u);
  });

  it('refuses a dirty repo, or one not in git, before it views, writes or installs anything', async () => {
    const project = resolve(scratch, 'my-shard');
    writeShardRepo(project, 'my-shard', { empty: true });
    const manifest = readFileSync(resolve(project, 'package.json'), 'utf8');
    // Not in git: here the scratch folder sits in sharddev's ignored tmp/, so package.json is tracked by no repo; with a
    // ceiling above it, git finds no repo at all. Both refuse as update-pins-no-git.
    for (const ceiling of [undefined, scratch]) {
      if (ceiling !== undefined) vi.stubEnv('GIT_CEILING_DIRECTORIES', ceiling);
      const runner = fakeRunner(project, NEXT);
      await expect(runCli(['update', project, '--pins=9.9.9'])).rejects.toThrow(/^upgrade: .* is not in a git repo with its package\.json committed[\s\S]*\[update-pins-no-git\] fix: .*\(GUIDE\.md#update-pins-no-git\)$/u);
      await expect(updatePins(project, '9.9.9', runner)).rejects.toThrow(/is not in a git repo/u);
      expect(runner.calls).toEqual([]);
      vi.unstubAllEnvs();
    }
    commitRepo(project);
    // An edited tracked file, then an untracked one: each refuses, and nothing is written.
    for (const dirty of [() => { writeFileSync(resolve(project, 'README.md'), 'my notes\n'); }, () => { writeFileSync(resolve(project, 'notes.txt'), 'wip\n'); }]) {
      execFileSync('git', ['checkout', '-q', '--', '.'], { cwd: project }); rmSync(resolve(project, 'notes.txt'), { force: true });
      dirty();
      const runner = fakeRunner(project, NEXT);
      await expect(updatePins(project, '9.9.9', runner)).rejects.toThrow(/^upgrade: .* has uncommitted changes/u);
      expect(runner.calls).toEqual([]);
      // An author who hides untracked files from git status is refused all the same.
      vi.stubEnv('GIT_CONFIG_COUNT', '1'); vi.stubEnv('GIT_CONFIG_KEY_0', 'status.showUntrackedFiles'); vi.stubEnv('GIT_CONFIG_VALUE_0', 'no');
      await expect(updatePins(project, '9.9.9', runner)).rejects.toThrow(/has uncommitted changes/u);
      vi.unstubAllEnvs();
      await expect(runCli(['update', project, '--pins=9.9.9'])).rejects.toThrow(/has uncommitted changes[\s\S]*\[update-pins-dirty\] fix: Commit or stash your changes, then run `wildshard upgrade` again\. \(GUIDE\.md#update-pins-dirty\)$/u);
      expect(readFileSync(resolve(project, 'package.json'), 'utf8')).toBe(manifest);
    }
    // No git on PATH: its own words, under the update-pins catch-all, not "put the repo in git".
    vi.stubEnv('PATH', '');
    await expect(runCli(['update', project, '--pins=9.9.9'])).rejects.toThrow(/^upgrade: git not found[\s\S]*\[update-pins\] fix:/u);
    vi.unstubAllEnvs();
    // Ignored files (node_modules, build output) are not dirt.
    rmSync(resolve(project, 'notes.txt'), { force: true });
    writeJson(resolve(project, 'node_modules/left-over/package.json'), {});
    await updatePins(project, '9.9.9', fakeRunner(project, NEXT));
    expect(pinsOf(project)['@wildshard/sdk']).toBe('9.9.9');
  });

  it('parses --pins and --pins=<version> as flags beside [dir]', async () => {
    const project = resolve(scratch, 'my-shard');
    writeShardRepo(project, 'my-shard', { empty: true });
    for (const args of [['--pins='], ['--pins', '--pins=1.0.0'], [project, 'extra', '--pins'], ['-x', '--pins']]) {
      await expect(runCli(['update', ...args])).rejects.toThrow(/usage: wildshard update \[dir\] \[--guide <path>\] \[--pins\[=<version>\]\]/u);
    }
    await expect(runCli(['update', '--pins', '0.2.4'])).rejects.toThrow(/name a version as --pins=0\.2\.4/u);
    // M4: `upgrade [version] [dir]`, each at most once, no flags.
    for (const args of [['1.0.0', '2.0.0'], [project, 'extra'], ['--pins'], ['latest', '1.0.0']]) {
      await expect(runCli(['upgrade', ...args])).rejects.toThrow(/usage: wildshard upgrade \[version\] \[dir\]/u);
    }
  });

  it('every shipped codemod is named for a version, exports a function, and leaves a new repo as it was', async () => {
    const folder = resolve(ROOT, CODEMODS_FOLDER), entries = readdirSync(folder);
    for (const file of entries.filter(name => name.endsWith('.d.mts'))) expect(entries).toContain(file.replace('.d.mts', '.mjs'));
    // A `<v>.none.json` (the codemod gate's "no migration needed" note) runs nothing; codemodFiles skips it too.
    const files = entries.filter(name => !name.endsWith('.d.mts') && !name.endsWith('.none.json'));
    expect(files.length).toBeGreaterThan(0);
    const project = resolve(scratch, 'my-shard');
    writeShardRepo(project, 'my-shard', { empty: true });
    const before = readFileSync(resolve(project, 'package.json'), 'utf8');
    for (const file of files) {
      expect(file).toMatch(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?\.mjs$/u);
      const version = file.slice(0, -'.mjs'.length);
      // A migration from 0.5.0 on names its title after its file (M4).
      expect((await applyCodemods(project, ROOT, '0.0.0', version)).some(line => line === `  codemod ${file}` || line.startsWith(`  codemod ${file}: `)), file).toBe(true);
    }
    expect(readFileSync(resolve(project, 'package.json'), 'utf8')).toBe(before);
    expect((JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')) as { files: string[] }).files).toContain(CODEMODS_FOLDER);
  });
});

describe('sdkReleaseOf', () => {
  it('pins the engine at the sdk\'s exact dev pin, not its peer range', () => {
    const release = sdkReleaseOf({ version: '0.4.26', peerDependencies: { '@wildshard/engine': '*', three: '0.186.0' },
      dependencies: { '@wildshard/format': 'npm:@wildshard/shard-format@0.70.0' }, devDependencies: { '@wildshard/engine': '0.1.73-next.505d779e' } });
    expect(release?.pins['@wildshard/engine']).toBe('0.1.73-next.505d779e');
    expect(release?.pins.three).toBe('0.186.0');
    expect(release?.pins['@wildshard/format']).toBe('npm:@wildshard/shard-format@0.70.0');
  });
  it('keeps an exact peer pin and refuses a record with no version', () => {
    expect(sdkReleaseOf({ version: '0.4.20', peerDependencies: { '@wildshard/engine': '0.1.60' }, devDependencies: { '@wildshard/engine': '0.1.61' } })?.pins['@wildshard/engine']).toBe('0.1.60');
    expect(sdkReleaseOf({ peerDependencies: {} })).toBeUndefined();
  });
});
