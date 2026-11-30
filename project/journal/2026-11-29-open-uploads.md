# Open uploads (meta OPEN-UPLOADS, J540)

- OU2: `wildshard upload` signs in by email link when nothing is
  saved. The CLI makes a `wss_` token, sends the API only its hash,
  prints the code the mail shows and polls `/api/accounts/me` until the
  link is opened, then saves the token in the key file. `wildshard
  login` is the same alone. Upload defaults moved so the site's three
  steps hold: `--channel prod` (both grids), api.wildshard.io, and the
  one shard file in out/. The API double learned the sign-in so the
  test drives the real CLI end to end.
- OU7: a brand-new zone's first upload needed the hero, check, a git
  commit, prepare and build before `upload` would take it, and the site
  names none of them. Now `upload` with no file named runs them itself,
  in the GUIDE's order, each as a real `wildshard <verb>` child so the
  builder sees its output; the hero is captured only when it is the
  generated card or stale, with `dev` serving the shard meanwhile. A
  project with no git gets `git init` and a first commit; a clean repo
  gets a commit of only what the hero and check wrote; a dirty one is
  refused before any step, since the commit must describe the bytes.
  Warm, the chain is about 75 s (hero 25, check 19, prepare 9, build 2).
  `whoami` now defaults to api.wildshard.io like upload.
- OU8: following the site's step 1 by hand showed two more gaps.
  `npx @wildshard/cli new my-zone` left a project with no install, and
  `wildshard dev` is on no PATH and refused with no source named. Now
  `new` run from npx's cache installs the project (pnpm, or npx's copy
  of its pinned pnpm) and names the site's next steps; dev, watch and
  check take the project they run in. The site says
  `npx @wildshard/cli dev` and `npx @wildshard/cli upload`: inside the
  zone npx runs its own install, and the scoped name can't be squatted
  the way a bare `npx wildshard` could.
- OU8, `latest`: npm's trusted publishing can't run `npm dist-tag`, and
  the publish workflow puts a release on `latest` only when dev pins a
  final engine (QA 11-25 row 139). Engine 0.1.100 is the very commit
  (922b9d45) of the 0.1.100-next.922b9d45 pin, so the pin moves to the
  final version and the next release lands on `latest` with no engine
  change at all.
- OU8, a cold home: with no Playwright browsers on the machine (a new
  builder's case; pnpm runs no install script) the hero refused with
  "npx playwright install". Upload now runs Playwright's own installer
  for Chromium and WebKit first; it returns at once when they are
  there. From a cold home the whole build took 146 s: browsers 22,
  hero 69 (with the game's client fetched), check 28, prepare 25.
- OU8, one slug each: the site tells everyone `new my-zone`, and a slug
  belongs to the first account that uploads it, so every builder after
  the first would be refused. `new` run from npx's cache now names the
  shard `my-zone-` plus four random letters or digits; the folder keeps
  the typed name, and a slug named on purpose is kept.
- OU9, why a fresh upload showed Coming soon: not the cook, the packs or
  a pin (all three were right on staging). `new` named the zone by its
  bare slug, and the grid treats a zone named only by its slug as a test
  placement, shown to Developers only. `new` now names it from what was
  typed (`my-zone` becomes My Zone), and upload warns an older repo.
- OU10, a second upload: an edited zone was refused 409 "raise the
  version", and the builder had to edit two files by hand. upload with
  no file named now asks the API which versions the slug holds before it
  builds (the public versions read), and raises the patch version in
  package.json and src/shard.json, in its own commit, when this version
  was built from a commit whose files differ from HEAD's. The check is
  git's, not the bytes', so it costs no second build; an unchanged
  upload keeps its version and the API answers it as a retry. delete now
  defaults to api.wildshard.io like upload and whoami.
- OU10's first push turned main red: the upload double began recording
  each revision's hash and commit, and two CI-only tests compare the
  recorded revisions exactly. The versions read now finds each version's
  commit in the commit calls the double already kept, so a revision
  stays { revision, version }.
