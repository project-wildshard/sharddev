# Clean template shipped (CT4)

The published CLI 0.9.11 (release `943c69f8`, cut from `b5ddd8c4`), in
a fresh HOME outside every repo:

- `npx @wildshard/cli@0.9.11 new my-zone`: 0 budget lines.
- `check .`: pass in 27.7 s, report "0 warnings", 0 budget lines. The
  unprepared-draft warning stays, as the plan says.
- `dev`: served the v0.1.107 dev client, 0 budget lines; the same-bytes
  line reads "GLB blobs kept as they are (the library declares their
  plain bytes)".

The tarballs reached the npm CDN about two minutes after publish; a run
in between gets E404 on `sdk-0.9.11.tgz`.
