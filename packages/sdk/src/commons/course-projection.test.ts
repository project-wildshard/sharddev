// oxlint-disable-next-line import/no-nodejs-modules -- Read the shared build-only course source.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { returnProjectionV2Layout } from '@wildshard/format/returnProjectionV2';
import { compileReturnProjectionV2 } from '@wildshard/sdk/returnProjectionV2';
import { courseProgramInputs, courseProjectionOptions } from './courseProgram';

const source = readFileSync(new URL('scripts/course.as', import.meta.url), 'utf8');

// WASM-HOST H13: the shared practice course (Nalati's oval, Nine Dragon's checkpoints) compiles to an ABI-2 project
// module with no ABI-1 witness, and its declared memory is exactly the layout the engine will build.
test.each(['oval', 'checkpoints'] as const)('the %s course compiles on ABI v2 with a layout that fits', async kind => {
  const inputs = courseProgramInputs(kind), options = courseProjectionOptions(inputs);
  const built = await compileReturnProjectionV2(inputs.row, inputs.registries, new Map([[inputs.source, source]]), options);
  const fields = Object.keys(inputs.row.fields).length, { artifact } = built.candidate;
  expect(built.script.id).toBe('practice.course');
  expect(built.program.script.module).toBe(`blobs/wasm/${artifact.hash}.wasm`);
  expect(artifact.abi).toBe(2);
  expect(artifact.lane).toBe('project');
  expect(options.batch.rows).toBeGreaterThanOrEqual(fields * 9);
  const layout = returnProjectionV2Layout(fields, artifact.pages, options.outputCapacity, undefined, undefined, options.batch);
  expect(layout.bytes).toBe(artifact.ioBytes);
  expect(layout.bytes).toBeLessThanOrEqual(artifact.pages * 65_536);
  expect(built.program.bytes).toBe('');
}, 600_000);
