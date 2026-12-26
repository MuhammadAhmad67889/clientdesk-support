// POST /api/admin/logout — end the admin session.
//
// Clearing the cookie needs no session of its own, so a stale cookie
// can always be dropped. The token itself is stateless, so logout
// works by removing it from the browser; it also expires on its own.

import {
  clearedAdminSessionCookie,
  crossOriginGuard,
} from "@/lib/admin-auth";

export async function POST(request: Request) {
  const badOrigin = crossOriginGuard(request);
  if (badOrigin) return badOrigin;

  return Response.json(
    { ok: true },
    { headers: { "Set-Cookie": clearedAdminSessionCookie() } },
  );
}
