// oxlint-disable-next-line import/no-nodejs-modules -- Scaffolding owns only a fresh author directory.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
// oxlint-disable-next-line import/no-nodejs-modules -- Asks npm which sdk and cli releases a new repo can install.
import { execFileSync } from 'node:child_process';
// oxlint-disable-next-line import/no-nodejs-modules -- Resolve files beneath the new project root.
import { resolve } from 'node:path';
import { encodeCanonicalJson } from './immutable';
import { writeHandwrittenSource } from './handwritten';
import { syncAgentFiles } from './agentFiles';
import { AUTHOR_LINT_CONFIG } from './authorLint';
import { writeStamp } from './migrations';

/**
 * SA39 (J319): generators may install any npm package, so a dependency's install scripts run only when listed here.
 * pnpm 10 runs none by default. `allowBuilds` is the list our pinned pnpm 10.34.9 reads and `pnpm approve-builds` writes;
 * pnpm 10.21 ignores it and so runs none at all. Nothing a new shard installs needs a script today: the list starts empty.
 * The pnpm pin itself is in the `package.json` SA16 writes. Proved by hand (SA39 receipt): an unlisted postinstall
 * never ran and `pnpm ignored-builds` named it; `esbuild: true` let esbuild's run.
 */
export const INSTALL_SCRIPT_POLICY = `packages:
  - .

# Install scripts (SA39): a dependency runs its preinstall, install or postinstall
# script only when it is listed \`true\` below. Wildshard's own packages need none.
# pnpm skips any other package's script and names it after \`pnpm install\`; allow
# one with \`pnpm approve-builds\` (or \`name: true\` here) only if you trust it.
# pnpm 10.34 or later reads this list; pnpm 10.0 to 10.33 runs no script at all;
# pnpm 9, npm and yarn run every script, so install with pnpm 10.34 or later.
allowBuilds: {}
`;

/** Write the project's pnpm install-script allowlist. */
function writeInstallScriptPolicy(project: string): void {
  writeFileSync(resolve(project, 'pnpm-workspace.yaml'), INSTALL_SCRIPT_POLICY);
}

/** SA16 (J314, J317): `new --template <name>`. `scene` (AP37a) is the starter template's three.js scene module
 * (`src/shards/starter`, AP15). TEMPLATE-E2E TR-2 (J434): the starter and the hand-written seed are the templates, and `new`
 * starts from the starter, the simpler; the legacy Template (`sdk`, sharddev's `_template`) is retired. SS5 (J341): a shard is TypeScript
 * three.js scene source, and Blender makes the models it loads. */
export const TEMPLATES = ['scene'] as const;
export type TemplateName = (typeof TEMPLATES)[number];
/** What `writeShardRepo` can still lay out. `blender` is the retired hand-written shape (shard-format's
 * `blender-template`, a shard file folder held by hand): `new` refuses it, but repos made that way still check and upload,
 * so tests keep making one to prove that. */
export type RepoShape = TemplateName | 'blender';
/** The template `new` makes with no flag. */
export const DEFAULT_TEMPLATE: TemplateName = 'scene';
/** J317: a repo with one shard keeps its shard source at `src/`. */
export const SHARD_SOURCE_FOLDER = 'src';

/** The template named by `--template`, or a refusal, thrown before anything is written. */
export function templateNamed(name: string): TemplateName {
  if (name === 'blender') throw new Error('new: --template blender is retired: a shard is TypeScript three.js scene source, and Blender makes the .glb models that code loads; leave out --template. Repos made with it still check and upload');
  if (name === 'sdk') throw new Error('new: --template sdk is retired: the legacy Template is gone; leave out --template for the starter template, a three.js scene module. Repos made with it still check and upload');
  const found = TEMPLATES.find(template => template === name);
  if (found === undefined) throw new Error(`new: unknown template ${name}: leave out --template, or pass --template scene`);
  return found;
}

function assertTarget(project: string, slug: string): void {
  if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u.test(slug) || existsSync(project)) throw new Error('new requires a fresh directory and kebab-case slug');
}

/** The installed sdk's own package.json: its version and the exact specs it pins for engine, shard-format and three. */
const SDK_PACKAGE: string = resolve(import.meta.dirname, '../../package.json');
interface SdkPackage { readonly version: string; readonly node: string; readonly dependencies: Readonly<Record<string, string>> }
function sdkPackage(): SdkPackage {
  const parsed: unknown = JSON.parse(readFileSync(SDK_PACKAGE, 'utf8'));
  if (typeof parsed !== 'object' || parsed === null || !('version' in parsed) || typeof parsed.version !== 'string'
    || !('dependencies' in parsed) || typeof parsed.dependencies !== 'object' || parsed.dependencies === null) throw new Error('new: the installed @wildshard/sdk has no package.json version');
  const dependencies: Record<string, string> = {};
  for (const [name, spec] of Object.entries(parsed.dependencies)) if (typeof spec === 'string') dependencies[name] = spec;
  // SDK-SPLIT SP10: a new repo pins @wildshard/cli (the `wildshard` command, which brings build, upload, dev and the
  // engine) at the sdk's own version (D5, one release version), never the engine directly.
  dependencies['@wildshard/cli'] = parsed.version;
  // SA8: `three` is the sdk's peer, pinned exact; a repo lists it at that pin like the others (dependencies win, as in updatePins).
  const peers: unknown = 'peerDependencies' in parsed ? parsed.peerDependencies : undefined;
  if (typeof peers === 'object' && peers !== null) for (const [name, spec] of Object.entries(peers)) if (typeof spec === 'string') dependencies[name] ??= spec;
  const node = 'engines' in parsed && typeof parsed.engines === 'object' && parsed.engines !== null && 'node' in parsed.engines && typeof parsed.engines.node === 'string' ? parsed.engines.node : undefined;
  if (node === undefined) throw new Error('new: the installed @wildshard/sdk names no Node engine');
  return { version: parsed.version, node, dependencies };
}
/** What a shard repo lists besides the sdk library (grill Q12, Q13; SDK-SPLIT SP10): the CLI, shard-format and `three`
 * (sdk's peer). Each is pinned exactly as the installed sdk pins it, so the repo installs one copy. The engine comes in
 * through the CLI (dev's local game and sim tests); the repo never pins it. */
// SHARD-COMPAT CP18: and `@types/three` at the sdk's pin, so a new repo's `tsc` finds three's types (the mini, 11-21).
// DEV-TOOLS DT3a: and `oxlint` at the sdk's pin, the one its lint base (lint/author.json) is written for: `pnpm lint`.
export const REPO_DEPENDENCIES = ['@wildshard/cli', '@wildshard/format', 'three', '@types/three', 'oxlint'] as const;

/** What a hand-written repo lists (J314): no code imports anything, so the CLI (`@wildshard/cli`, for `wildshard check`
 * and `upload`), shard-format (`shard-format pack` and `validate`) and the sdk (the release `update --pins` reads), as dev
 * dependencies; no three. */
export const HANDWRITTEN_DEPENDENCIES = ['@wildshard/cli', '@wildshard/format'] as const;

/** The versions npm lists for a package, or undefined when the registry can't be read (offline). */
export type PublishedVersions = (name: string) => readonly string[] | undefined;
const listed = new Map<string, readonly string[] | undefined>();
/** npm's versions of a package, read once per process: a test that asks after `wildshard new` sees what the pin saw. */
export function registryVersions(name: string): readonly string[] | undefined {
  if (!listed.has(name)) {
    let versions: readonly string[] | undefined;
    try {
      const parsed: unknown = JSON.parse(execFileSync('pnpm', ['view', name, 'versions', '--json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 30_000 }));
      versions = Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === 'string') : typeof parsed === 'string' ? [parsed] : undefined;
    } catch { versions = undefined; }
    listed.set(name, versions);
  }
  return listed.get(name);
}
function newer(a: string, b: string): number {
  const parts = (version: string): number[] => version.split(/[.-]/u).slice(0, 3).map(Number);
  const [x, y] = [parts(a), parts(b)];
  for (let index = 0; index < 3; index++) if ((x[index] ?? 0) !== (y[index] ?? 0)) return (x[index] ?? 0) - (y[index] ?? 0);
  return 0;
}
/** The release a new repo pins the sdk and the cli at (TEMPLATE-E2E TC-NE5): the running sdk's own version when npm has
 * both at it, else the newest release npm has both at. A source checkout's version may be one npm never got (the cli first
 * shipped at 0.4.0, so a starter made on 0.3.9 pinned a cli nobody could install). Offline, the sdk's version stands. */
export function releasePin(version: string, sdkVersions: readonly string[] | undefined, cliVersions: readonly string[] | undefined): string {
  if (sdkVersions === undefined || cliVersions === undefined) return version;
  const both = sdkVersions.filter(each => cliVersions.includes(each) && !each.includes('-'));
  if (both.includes(version)) return version;
  // A version newer than every sdk on npm is a release being cut (its own publish brings both packages), not a gap.
  if (sdkVersions.every(each => newer(version, each) > 0)) return version;
  const latest = [...both].sort(newer).at(-1);
  if (latest === undefined) throw new Error(`new: npm has no release of both @wildshard/sdk and @wildshard/cli to pin (this sdk is ${version})`);
  return latest;
}

const FIRST_SHARD_VERSION = '0.0.1';

/** A new repo's package.json: the shard's slug, SA39's pnpm pin, and each Wildshard package pinned exactly. */
export function repoPackageJson(slug: string, template: RepoShape = DEFAULT_TEMPLATE, published: PublishedVersions = registryVersions, scene: boolean = template !== 'blender'): string {
  const sdk = sdkPackage(), release = releasePin(sdk.version, published('@wildshard/sdk'), published('@wildshard/cli'));
  const dependencies: Record<string, string> = { '@wildshard/sdk': release };
  for (const name of template === 'blender' ? HANDWRITTEN_DEPENDENCIES : REPO_DEPENDENCIES) {
    const spec = name === '@wildshard/cli' ? release : sdk.dependencies[name];
    if (spec === undefined) throw new Error(`new: the installed @wildshard/sdk does not pin ${name}`);
    dependencies[name] = spec;
  }
  const sorted = Object.fromEntries(Object.entries(dependencies).sort(([a], [b]) => a.localeCompare(b)));
  // AP22, AP37b: a scene-module repo gets `pnpm watch` (each saved edit swapped into the running page); the Template is one
  // too now (AP36), and so is `--empty` (A9). The retired hand-written shape has no scene to watch.
  // DT3a: a code repo runs its author lint alone with `pnpm lint` (the sdk's base; no engine installed).
  const scripts = scene ? { check: 'wildshard check .', lint: `oxlint -c ${AUTHOR_LINT_CONFIG} src`, watch: 'wildshard watch .' } : { check: 'wildshard check .' };
  // `version` is what `wildshard upload` sends (provenance.ts reads the nearest package.json).
  return `${JSON.stringify({ name: slug, version: FIRST_SHARD_VERSION, private: true, type: 'module', packageManager: 'pnpm@10.34.9',
    engines: { node: sdk.node }, scripts, [template === 'blender' ? 'devDependencies' : 'dependencies']: sorted }, null, 2)}\n`;
}

const TSCONFIG = `${JSON.stringify({
  // The author build bundles src/ (extensionless relative imports), as sharddev's own tsconfig does.
  compilerOptions: { target: 'esnext', module: 'esnext', moduleResolution: 'bundler', strict: true, noEmit: true, skipLibCheck: true,
    resolveJsonModule: true, allowImportingTsExtensions: true },
  include: ['src/**/*.ts'],
}, null, 2)}\n`;
const GITIGNORE = `node_modules/
# Build output: the built folder and <slug>.shardfile. Never commit it.
out/
tmp/
.DS_Store
`;
// Exact versions for every package an author adds, and refuse a Node older than the sdk's.
const NPMRC = `save-exact=true
engine-strict=true
`;

const HANDWRITTEN_LAYOUT = `- \`src/\` is the shard source, written by hand: a shard file folder.
  \`shard.json\` is its index, \`sections/\` the JSON you edit, \`blobs/\` the
  baked files (Blender models, textures, scripts) named by their hash, and
  \`mounts/\` what the boot reads first. \`wildshard check .\`
  runs \`shard-format pack\`, which settles every hash and size the sections
  measure, and validates the whole folder. A changed blob is a new file under
  its new hash, with every row that names it updated.
- \`package.json\` pins \`@wildshard/cli\` (the \`wildshard\` command), the sdk
  and shard-format exactly; nothing here imports code, so no three.js. Its
  \`version\` is the version \`wildshard upload\` sends.`;

function repoReadme(slug: string, template: RepoShape, empty: boolean): string {
  const handwritten = template === 'blender' && !empty;
  const world = empty ? 'a bare scene (`--empty`): blue sky, flat green ground, a sun' : template === 'scene' ? 'the starter template, a three.js scene module'
    : 'the hand-written Blender template (`blender-template`)';
  const files = empty ? '`identity.json` (the slug and name) and\n  `generators/` (`shard.ts` defines the shard, `world.ts` builds its scene;\n  `wildshard watch .` shows each save)'
    : '`identity.json` (the slug and name),\n  `generators/` (a file per region: `world.ts`, `yard.ts` and `garden.ts` the Hollow,\n  `meadow.ts`, `thicket.ts`, `bog.ts`, `quarry.ts`, `ridge.ts` and `downs.ts` the six round it; a file per mechanic:\n  `play.ts` the braziers, gates, lever, chest, rack and lift, `creatures.ts` and `fights.ts` the camps and fights,\n  `quests.ts` and `gameplay.ts` the quests and talks, `finds.ts` the finds; GUIDE.md section 2b lists them all;\n  `wildshard watch .` shows each save) and\n  `proof.json` (the proof tape `check` plays)';
  const layout = handwritten ? HANDWRITTEN_LAYOUT : `- \`src/\` is the shard source: \`shard.config.ts\` (the build entry), ${files}.
- \`package.json\` pins \`@wildshard/cli\` (the \`wildshard\` command), the
  \`@wildshard/sdk\` library, shard-format and \`three\` exactly; its \`version\`
  is the version \`wildshard upload\` sends.`;
  return `# ${slug}

A Wildshard **shard source**, started by \`wildshard new\` from ${world}.
\`wildshard check .\` builds it into one **shard file**, and \`wildshard upload\`
sends that file to a channel.

Start with \`GUIDE.md\`, the author's manual: section 1 is the loop (new, dev,
check, hero, upload), section 2 this layout. The \`wildshard\` skill in
\`.claude/skills/\` gives an agent the same loop; its siblings there make a
model from a picture (\`wildshard-mockup-to-model\`), refresh the hero and
proof tape (\`wildshard-goldens\`) and move to a newer sdk
(\`wildshard-upgrade\`).

\`\`\`sh
pnpm install
pnpm exec wildshard dev .
pnpm exec wildshard check .
\`\`\`

${layout}
- \`out/\` is build output. Never edit or commit it.
`;
}

/** The installed sdk's author lint base (lint/author.json), as a shard repo's config extends it. */
export const AUTHOR_LINT_BASE = './node_modules/@wildshard/sdk/lint/author.json';

/**
 * TEMPLATE-E2E TC-NE4 (NEW-SHARD-E2E F4): a new repo carries `.oxlintrc.author.json`, so `wildshard check .` lints from
 * the first command instead of skipping. Meta DEV-TOOLS DT3a (Jake D5, D6): it extends the sdk's base, which holds the
 * author rules (the sdk's own plugin; no engine installed), with an empty overrides block, since no shard turns an author
 * rule off. oxlint does not inherit `ignorePatterns` through `extends`, so they stay here; oxlint comes with the sdk.
 */
export function repoAuthorLint(): string {
  return `{
  // The author lint: every rule is in the sdk's base (@wildshard/sdk/lint/author.json); a shard turns none off.
  "extends": [${JSON.stringify(AUTHOR_LINT_BASE)}],
  // oxlint does not inherit ignorePatterns through extends.
  "ignorePatterns": ["**/*.generated.*", "node_modules/", "out/", "dist/", "public/", "src/static/", "docs/"],
  "overrides": []
}
`;
}

/** Write the repo files around a shard source at `src/`: package.json, tsconfig, ignores, README, and the agent files
 * (GUIDE.md, the four skills, their `.agents/skills` links, AGENTS.md and CLAUDE.md; SA28). */
function writeRepoFiles(project: string, slug: string, template: RepoShape, empty: boolean): void {
  writeFileSync(resolve(project, 'package.json'), repoPackageJson(slug, empty ? DEFAULT_TEMPLATE : template, registryVersions, empty || template !== 'blender'));
  // SDK 0.5.0 M5: the source `new` writes is this sdk's layout, so the repo starts migrated to it (migrations.ts).
  writeStamp(project, sdkPackage().version);
  // A hand-written repo holds no TypeScript to check.
  if (template !== 'blender' || empty) writeFileSync(resolve(project, 'tsconfig.json'), TSCONFIG);
  writeFileSync(resolve(project, '.gitignore'), GITIGNORE);
  writeFileSync(resolve(project, '.npmrc'), NPMRC);
  writeFileSync(resolve(project, 'README.md'), repoReadme(slug, template, empty));
  writeInstallScriptPolicy(project);
  if (template !== 'blender' || empty) writeFileSync(resolve(project, AUTHOR_LINT_CONFIG), repoAuthorLint());
  syncAgentFiles(project);
}

/** AP37a: copy the starter template's scene module (AP15) into `source` under this project's identity. Its only source is
 * three.js: `generators/world.ts` builds the scene, `wildshard build` compiles it, `wildshard watch` streams each save. */
function writeSceneSource(source: string, slug: string, name: string): void {
  // The host-owned CLI bundle defines dirname as its installed source directory.
  const scene = resolve(import.meta.dirname, '../shards/starter');
  cpSync(scene, source, { recursive: true, errorOnExist: true, force: false,
    // The template's captured card and hero stamp are its own art: a new project wears a generated card until its author
    // captures one (NEW-SHARD-E2E F28), never another shard's.
    filter: from => !/\.(?:test|spec)\.[cm]?[jt]sx?$/u.test(from) && from !== resolve(scene, 'public') && from !== resolve(scene, 'out') && from !== resolve(scene, 'package.json') && from !== resolve(scene, 'card') && from !== resolve(scene, 'hero.json') });
  // TEMPLATE-E2E TC-NE5, TR-2, TR-12: the starter's proof tape (a walk from spawn to the hut door, which files `hut.visit`,
  // then on to brazier A and through the gate it opens, which files the template's first-light quest) lives
  // beside this module, not in the shard, so editing it never makes the template's captured hero stale; `check .` plays it.
  // SF23: the template plays its own piano set, named for its slug (`static/assets/<slug>/music/<slug>-piano/`, listed in
  // mounts.json); world.music({ own: true }) names the set for this project's slug, so the copy's folder and rows follow it
  renameOwnScoreSet(source, templateSlug(scene), slug);
  cpSync(resolve(import.meta.dirname, 'starter-proof.json'), resolve(source, 'proof.json'));
  writeFileSync(resolve(source, 'identity.json'), encodeCanonicalJson({ slug, name, author: 'Local author', revision: 1, seed: 357 }));
  // TR-12: the scene is the cleanroom's (\`world.ts\`) plus what the player uses in it (\`play.ts\`) and fights (TR-12b,
  // \`creatures.ts\`); \`extend\` adds the quests, talks, rack and fights (\`gameplay.ts\`, \`fights.ts\`)
  writeFileSync(resolve(source, 'generators/shard.ts'), `import { defineShard } from '@wildshard/sdk/scene/shard';\nimport identity from '../identity.json' with { type: 'json' };\nimport { DECISIONS, fightPosts } from './fights';\nimport { gameplay } from './gameplay';\nimport { buildLandings } from './landings';\nimport { buildHollow } from './play';\n\n/** This shard: the scene \`world.ts\`, \`play.ts\` and \`creatures.ts\` build, the quest beats \`landings.ts\` lands and each fight's respawn post (\`fights.ts\`), under this project's identity, with the quests, talks, rack and fights \`gameplay.ts\` adds and the Warden's decision script (\`behaviour/warden.as\`). */\nexport const shard = defineShard(identity, (world) => { buildHollow(world); buildLandings(world); fightPosts(world); }, { extend: gameplay, decisions: DECISIONS });\n`);
  writeFileSync(resolve(source, 'shard.config.ts'), `// The shard is one three.js scene module: \`generators/world.ts\`. \`wildshard build\` runs it as the generator;\n// \`wildshard watch\` reads its describe() and streams each saved edit to a running page.\nimport { shard } from './generators/shard';\n\nexport const generate: typeof shard = shard;\n// oxlint-disable-next-line import/no-default-export -- The author CLI executes this project entry.\nexport default generate;\n/** The decision scripts' AssemblyScript line budget (behaviour/warden.as). */\nexport const buildOptions = { asLineCeiling: 100 };\n`);
}

/** The template's own slug: the one folder its `static/assets/` holds. */
function templateSlug(scene: string): string {
  const [only, ...more] = readdirSync(resolve(scene, 'static/assets'));
  if (only === undefined || more.length > 0) throw new Error(`new: the template at ${scene} needs exactly one static/assets/<slug>/ folder`);
  return only;
}

/** SF23: move a copied template's own score set (`static/assets/<from>/music/<from>-<style>/`) and its mounts.json rows to
 * `slug`, so the set a scene's `world.music({ own: true })` names for this project is where its files are. */
function renameOwnScoreSet(source: string, from: string, slug: string): void {
  const folder = resolve(source, 'static/assets', from), mountsPath = resolve(source, 'mounts.json');
  const destination = resolve(source, 'static/assets', slug);
  if (folder === destination || !existsSync(folder)) return;
  const music = resolve(folder, 'music');
  for (const name of existsSync(music) ? readdirSync(music) : []) {
    if (name.startsWith(`${from}-`)) renameSync(resolve(music, name), resolve(music, `${slug}${name.slice(from.length)}`));
  }
  renameSync(folder, destination);
  if (!existsSync(mountsPath)) return;
  const mounts = JSON.parse(readFileSync(mountsPath, 'utf8')) as { version: number; outputs: Record<string, string[]> };
  const moved = (url: string): string => url.replace(`/assets/${from}/music/${from}-`, `/assets/${slug}/music/${slug}-`).replace(`/assets/${from}/`, `/assets/${slug}/`);
  const outputs = Object.fromEntries(Object.entries(mounts.outputs).map(([key, urls]) => [key === from ? slug : key, urls.map(moved)]));
  writeFileSync(mountsPath, encodeCanonicalJson({ ...mounts, outputs }));
}

/** A9: `new --empty`'s source, a bare scene shard (`empty-scene/`): `defineShard` over one `generators/world.ts` with a
 * blue sky, flat green ground, a hemisphere light, a sun and the spawn, under this project's identity. */
function writeEmptySceneSource(source: string, slug: string, name: string): void {
  cpSync(resolve(import.meta.dirname, 'empty-scene'), source, { recursive: true, errorOnExist: true, force: false });
  writeFileSync(resolve(source, 'identity.json'), encodeCanonicalJson({ slug, name, author: 'Local author', revision: 1, seed: 1 }));
}

/** Write the runtime-free bare shard file source (`emptyShardfile`, no scene) into `source`: the sdk API's fixture. */
function writeEmptySource(source: string, slug: string): void {
  for (const folder of ['generators', 'data', 'behaviour', 'assets']) mkdirSync(resolve(source, folder), { recursive: true });
  const identity = encodeCanonicalJson({ slug, name: slug, author: 'Local author', revision: 1, seed: 1 }).trim();
  // TC-NE4: build-time TypeScript lives in generators/ (the author lint refuses it in data/, which holds JSON rows).
  writeFileSync(resolve(source, 'generators/card.ts'), `/** Build-time identity; add authored level metadata here as the world grows. */\nexport const IDENTITY = ${identity};\n`);
  writeFileSync(resolve(source, 'generators/product.ts'), `import { emptyShardfile } from '@wildshard/sdk/author';\nimport { IDENTITY } from './card';\n\n/** Build-only declaration; the CLI emits its platform sections as JSON. */\nconst WORLD = emptyShardfile(IDENTITY);\n// oxlint-disable-next-line import/no-default-export -- The documented build entry imports this declaration.\nexport default WORLD;\n`);
  writeFileSync(resolve(source, 'generators/output.ts'), `import type { ProjectOutput } from '@wildshard/sdk/projectOutput';\n\n/** Build-only named blobs and platform sections, read automatically by the CLI. */\nexport const output = {} satisfies ProjectOutput;\n`);
  writeFileSync(resolve(source, 'shard.config.ts'), `import declared from './generators/product';\n\n/** The build entry: the bare shard file \`generators/product.ts\` declares. */\nexport const product: typeof declared = declared;\n// oxlint-disable-next-line import/no-default-export -- The author CLI loads this build entry.\nexport default product;\n`);
}

/** The bare shard file source (`emptyShardfile`) alone at `source`, with no repo around it (sdk API; tests build it in
 * place). `new --empty` writes a bare scene instead (A9). */
export function writeEmptyShardSource(source: string, slug: string): void {
  assertTarget(source, slug);
  writeEmptySource(source, slug);
}

/** OU9: a new zone's readable name, `my-zone` → `My Zone`. The grid shows a zone named only by its slug as a test placement
 * (engine `placedCards.ts`, STAGING-BUGBASH SB12): Developer only, "Coming soon" to a player, so a new zone never starts so. */
export const zoneName = (slug: string): string => slug.split(/[-_]+/u).filter(word => word !== '').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');

/** `wildshard new <dir> [slug] [--template scene] [--empty]` (and the retired `blender` shape, for tests): a whole single-shard repo, its shard source at `src/`.
 * Its name is `options.name`, or the slug made readable (`zoneName`). */
export function writeShardRepo(project: string, slug: string, options: { readonly template?: RepoShape; readonly empty?: boolean; readonly name?: string } = {}): void {
  const template = options.template ?? DEFAULT_TEMPLATE, name = options.name ?? zoneName(slug);
  assertTarget(project, slug);
  mkdirSync(project, { recursive: true });
  const source = resolve(project, SHARD_SOURCE_FOLDER);
  try {
    if (options.empty === true) writeEmptySceneSource(source, slug, name);
    else if (template === 'blender') writeHandwrittenSource(source, slug);
    else writeSceneSource(source, slug, name);
    const headerPath = resolve(source, 'shard.json');
    const header: unknown = existsSync(headerPath) ? JSON.parse(readFileSync(headerPath, 'utf8')) : {};
    if (typeof header !== 'object' || header === null) throw new Error('Invalid shard.json header');
    writeFileSync(headerPath, encodeCanonicalJson({ ...header, shardVersion: FIRST_SHARD_VERSION }));
    writeRepoFiles(project, slug, template, options.empty === true);
  } catch (error) {
    // A refused `new` leaves no half-written repo, so running it again names the real cause, not `new-target`.
    rmSync(project, { recursive: true, force: true });
    throw error;
  }
}

/** `new <dir>`: the reference world (the starter template, J434) as a whole repo. */
export function writeReferenceProject(project: string, slug: string): void { writeShardRepo(project, slug); }

/** `new <dir> --empty`: the bare scene as a whole repo. */
export function writeNewProject(project: string, slug: string): void { writeShardRepo(project, slug, { empty: true }); }
