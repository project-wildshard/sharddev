import { DEFAULT_BROTLI_LEVEL } from '@wildshard/upload/cli/upload/compress.ts'

// SHARD-AUTHORING SA2 (J317): every verb's help in the glossary's words (meta
// docs/architecture/README.md § Glossary): shard source, shard file, build
// (which bakes), check, hero, prepare, upload, channel, flip. Never product,
// publish (for an upload), promote, cook, head or tarball; `pack` only as the
// deprecated alias below. Flag names stay as they are, retired word or not:
// renaming one breaks scripts. help.test.ts greps every verb's help for the
// retired words. bin/wildshard.mjs prints `wildshard <verb> --help` from here.

const LEVEL = String(DEFAULT_BROTLI_LEVEL)

/** The deprecated alias's whole entry: the one place help may say pack. */
const PACK_ALIAS = `pack <folder> [--out <file>]
                       Deprecated alias: wildshard build <folder> [file]`

/** Each verb's entry: its usage lines, then what it does, indented. */
const VERBS: Readonly<Record<string, string>> = {
  new: `new <dir> [slug] [--template scene] [--empty]
                       Start a shard repo in <dir>, a folder that does not
                       exist yet, with its shard source at src/ (slug: the
                       folder's name unless given). It copies Mossgate
                       Hollow, one three.js scene module with a starter
                       quest and its proof tape (--template scene, the
                       default; sdk and blender are retired: Blender makes
                       models, code makes the shard). --empty writes a
                       bare scene instead: blue sky, flat green
                       ground, a sun`,
  upgrade: `upgrade [version] [dir]
                       Move the shard repo (dir: default the current
                       folder) to a newer sdk, npm's latest unless a
                       version is named: move the pins, run pnpm install,
                       migrate (below), then run the new sdk's update and
                       check. It needs a committed git tree. Its last line
                       is on @wildshard/sdk <version>, check pass`,
  migrate: `migrate [dir]
                       Bring the shard repo (default the current folder)
                       up to the sdk installed in its node_modules, however
                       it got there: sync GUIDE.md and the skills, run each
                       migration that has not run (status lists them),
                       oldest first, and stamp package.json "wildshard":
                       { "migrated" }. Prints what each changed, then the
                       manual steps (file:line and what to do). It needs a
                       committed git tree; a second run says nothing to
                       migrate
  migrate --dry-run <file> [--server <url>]
                       Ask the API what admission would do with a shard
                       file, storing nothing and sending no key: its
                       format against the API's, the migrations it would
                       run, the chain that runs them and the digest of
                       what would play (the SHA-256 the API records).
                       Reads WILDSHARD_API_URL when --server is absent,
                       else https://api.wildshard.io`,
  update: `update [dir] [--guide <path>] [--pins[=<version>]]
                       Rewrite GUIDE.md and the four wildshard skills
                       from the installed sdk (in .agents/skills/ when
                       the repo has .agents/hooks.json, else in
                       .claude/skills/); add AGENTS.md, CLAUDE.md and
                       links if missing, and leave an AGENTS.md you
                       changed. --guide <path> moves GUIDE.md and records
                       it in package.json. --pins[=<version>] is upgrade`,
  dev: `dev <source> [port]
                       Serve the shard source on localhost (port 0, the
                       default, picks a free one) and build it again on
                       every edit`,
  watch: `watch <source> [port]
                       For a shard written as a three.js scene
                       (defineShard from @wildshard/sdk/scene/shard; GUIDE
                       section 2b): serve it, then swap each edited part
                       into the running page, no reload`,
  check: `check <source> [folder] [--json]
                       Lint, build, validate, prove (with the shard
                       source's proof.json) and read the report card, then
                       give one verdict. --json prints only the verdict
                       document: { version, verdict, project, output, ms,
                       steps: [{ name, status, ms, note? }], refusals:
                       [{ step, rule, message, fix, guide, file? }],
                       warnings: [the same] }. Every refusal names its
                       rule, a fix and its GUIDE.md section. A warning (an
                       unprepared draft) does not fail the verdict. Exits 1
                       on fail`,
  status: `status [--brief] [dir]
                       Print the installed sdk, the repo's migration stamp
                       (package.json "wildshard": { "migrated" }) and each
                       migration it has not run, with its GUIDE.md section
                       (dir: the shard repo, default the current folder).
                       Reads only; no network. --brief prints one line
                       when a migration is pending and nothing otherwise.
                       While one is, dev, watch, build, check and upload
                       refuse (migration-pending)`,
  hero: `hero <source> --base <served-build-url>
                       Capture the shard's hero (thumb, portrait,
                       landscape) in headless Chromium from a served build
                       of this candidate (the URL \`wildshard dev .\` prints),
                       and stamp hero.json with its content
  hero <source> --stamp-existing
                       No capture: stamp the hero images already in the
                       shard source as current. WARNING: use it ONLY when
                       those images show the current content; a wrong
                       stamp hides a stale hero from the cut`,
  upload: `upload [file] [--channel staging|prod] [--server <url>]
         [--level <n>] [--shard-version <X.Y.Z>] [--commit <sha>] [--no-place]
         [--no-new|--new] [--no-wait]
                       No file named: make it (hero if needed, check, commit, prepare, build),
                       raising the patch version when the API holds it with other files. Check
                       the shard file (a draft is refused before anything is sent), compress it
                       (Brotli level <n>, default ${LEVEL}) and upload it with your sign-in. The
                       channel defaults to prod: staging and production
                       together (J540); staging moves preview and staging
                       only. Not signed in yet, it asks for your email and
                       carries on once the mailed link is opened (login).
                       Sends the shard source version (default: its
                       package.json's), its commit (default: a clean
                       tree's) and the sdk, engine and shard-format it used.
                       Refuses a hero unchanged since the shard's newest
                       upload (run hero first). Prints the API's version,
                       format version and migrations, then the grid: the
                       shard's cell ("placed at (0,3) on preview, staging,
                       production"), "grid full, not placed", "not placed
                       (--no-place)" or "no new cell"; then the
                       /slug/<slug> link on each channel the upload moved.
                       --no-place takes no cell (a proof upload); only a
                       shard's first upload takes one.
                       --no-new opts the shard out of Zone Select's New
                       tab, --new lists it again; with neither, the
                       upload keeps the shard's current setting. Async
                       uploads show progress until live; a refusal, a
                       stall or a 20-minute wait exits non-zero.
                       --no-wait prints the upload id at once; read it
                       later with upload status <id> [--server <url>].
                       Sends WILDSHARD_API_KEY, else the sign-in or key in
                       ~/.config/wildshard/sharddev-key. Reads
                       WILDSHARD_API_URL when --server is absent (default
                       https://api.wildshard.io), optionally signs with
                       WILDSHARD_CREATOR_PRIVATE_KEY, and reads
                       VERCEL_AUTOMATION_BYPASS_SECRET for a protected
                       preview`,
  login: `login [email] [--server <url>]
                       Sign in with your email (anyone may upload, J540):
                       the API mails a link and a code, this prints the
                       code, and opening the link signs this machine in
                       for 30 days, saved to ~/.config/wildshard/
                       sharddev-key (mode 600). Asks for the email when
                       none is given. Reads WILDSHARD_API_URL when
                       --server is absent, else https://api.wildshard.io`,
  account: `account <email> [--server <url>] [--force]
                       Make your Wildshard account (no mail is sent) and
                       save its key to ~/.config/wildshard/sharddev-key
                       (mode 600) for upload to send. The API shows a key
                       once: an email that has an account is refused, and
                       a lost key needs an operator reset. A saved key is
                       never replaced without --force. Reads
                       WILDSHARD_API_URL when --server is absent`,
  whoami: `whoami [--server <url>]
                       Print where upload's account key comes from
                       (WILDSHARD_API_KEY, else the key file) and its
                       first characters, never the whole key, then the
                       key's account: its email and how many slugs it
                       owns. Reads WILDSHARD_API_URL when --server is
                       absent`,
  grid: `grid [--channel staging|prod|preview] [--server <url>]
                       Print the world grid on a channel (default
                       staging): each taken cell (x,z) and its shard, then
                       the free cells. Reads the public
                       GET /api/catalogue.json?channel=<channel> (prod is
                       production); no key. Reads WILDSHARD_API_URL when
                       --server is absent, else https://api.wildshard.io`,
  delete: `delete <slug> [--yes] [--server <url>]
                       Delete your shard: it leaves the catalogue, every
                       channel and the grid at once. Prints what it would
                       delete (its versions, the channels pointing at it,
                       and whether a signed release still plays it until
                       its next release), then asks you to type the slug;
                       anything else deletes nothing. The confirmation
                       lasts 10 minutes. --yes skips typing, for scripts.
                       Sends your account key, as upload does; only the
                       key that uploaded the shard deletes it. Reads
                       WILDSHARD_API_URL when --server is absent, else https://api.wildshard.io`,
  build: `build <source> [folder] [--shardfile-only | --folder-only]
        [--no-placeholders] [--output=<slug>]
                       Build the shard source: bake it into a shard file
                       folder (default out/<slug> in the repo; for a
                       src/shards/<slug> source, in that folder),
                       then write the shard file <slug>.shardfile beside
                       it and run shard-format's checks on it. Refuses a
                       shard whose captured hero is older than its content
                       (hero.json) and prints the audio rules. What it
                       writes is a draft (no preparation): it warns that the API
                       and upload refuse a draft until prepare makes it
                       sdk 0.3. --shardfile-only skips the web client;
                       --folder-only also skips the shard file
  build <folder> [file]
                       Write the shard file of a built shard file folder
                       (default <slug>.shardfile beside it), with the same
                       checks
  build <source> --behaviour-only [--check]
                       Build only the shard source's native behaviour
                       outputs; --check refuses stale ones and writes
                       nothing`,
  memory: `memory <folder> [--out=<report.json>]
                       Boot the built shard online with a local game server
                       and the installed engine's phone-tier client. Print the measured
                       peak and fail above the 1.5 GB phone line.`,
  prepare: `prepare <folder> [--base <exact-preview-url>]
                       Record the shard file folder in phone WebKit against
                       engine's preparation client and write its author
                       preparation (the fence, the fence policy and the
                       recorded programs): the draft becomes sdk 0.3, the
                       only kind upload sends. Then write its shard file
                       with build <folder>. The client is fetched once from
                       engine's release at this package's pin; --base
                       records against an exact engine preview instead`,
  validate: `validate <source | folder | shard.json>
                       Validate a shard source, or a built shard file
                       folder with shard-format's checks and its static
                       budgets (check runs it headlessly)`,
  prove: `prove <source | folder | shard.json> <proof.json>
                       Play the proof tape headlessly and print what
                       happened as JSON. check plays src/proof.json the
                       same way. A tape is
                       { "version": 1,
                         "tape": [[tick 0's commands], [tick 1's], ...],
                         "checkpointTick": 60,
                         "requiredFacts": ["<a quest's onComplete.fact>"] }
                       60 ticks a second, up to 4096 ticks. A command is
                       { "kind": "player", "moveX": 0, "moveZ": -1,
                         "yaw": 0 } (the stick from -1 to 1, the facing in
                       radians; add "jump": true, "dodge": true or
                       "attack": { "targetId": "<id>" } for a press), or
                       { "kind": "interact", "id": "<interaction id>" }.
                       At checkpointTick prove saves, unloads and reloads
                       the cell; every required fact must be filed by the
                       end. GUIDE.md "Proof tapes" has the rest.
       prove <source> <walk.mjs> --base <dev url>
                       Play a walk proof on a \`wildshard dev\` page in
                       headless Chromium: its default export gets talk,
                       choose, walkTo, fight, expectFlags, expectQuest
                       and state, and plays the shard by name (walk to an
                       NPC, answer it by choice id or words). Prints a
                       JSON report; GUIDE.md "Walk proofs" has the rest`,
  synth: `synth <source>
                       Run shard.config.ts's scene and identity exports
                       (export const scene, a three.js Scene, and export
                       const identity) in Node and write the scene they
                       describe as data. A defineShard shard
                       (@wildshard/sdk/scene/shard) needs no synth: check
                       builds it and watch shows it`,
  schema: `schema [list|shardfile|<root>] [JSON-pointer]
                       Print the JSON Schema of shard.json (\`shardfile\`) or
                       of one section (<root>), or of the part at a JSON
                       pointer; list names every root`,
  serve: `serve [--port <n>]   Start the sharddev server on localhost`,
  'build-shards': `build-shards [--shard=<slug>[,<slug>]] [--reuse]
                       Build every shard source under src/shards into its
                       shard file folders (one per output) under out/.
                       --shard builds only those outputs; --reuse keeps a
                       folder whose inputs are unchanged`,
  content: `content <built-shard-dir> [--bar templates]
                       Count player-facing content in a built shard's sections.
                       --bar templates checks the template content minimums
                       and names every short line`,
  pack: PACK_ALIAS,
}

/** Indent every line of a verb's entry for the full help. */
function indented(entry: string): string {
  return entry
    .split('\n')
    .map((line: string): string => (line.startsWith(' ') ? line : `  ${line}`))
    .join('\n')
}

const USAGE = `Usage: wildshard <command> [options]

The loop: new, dev, check, hero, upload. A shard source builds a shard file;
upload sends it to the API for a channel.

Commands:
${Object.values(VERBS)
  .map((entry: string): string => indented(entry))
  .join('\n')}

Options:
  --version            Print the sdk, engine, shard-format and three
                       versions
  --help               Print this help (after a command: that command's)

Also installed as \`sharddev\`. wildshard help <command> prints one command.
`

/** The verbs help knows, in the order the full help lists them. */
const HELP_VERBS: readonly string[] = Object.keys(VERBS)

/** One verb's help, or undefined for a verb help does not know. */
function verbHelp(verb: string): string | undefined {
  const entry = Object.hasOwn(VERBS, verb) ? VERBS[verb] : undefined
  return entry === undefined ? undefined : `Usage: wildshard ${entry}\n`
}

export { HELP_VERBS, PACK_ALIAS, USAGE, verbHelp }
