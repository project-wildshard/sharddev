# 2026-11-30 Upload's check no longer says "prepare it"

Meta ONBOARDING ON3 (b). `wildshard upload` with no file runs check, commits, then prepares and builds. Check's
verdict warns that the shard file is an unprepared draft and says to prepare its folder before upload, which upload
does next, so a first-time author read it as a mistake. Upload's check step now pipes check's output and drops that
warning and its fix line; every other line passes through. `packages/dev/src/cli/upload-draft-filter.test.ts` feeds the filter
check's real verdict lines, so a change to their shape fails there; the upload-chain test's stand-in check prints
the warning and the test asserts it never reaches the author.
