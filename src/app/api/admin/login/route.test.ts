import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { adminGuard, hashAdminPassword } from "@/lib/admin-auth";
import { POST as login } from "./route";
import { POST as logout } from "../logout/route";

const PASSWORD = "a-long-test-password";

beforeEach(() => {
  vi.stubEnv("ADMIN_PASSWORD_HASH", hashAdminPassword(PASSWORD));
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function loginRequest(password: string, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ password }),
  });
}

describe("POST /api/admin/login", () => {
  it("rejects a wrong password and sets no cookie", async () => {
    const response = await login(loginRequest("wrong-password"));
    expect(response.status).toBe(401);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("signs the admin in with the right password", async () => {
    const response = await login(loginRequest(PASSWORD));
    expect(response.status).toBe(200);

    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("admin_session=");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");

    // The issued cookie really does pass the admin guard.
    const session = cookie.split(";")[0];
    const guarded = new Request("http://localhost/api/admin/analytics", {
      headers: { cookie: session },
    });
    expect(adminGuard(guarded)).toBeNull();
  });

  it("refuses login in production when no hash is configured", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_PASSWORD_HASH", "");
    const response = await login(loginRequest(PASSWORD));
    expect(response.status).toBe(503);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("rejects a cross-site login attempt", async () => {
    const response = await login(
      loginRequest(PASSWORD, { origin: "https://evil.example" }),
    );
    expect(response.status).toBe(403);
  });
});

describe("POST /api/admin/logout", () => {
  it("clears the session cookie", async () => {
    const response = await logout(
      new Request("http://localhost/api/admin/logout", { method: "POST" }),
    );
    expect(response.status).toBe(200);
    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("admin_session=;");
    expect(cookie).toContain("Max-Age=0");
  });
});
