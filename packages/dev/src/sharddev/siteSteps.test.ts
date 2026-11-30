// oxlint-disable-next-line import/no-nodejs-modules -- A new project's package.json in a scratch folder.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
// oxlint-disable-next-line import/no-nodejs-modules -- Keep fixtures inside the test's owned scratch folder.
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { installCommand, packageManagerOf, projectArgs, runsFromCache, siteSlug } from './siteSteps';

// Meta OPEN-UPLOADS OU8 (J540): wildshard.io says `npx @wildshard/cli new my-zone`, then `npx @wildshard/cli dev`.
const parent = resolve(process.env['VITEST_TMP_ROOT'] ?? 'tmp/vitest');
mkdirSync(parent, { recursive: true });
const scratch = mkdtempSync(join(parent, 'site-steps-'));
afterAll(() => { rmSync(scratch, { recursive: true, force: true }); });

describe('the site steps', () => {
  it('knows npx and dlx caches from a project install', () => {
    expect(runsFromCache('/Users/a/.npm/_npx/9f2c/node_modules/@wildshard/dev/scripts/wildshard.mjs')).toBe(true);
    expect(runsFromCache('/Users/a/Library/Caches/pnpm/dlx/abc/node_modules/@wildshard/dev/scripts/wildshard.mjs')).toBe(true);
    expect(runsFromCache('/Users/a/my-zone/node_modules/@wildshard/dev/scripts/wildshard.mjs')).toBe(false);
  });

  it('installs with pnpm, or npx\'s copy of the pinned pnpm when there is none', () => {
    expect(installCommand(true, 'pnpm@10.34.9')).toEqual(['pnpm', ['install']]);
    expect(installCommand(false, 'pnpm@10.34.9')).toEqual(['npx', ['--yes', 'pnpm@10.34.9', 'install']]);
  });

  it('reads the pinned pnpm from the project', () => {
    writeFileSync(join(scratch, 'package.json'), JSON.stringify({ packageManager: 'pnpm@10.34.9' }));
    expect(packageManagerOf(scratch)).toBe('pnpm@10.34.9');
  });

  it('gives dev, watch and check the project they run in when no source is named', () => {
    expect(projectArgs(['dev'])).toEqual(['dev', '.']);
    expect(projectArgs(['check', '--json'])).toEqual(['check', '.', '--json']);
    expect(projectArgs(['dev', 'other'])).toEqual(['dev', 'other']);
    expect(projectArgs(['build'])).toEqual(['build']);
  });

  it('gives the site\'s my-zone a slug of the builder\'s own', () => {
    const picks = [0, 18, 35, 3];
    expect(siteSlug('my-zone', () => picks.shift() ?? 0)).toBe('my-zone-0iz3');
    expect(siteSlug('my-zone')).toMatch(/^my-zone-[a-z0-9]{4}$/u);
  });
});
