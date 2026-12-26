import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ADMIN_SESSION_COOKIE,
  adminAuthConfigured,
  adminGuard,
  adminSessionCookie,
  createAdminSessionToken,
  hashAdminPassword,
  isValidAdminSessionToken,
  safeAdminNextPath,
  verifyAdminPassword,
} from "./admin-auth";

const PASSWORD = "a-long-test-password";

beforeEach(() => {
  vi.stubEnv("ADMIN_PASSWORD_HASH", hashAdminPassword(PASSWORD));
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function requestWithCookie(token: string | null, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (token) headers.set("cookie", `${ADMIN_SESSION_COOKIE}=${token}`);
  return new Request("http://localhost/api/admin/analytics", {
    ...init,
    headers,
  });
}

describe("admin password", () => {
  it("accepts the right password and rejects a wrong one", () => {
    expect(adminAuthConfigured()).toBe(true);
    expect(verifyAdminPassword(PASSWORD)).toBe(true);
    expect(verifyAdminPassword("not-the-password")).toBe(false);
    expect(verifyAdminPassword("")).toBe(false);
  });

  it("fails closed when the hash is missing or malformed", () => {
    vi.stubEnv("ADMIN_PASSWORD_HASH", "");
    expect(adminAuthConfigured()).toBe(false);
    expect(verifyAdminPassword(PASSWORD)).toBe(false);
    expect(createAdminSessionToken()).toBeNull();

    vi.stubEnv("ADMIN_PASSWORD_HASH", "not-a-real-hash");
    expect(adminAuthConfigured()).toBe(false);
    expect(verifyAdminPassword(PASSWORD)).toBe(false);
  });

  it("fails closed in production when the hash is unset", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_PASSWORD_HASH", "");
    expect(adminAuthConfigured()).toBe(false);
    expect(adminGuard(requestWithCookie(null))?.status).toBe(401);
  });
});

describe("admin session token", () => {
  it("accepts a fresh token and rejects a tampered one", () => {
    const token = createAdminSessionToken();
    expect(token).not.toBeNull();
    expect(isValidAdminSessionToken(token)).toBe(true);
    expect(isValidAdminSessionToken(`${token}x`)).toBe(false);
    expect(isValidAdminSessionToken("v1.9999999999.forged")).toBe(false);
    expect(isValidAdminSessionToken(null)).toBe(false);
  });

  it("rejects an expired token", () => {
    const eightDaysAgo = Date.now() - 8 * 24 * 60 * 60 * 1000;
    const token = createAdminSessionToken(eightDaysAgo);
    expect(isValidAdminSessionToken(token)).toBe(false);
  });

  it("stops working when the password hash changes", () => {
    const token = createAdminSessionToken();
    vi.stubEnv("ADMIN_PASSWORD_HASH", hashAdminPassword("a-new-password-1"));
    expect(isValidAdminSessionToken(token)).toBe(false);
  });
});

describe("adminGuard", () => {
  it("rejects a request with no session", () => {
    expect(adminGuard(requestWithCookie(null))?.status).toBe(401);
    expect(adminGuard(requestWithCookie("forged"))?.status).toBe(401);
  });

  it("lets a signed-in admin through", () => {
    const token = createAdminSessionToken();
    expect(adminGuard(requestWithCookie(token))).toBeNull();
  });

  it("rejects a cross-site POST even with a session", () => {
    const token = createAdminSessionToken();
    const forged = requestWithCookie(token, {
      method: "POST",
      headers: { origin: "https://evil.example" },
    });
    expect(adminGuard(forged)?.status).toBe(403);

    const own = requestWithCookie(token, {
      method: "POST",
      headers: { origin: "http://localhost" },
    });
    expect(adminGuard(own)).toBeNull();
  });
});

describe("session cookie", () => {
  it("is HttpOnly and SameSite=Lax, and Secure in production", () => {
    const cookie = adminSessionCookie("token");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).not.toContain("Secure");

    vi.stubEnv("NODE_ENV", "production");
    expect(adminSessionCookie("token")).toContain("Secure");
  });
});

describe("safeAdminNextPath", () => {
  it("keeps admin paths and drops outside addresses", () => {
    expect(safeAdminNextPath("/admin/tickets/1")).toBe("/admin/tickets/1");
    expect(safeAdminNextPath("/admin")).toBe("/admin");
    expect(safeAdminNextPath("https://evil.example")).toBe("/admin");
    expect(safeAdminNextPath("//evil.example")).toBe("/admin");
    expect(safeAdminNextPath("/chat")).toBe("/admin");
    expect(safeAdminNextPath("/admin/login")).toBe("/admin");
    expect(safeAdminNextPath(null)).toBe("/admin");
  });
});
