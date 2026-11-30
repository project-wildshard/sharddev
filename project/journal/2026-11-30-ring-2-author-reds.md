# ring-2-author: two of three reds fixed

ring-2-author had been red on every main push since at least 11-27; it
is not a release gate, so v0.9.9 and v0.9.10 shipped over it.

- Packed browser boot, play and default reference: the engine's dev page
  is a grid page (T2E-1b), so `probe.shard.slug` reads the shell
  `platform.grid`. The proof now reads `probe.area().slug`, the cell the
  player stands in. Both cases pass locally on the v0.1.107 dev client.
- The engine Template 1 pin replay: a stored copy of the retired
  Template at format 0.1, which the format no longer reads ("Expected
  0.1.0.1"). J507 deletes old zone snapshots from test suites, so the
  case is gone; the default new reference still proves the real gate.
- Still red: the explore case. Since engine 1d51d0d32 (EX2, 11-19)
  explore is its own build channel, and a URL cannot select it, so dev's
  printed `?explore=world` link lands on the title. That is an engine and
  dev product gap, logged on meta's QA day.
