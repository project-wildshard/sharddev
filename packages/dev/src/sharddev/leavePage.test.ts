// oxlint-disable-next-line import/no-nodejs-modules -- A loopback server stands in for dev's and watch's.
import { createServer, type Server } from 'node:http';
// oxlint-disable-next-line import/no-nodejs-modules -- Read dev's and watch's own source.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { leaveTarget, takeLeave } from './leavePage';

// meta QA 12-01 row 2 (t24's zone reviews, at Jake's request): Exit to Main went to `/leave?to=%2F`, which `wildshard dev`
// answered 404, so the page ended blank.

let server: Server;
let origin = '';
beforeAll(async () => {
  server = createServer((request, response) => {
    const path = new URL(request.url ?? '/', 'http://localhost').pathname;
    if (takeLeave(path, request.url ?? '/', response)) return;
    response.writeHead(404); response.end();
  });
  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('no address');
  origin = `http://127.0.0.1:${String(address.port)}`;
});
afterAll(() => new Promise<void>((resolve) => { server.close(() => { resolve(); }); }));

test('Exit to Main leaves for the title on the same origin', async () => {
  const answer = await fetch(`${origin}/leave?to=%2F`, { redirect: 'manual' });
  expect(answer.status).toBe(302);
  expect(answer.headers.get('location')).toBe('/');
  expect(leaveTarget('/leave?to=%2Fslug%2Fpine-hollow%3Fskipintro')).toBe('/slug/pine-hollow?skipintro');
});

test('a leave never goes to another origin, or back to itself', () => {
  expect(leaveTarget('/leave?to=https%3A%2F%2Fevil.example%2F')).toBe('/');
  expect(leaveTarget('/leave?to=%2F%2Fevil.example%2Fx')).toBe('/');
  expect(leaveTarget('/leave?to=%2Fleave%3Fto%3D%2F')).toBe('/');
  expect(leaveTarget('/leave')).toBe('/');
});

test('dev and watch both answer the leave route', () => {
  for (const file of ['dev.ts', 'watch/watch.ts']) expect(readFileSync(new URL(file, import.meta.url), 'utf8')).toContain('takeLeave(path, request.url');
});
