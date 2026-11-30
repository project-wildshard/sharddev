# 2026-11-30 No decision numbers in what an author reads

Meta ONBOARDING ON3 (c). Running the zone-author page as a stranger, upload asked for an email with "(anyone may
upload, J540)". J540 is one of our decision numbers; a public author cannot look it up, so it is noise. Every string
and template in a published package's source now says the reason in words, and so does the author's guide and the
skills `new` copies into each zone (26 citations in GUIDE.md, one in a skill). Comments keep their citations.

`packages/dev/src/cli/no-decision-codes.test.ts` (test:kit) walks each shipped source file with the TypeScript parser,
so only string and template text counts, and reads GUIDE.md and the skills line by line. One hit stays listed:
`scene/budget.ts`'s "(reported, J338)" in the budget table, which the "fix sharddev check + mossgate template" plan
owns. The list only shrinks.
