// Keeps visitors out of the admin pages and admin API routes.
//
// Pages redirect to the login form; API routes answer 401. The login
// page and login/logout endpoints stay reachable, otherwise nobody
// could ever sign in. Public chat and ticket routes are not matched
// here and stay public. Admin API routes also check the session
// themselves (see adminGuard), so this matcher is not the only lock.

import { NextResponse, type NextRequest } from "next/server";

import { hasAdminSession } from "./lib/admin-auth";

const OPEN_PATHS = new Set([
  "/admin/login",
  "/api/admin/login",
  "/api/admin/logout",
]);

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (OPEN_PATHS.has(pathname) || hasAdminSession(request)) {
    return NextResponse.next();
  }
  if (pathname.startsWith("/api/")) {
    return Response.json(
      { error: "Admin login required." },
      { status: 401 },
    );
  }
  const loginUrl = new URL("/admin/login", request.url);
  loginUrl.searchParams.set("next", pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*", "/api/evals/:path*"],
};
