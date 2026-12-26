// POST /api/admin/login — sign in to the admin inbox.
//
// Body: { "password": "..." }
// The password is checked against the scrypt hash in
// ADMIN_PASSWORD_HASH. When that variable is not set, login is
// refused outright instead of accepting some default password.

import {
  adminAuthConfigured,
  adminSessionCookie,
  createAdminSessionToken,
  crossOriginGuard,
  verifyAdminPassword,
} from "@/lib/admin-auth";
import { clientKey, rateLimited } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const limited = rateLimited(`login:${clientKey(request)}`, 10, 600_000);
  if (limited) return limited;
  const badOrigin = crossOriginGuard(request);
  if (badOrigin) return badOrigin;

  if (!adminAuthConfigured()) {
    return Response.json(
      { error: "Admin login is not set up yet." },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  const password =
    body !== null && typeof body === "object"
      ? (body as { password?: unknown }).password
      : undefined;

  if (typeof password !== "string" || !verifyAdminPassword(password)) {
    return Response.json({ error: "Wrong password." }, { status: 401 });
  }

  const token = createAdminSessionToken();
  if (!token) {
    return Response.json(
      { error: "Admin login is not set up yet." },
      { status: 503 },
    );
  }

  return Response.json(
    { ok: true },
    { headers: { "Set-Cookie": adminSessionCookie(token) } },
  );
}
