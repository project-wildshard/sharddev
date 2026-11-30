# Open uploads (meta OPEN-UPLOADS, J540)

- OU2: `wildshard upload` signs in by email link when nothing is
  saved. The CLI makes a `wss_` token, sends the API only its hash,
  prints the code the mail shows and polls `/api/accounts/me` until the
  link is opened, then saves the token in the key file. `wildshard
  login` is the same alone. Upload defaults moved so the site's three
  steps hold: `--channel prod` (both grids), api.wildshard.io, and the
  one shard file in out/. The API double learned the sign-in so the
  test drives the real CLI end to end.
