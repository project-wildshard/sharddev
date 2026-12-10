# HA17: the declaration's early read holds no sections (lane w2-nalati)

Nalati's ride switch emits a `world/tags` section with its twelve road lines, and the horse's mount names the tag.
The build refused it anyway: `projectModule` parses the declaration before the output emits a section, with
`projectOutputContext`'s empty map, and the format reads an empty map as a product with no sections, so the roads tag
laid no road. A camp naming a `world/tags` volume trips the same way.

The early context is now `undefined`: the format's "no context" (the worker's reading), under which those rules wait.
The product's admission (`admitProduct` with `outputPlatformPayloads`) still holds every emitted section and refuses
a roads tag that lays no road. A first try in the format (an empty map is none) was reverted after Codex found the
in-memory admission can hand an empty map too.
