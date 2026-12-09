# HA27: the sdk's return tests run witness-free

HOST-AUDIT HA27, lane ha-sdk. Engine 0.1.129 runs no ABI 1, yet three tests (groups-compile, radial, and the group
fixture behind `return-program-group-v2`) still lent a frozen v1 witness module beside their v2 programme. They now
ship the way a shard does: a names-only `'2.0'` script row that names its v2 module, and only that module lent
(`lendCandidate`). `test/fixtures/returnWitness.ts` and its five frozen `witness/*.wasm` modules are deleted; the
lending helper lives on as `test/fixtures/returnCandidate.ts`.

The view test needed nothing: it was already witness-free. Its row keeps the `'1.0'` label because the format refuses
`abi '2.0'` on a `view` row ("an ABI 2 decision row is a sim module"); a view projection's names-only descriptor is
`'1.0'` by format rule, so renaming that label is ha-format's, not the sdk's.
