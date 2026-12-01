// oxlint-disable-next-line import/no-nodejs-modules -- dev's and watch's loopback servers answer the page's leave route.
import type { ServerResponse } from 'node:http';

// meta QA 12-01 row 2 (t24's zone reviews, at Jake's request): Exit to Main, a reload the game makes and a zone switch leave
// through `/leave?to=<path>` (engine `freshPage.ts`), which a release's host answers. `wildshard dev` and `watch` answered it
// 404, so Exit to Main ended on a blank page. Both servers now send the page on to that path on their own origin, or `/`.

const LEAVE = '/leave';
/** The leave route's one field (engine `freshPage.ts` `throughLeave`), the same-origin path the page goes on to: a route's
 *  address, read off the request line, never a game switch. */
const NEXT = /[?&]to=([^&#]*)/u;

/** Where a leave request goes: its `to`, when that is a path on this origin and not the leave route itself; else `/`. */
export function leaveTarget(requestUrl: string): string {
  const base = 'http://dev.invalid';
  try {
    const field = NEXT.exec(requestUrl)?.[1];
    if (field === undefined) return '/';
    const next = new URL(decodeURIComponent(field.replaceAll('+', ' ')), base);
    return next.origin === base && next.pathname !== LEAVE ? `${next.pathname}${next.search}${next.hash}` : '/';
  } catch { return '/'; }
}

/** Answer the leave route: true when this request was one (a 302 to `leaveTarget`). */
export function takeLeave(path: string, requestUrl: string, response: ServerResponse): boolean {
  if (path !== LEAVE) return false;
  response.writeHead(302, { Location: leaveTarget(requestUrl) }); response.end();
  return true;
}
