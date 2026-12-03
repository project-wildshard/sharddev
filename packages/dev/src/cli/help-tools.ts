// The tool verbs' help entries (build-shards, content, lane), kept beside help.ts so it stays under its line cap;
// help.ts lists them in VERBS in this order. Same glossary rules (help.test.ts checks every entry).

/** Each tool verb's entry: its usage lines, then what it does, indented. */
const TOOL_VERBS: Readonly<Record<string, string>> = {
  'build-shards': `build-shards [--shard=<slug>[,<slug>]] [--reuse]
                       Build every shard source under src/shards into its
                       shard file folders (one per output) under out/.
                       --shard builds only those outputs; --reuse keeps a
                       folder whose inputs are unchanged`,
  content: `content <built-shard-dir> [--bar templates]
                       Count player-facing content in a built shard's sections.
                       --bar templates checks the template content minimums
                       and names every short line`,
  lane: `lane browser [--max <min>] [--] <cmd ...>
                       Run <cmd> holding one slot of this machine's
                       browser lane, the one every repo's agents share:
                       it waits for a free slot and frees it when <cmd>
                       exits (--max: kill <cmd> after this many minutes,
                       default 60). lane browser status|wait|free|reap
                       ask the lane itself
  lane heavy <resource> [--max <min>] -- <cmd ...>
                       Run <cmd> holding a heavy lane (full-test, build,
                       check) so full test runs and app builds take turns;
                       lane heavy status lists the holders. Both run the
                       installed engine's own lane scripts`,
}

export { TOOL_VERBS }
