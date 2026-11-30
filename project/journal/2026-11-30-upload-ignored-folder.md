# A zone in another repo's ignored folder gets its own repo

- Meta BUG-FIX BF5 (odd jobs 11-29 row 25, OPEN-UPLOADS OU10). A zone made
  in a folder its enclosing repo ignores (a scratch `tmp/`) uploaded with
  that repo's HEAD: `git rev-parse --show-toplevel` found the outer repo.
  The zone's edits never move that HEAD, so OU10's "HEAD's files differ"
  never fired and the version never rose.
- `gitBefore` now also asks `git check-ignore -q .`; an ignored project
  counts as no repo, so upload's first step makes it its own repo.
- Test in `upload-build.test.ts`: the zone gets its own repo, the outer
  repo is untouched, and an edit uploaded again raises 0.0.1 to 0.0.2.
  It fails on the old code (no "made a git repo here").
