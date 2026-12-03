# The SDK owns the author lint rules

> Written by: Claude (lane opus-dev-tools, meta DEV-TOOLS DT3a)

Jake, 2026-12-02 (meta DEV-TOOLS D5): the shard author rules move out of
engine's `lint/wildshard-plugin.js` into the SDK, so a shard's author
lint needs no `@wildshard/engine` installed. Until now every shard's
`.oxlintrc.author.json` loaded `@wildshard/sdk/lint/engine-plugin.mjs`,
a bridge that found the engine through the cli and dev and re-exported
its plugin; each shard also carried its own 275-line copy of the rules.

Now `lint/author-plugin.mjs` holds the 40 author rules and their
helpers, and `@wildshard/sdk/lint/author.json` is the one base: both
plugins, the categories, every author rule on. `engine-plugin.mjs` is a
compat shim over the author plugin (engine's five own rules stubbed),
so an unconverted shard keeps linting on the next SDK. `wildshard new`
writes an 8-line config that extends the base with an empty overrides
block, pins `oxlint` at the sdk's own pin and adds `pnpm lint`. The
`wildshard-upgrade` skill says how to convert an old config (DT3b).

What oxlint 1.89 does with `extends`, found by experiment: `jsPlugins`
resolve beside the base; `overrides` globs match from the extending
config's folder; `rules`, `categories` and `options` carry over; but
`env` and `ignorePatterns` do not. So the base sets `env` in a `**`
override and each repo keeps its own ignores.

One fix carried: `no-runtime-in-build` treats `src/scripts/` as build
time (the lean layout), which drops shard-nalati's four false errors.

Parity, old engine bridge against the new plugin, same configs: shard
dunes, nine-dragon, pine-hollow, nalati, open-plots and brasscap give
identical findings (none); the SDK's own author lint is identical; a
planted corpus of 21 files gives 111 against 112, the difference being
the `src/scripts` fix (one fewer) and two `@wildshard/game` imports a
shard now has no engine to resolve as public (D5). The base against
each shard's own config adds only rules a shard had off or never
named: brasscap's `no-shard-runtime`, and `no-hand-graph` in nalati (1)
and open-plots (13). DT3b turns those on and fixes the source (D6).

Proof: the six packages packed from this tree, `wildshard new` from
them, engine removed from the install by a pnpm `-` override: the
config is 8 lines, `pnpm lint` passes, and a planted
`@wildshard/engine/rng` import in `src/generators/` fails it three ways
(`shard-engine-imports`, `generator-imports`, `public-index`).

Engine keeps its own rules; its shard rules are dropped on a plan
branch that lands only after an SDK release carries this plugin, since
until then the installed shim still reaches engine's.
