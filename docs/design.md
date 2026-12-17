# sharddev: design

Status: draft 2026-11-05: scaffold plus `pack` and `upload`; the rest arrives with the import. 2026-11-13: `pack` folded into `build` (meta SHARD-AUTHORING SA3).

Living doc: **how** this repo is built. What it does and why is
`docs/prd.md`. Keep this true as the code changes.

## Today

The scaffold, plus the two commands that get a built product to the server:

- `src/cli/`: the CLI (`--version`, `--help`, `serve`, `build <folder>`, `upload`, and `pack`, `build`'s deprecated alias; the author commands live in `src/sharddev/`).
- `src/cli/shardfile/`: the shard file `wildshard build` writes (below).
- `src/cli/upload/`: `sharddev upload` (below).
- `src/test/helpers/`: shared test helpers; `git.ts` makes real git repos in temp dirs.
- `src/server/`: the Hono app (`GET /api/health`) and `serve.ts`.
- `src/shared/`: valibot schemas used on both sides of the wire.
- `src/web/`: the Preact web app, with its own `tsconfig.json` (DOM lib).
- `src/tools/build-web.ts`: esbuild into `src/dist/web` (`--dev` watches and serves).
- `src/e2e/`: Playwright smoke test (CI).
- `src/scripts/.kit/`: repo tooling (asks, md-wrap, lint), plain JS (Jake, 2026-11-13).

## The shard file

`wildshard build <project> [folder]` builds the shard file folder, then
writes the shard file, the tarball `api-server` takes (Jake, 2026-11-05; C0), as
`<slug>.shardfile` beside the folder (meta SHARD-AUTHORING SA3; Jake, 2026-11-07: there
is no separate pack step). `wildshard check` does the same in its build
step and names the file in its note. `wildshard build <folder> [file]`
writes the shard file of a folder already built (a shard repo's
`scripts/pack-all.mjs`, after `prepare`). `--shardfile-only` skips the
client; `--folder-only` (old name `--product-only`, so its callers keep
their behaviour) also skips the shard file, for `build-shards`, whose
folders are cached and prepared first. The hero check reads the project
`build` named; for a bare folder, `<root>/src/shards/<name>` for
`<root>/out/<name>`. Its refusals, and format's, name the `shardfile`
step's rules (`src/sharddev/refusals.ts`).
`wildshard pack <folder> [--out <file>]` is the deprecated alias: it prints
one line naming `build`, then does the same. `wildshard` is the same
program as `sharddev`, a second name on the `bin`.

1. **Read.** Every file under the folder. A link or anything else that
   is not a regular file is refused.
2. **Tar.** Format's `writeTar`, so the writer and the server's strict
   `readTar` are one module. The same files give the same bytes: sorted
   paths, no directory entries, no times, no owners. A tarball's hash is
   its identity, so an unchanged product uploads nothing.
3. **Check.** The tarball itself goes through `validateShardfileProduct`,
   as the server's commit does. An unlisted file is refused, so nothing
   strays in, and a refusal writes no file.
4. **Write**, by rename, to `<slug>.shardfile` beside the folder, or the
   path given. Over 450 MB
   (`api-server`'s D31) it warns and still writes: that cap is the
   server's to raise (Jake, 2026-11-05).

Measured on this Mac on products under singleplayer's `out/`, read only:

| Shard | Files | Tarball | Time | Peak memory |
| --- | --- | --- | --- | --- |
| Small zone | 199 | 16.9 MB | 0.5 s | 345 MB |
| Mid zone | 474 | 112.7 MB | 0.9 s | 547 MB |
| Large zone | 924 | 270.4 MB | 1.4 s | 902 MB |

The mid zone's tarball then went through `sharddev upload` to a real
preview: 44.3 MB at Brotli 6, 60.7% saved in 1.1 s, against the proxy's
20% below.

Those products are not standalone yet: C0 still has to move shard-owned
`/assets` files into them, and the large zone's 270.4 MB has 29.6 MB of room. The
optional author data (D5: `fence-reads.json`, `packs-set.json`, program
lists) needs format to admit it first, or the validator calls it
unlisted. Both are rows in `docs/plans-jake/`.

## Upload

`sharddev upload <shardfile> --channel staging|prod [--server <url>]
[--level <n>]` sends a built shardfile to `api-server`, whose
`docs/design.md` owns the protocol. Jake's 2026-11-05 decision puts the compression here; the
server only checks and stores. `--channel` has no default (Jake, 2026-11-12): a
missing or other value refuses before the file is read, and `prod` goes
on the wire as `production`. The commit also names the sharddev, engine
and shard-format versions the shard was built with (Jake, 2026-11-12): engine's and
shard-format's from the nearest `node_modules` at or above the shard
project, else the copy this sharddev carries.

1. **Check.** The tarball goes through format's
   `validateShardfileProduct`, as the server's commit does, so a bad
   shardfile costs seconds, not a Brotli pass and an upload. Then the
   hero pre-check: when `GET /api/catalogue` carries the slug's
   `heroHash` (meta SHARD-AUTHORING UP4) and it equals this card's
   digest, a new version refuses here and names `wildshard hero`.
2. **Sign.** Ed25519 over the raw 32 bytes of the tarball's SHA-256
   (Jake, 2026-11-05), with `WILDSHARD_CREATOR_PRIVATE_KEY` (base64 PKCS#8).
3. **Already there?** `GET /api/shardfiles` lists stored hashes, so a
   re-upload prints the revision and sends nothing.
4. **Compress**, in memory. Below a 1% saving the plain tarball goes
   instead, with no `Content-Encoding`.
5. **Ticket, PUT, commit.** Always this path, whatever the size. A 5xx
   or a dropped connection retries the PUT, three attempts in all.

A deployment behind Vercel protection needs
`VERCEL_AUTOMATION_BYPASS_SECRET`, sent as `x-vercel-protection-bypass`
on the API calls only. The presigned PUT goes straight to R2 and never
carries it.

`POST /api/shardfiles` is not used, and with a Brotli body it could not
be: Vercel's edge answers `content-encoding: br` with its own 415 before
the function runs.

The tarball reader, the strip-types hook and the wire shapes come from
`@wildshard/format` (`tar`, `formatHook`, `uploadWire`), which `api-server`
uses too: neither repo depends on the other (Jake, 2026-11-04). Format ships raw
.ts, so it never loads by a static import: `upload/wire.ts` installs the
hook and uses a top-level `await import`. A reply that does not parse
fails the upload rather than guess.

### The Brotli level

Default **6**. Jake's 2026-11-05 decision said 11; these numbers replace that. Measured on this
Mac with no real shard available to read: a 271.2 MB ustar of real,
deduplicated game assets (KTX2, GLB, binary streams, JSON) mixed so
level 5 lands on what the real 270.4 MB large zone saved at level 5
(19.8% here, 20.1% there). Level 11 saved 22.0% here and 23% on the real
tarball.

| Level | Stored | Saved | Time |
| --- | --- | --- | --- |
| 1 | 222.8 MB | 17.9% | 0.5 s |
| 3 | 220.6 MB | 18.7% | 0.8 s |
| 5 | 217.5 MB | 19.8% | 1.4 s |
| **6** | **216.9 MB** | **20.0%** | **1.6-2.1 s** |
| 7 | 216.5 MB | 20.2% | 4.2 s |
| 9 | 215.9 MB | 20.4% | 10.1 s |
| 10 | 212.2 MB | 21.8% | 247.8 s |
| 11 | 211.5 MB | 22.0% | 278.0 s |
| 11, window 24 | 210.9 MB | 22.2% | 389.9 s |

Times are one run each on a busy machine, except level 6, repeated;
the real upload's level 6 took 3.9 s under load. Level 6 is the last
cheap step. Level 11 stores 5.4 MB less, about 1 s
of a 40 s upload, for 276 s more on every revision, and those bytes
are 0.05% of R2's free tier. Window 24 saved at most 0.1 MB over 22 at
levels 5 to 7 and took longer, so the window stays at 22.

### Already-compressed bytes

A tar member cannot skip Brotli: `Content-Encoding: br` needs one stream
over the whole tarball. Brotli does have raw meta-blocks, but Node's
encoder cannot be told to emit one, and joining separately encoded
streams is unsafe without `BROTLI_PARAM_STREAM_OFFSET`, which Node does
not expose.

It does not matter, because the encoder does this by itself: 35.8 MB of
KTX2 came through level 5 in 0.1 s, 0.0% saved. So the only skip here is
the whole-tarball one above.

## Dependencies

- Shard authors install this package with `npm install @wildshard/sdk`.
  `docs/dev.md` records the temporary pnpm fallback until NP7 ships.
- `package.json` and the lockfile name the engine and format versions.
  Format keeps the `@wildshard/format` import key until the rename (Jake, 2026-11-12) completes.
  NPM-PUBLISH NP7 moves the SDK's own dependency specs to npm.

## Boundaries the checks enforce

- Imports only the engine's published exports, never its internals

## Coming with the import

- src/sdk/cli.ts (minus validate) and the in-tree sharddev package from P1 F4
- `src/sdk/bake/`
- `scripts/build-shardfiles.mjs`
- `scripts/shardfile-cache.mjs`
- `src/engine/explore/`
- `drafts/`
- `scripts/docs/author-project`
