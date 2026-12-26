// Admin login for the support inbox.
//
// There is one admin and no user table, so the credential lives in an
// environment variable: ADMIN_PASSWORD_HASH holds a scrypt hash of the
// admin password (see scripts/hash-admin-password.mjs). The password
// itself is never stored. If the variable is missing or malformed,
// every check fails — the admin area stays locked instead of falling
// back to a default anyone could guess.
//
// A successful login sets a signed, expiring session cookie. The
// signing key is derived from the stored hash, so changing the
// password (new hash) also ends every existing session.

import {
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";

export const ADMIN_SESSION_COOKIE = "admin_session";

const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;
const SCRYPT_KEY_LENGTH = 64;

type ParsedHash = { salt: Buffer; hash: Buffer };

function parseStoredHash(value: string | undefined): ParsedHash | null {
  if (!value) return null;
  const parts = value.trim().split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return null;
  const salt = Buffer.from(parts[1], "base64");
  const hash = Buffer.from(parts[2], "base64");
  if (salt.length < 16 || hash.length !== SCRYPT_KEY_LENGTH) return null;
  return { salt, hash };
}

function storedHash(): string | null {
  const value = process.env.ADMIN_PASSWORD_HASH?.trim();
  return value && parseStoredHash(value) ? value : null;
}

export function adminAuthConfigured(): boolean {
  return storedHash() !== null;
}

// Used by the setup script's format and by tests. The salt is random
// per password, so the same password never produces the same hash.
export function hashAdminPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, SCRYPT_KEY_LENGTH);
  return `scrypt:${salt.toString("base64")}:${hash.toString("base64")}`;
}

export function verifyAdminPassword(candidate: string): boolean {
  const parsed = parseStoredHash(process.env.ADMIN_PASSWORD_HASH);
  if (!parsed || candidate.length === 0) return false;
  const derived = scryptSync(candidate, parsed.salt, SCRYPT_KEY_LENGTH);
  return timingSafeEqual(derived, parsed.hash);
}

function signingKey(): Buffer | null {
  const value = storedHash();
  if (!value) return null;
  return createHash("sha256").update(`admin-session:${value}`).digest();
}

function sign(payload: string, key: Buffer): string {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

export function createAdminSessionToken(now = Date.now()): string | null {
  const key = signingKey();
  if (!key) return null;
  const expiry = Math.floor(now / 1000) + SESSION_MAX_AGE_SECONDS;
  const payload = `v1.${expiry}`;
  return `${payload}.${sign(payload, key)}`;
}

export function isValidAdminSessionToken(
  token: string | null | undefined,
  now = Date.now(),
): boolean {
  const key = signingKey();
  if (!key || !token) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const expiry = Number(parts[1]);
  if (!Number.isFinite(expiry) || expiry <= Math.floor(now / 1000)) {
    return false;
  }
  const expected = Buffer.from(sign(`v1.${parts[1]}`, key));
  const given = Buffer.from(parts[2]);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function sessionTokenFromRequest(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === ADMIN_SESSION_COOKIE) return rest.join("=");
  }
  return null;
}

export function hasAdminSession(request: Request): boolean {
  return isValidAdminSessionToken(sessionTokenFromRequest(request));
}

// The session cookie is SameSite=Lax, which already keeps it off
// cross-site POSTs. Checking Origin as well means a forged form on
// another site cannot ride the login even if cookie rules change.
export function crossOriginGuard(request: Request): Response | null {
  if (request.method === "GET" || request.method === "HEAD") return null;
  const origin = request.headers.get("origin");
  if (!origin) return null;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return Response.json({ error: "Bad origin." }, { status: 403 });
  }
  if (originHost !== new URL(request.url).host) {
    return Response.json({ error: "Bad origin." }, { status: 403 });
  }
  return null;
}

// Guard for admin API routes. Returns the rejection response, or null
// when the request may proceed. Every admin route calls this itself
// instead of trusting the proxy matcher alone, so a future route
// cannot slip through unprotected.
export function adminGuard(request: Request): Response | null {
  if (!hasAdminSession(request)) {
    return Response.json(
      { error: "Admin login required." },
      { status: 401 },
    );
  }
  return crossOriginGuard(request);
}

function cookieAttributes(maxAge: number): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function adminSessionCookie(token: string): string {
  return `${ADMIN_SESSION_COOKIE}=${token}; ${cookieAttributes(SESSION_MAX_AGE_SECONDS)}`;
}

export function clearedAdminSessionCookie(): string {
  return `${ADMIN_SESSION_COOKIE}=; ${cookieAttributes(0)}`;
}

// Only ever send a freshly logged-in admin back inside /admin, never
// to an outside address supplied in the login link.
export function safeAdminNextPath(next: string | null | undefined): string {
  if (!next) return "/admin";
  if (!next.startsWith("/admin/") && next !== "/admin") return "/admin";
  if (next.startsWith("//") || next.startsWith("/admin/login")) {
    return "/admin";
  }
  return next;
}
