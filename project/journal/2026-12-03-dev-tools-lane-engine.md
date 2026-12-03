# The cli's engine carries the lane's files

> Written by: Claude (lane opus-dev-tools, meta DEV-TOOLS DT1c)

DT6's end-to-end check found it: `wildshard lane browser` from a shard
runs the engine `@wildshard/dev` pins, and `@wildshard/dev` 0.9.15
pinned engine 0.1.117. On a Mac with the browser broker
(`~/.config/wildshard/browser-admission.json`) that engine's lane goes
through `t1-runner.mjs`, which imports
`test/fixtures/native-browser-drain.mjs`. The engine package ships that
file only from 0.1.119 (engine 76fcbeb37), so the lane died with
ERR_MODULE_NOT_FOUND. Without the broker it worked, which is why the
DT1a proof missed it.

Now `@wildshard/dev` and the sdk's parity dev dependency pin engine
0.1.119 (the two must match, `dev-engine-pin.test.ts`).

The guard is `packages/cli/test/lane-engine-pin.test.mjs`: it reads
dev's pin and fails while it is older than 0.1.119 (a `-next` build
counts as its release), naming DT1c and 76fcbeb37; a second check
fails when the installed engine's lane imports the drain fixture but
the package lacks it. On 0.1.117 both fail; on 0.1.119 both pass.
