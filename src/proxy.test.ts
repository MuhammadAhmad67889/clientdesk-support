import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ADMIN_SESSION_COOKIE,
  createAdminSessionToken,
  hashAdminPassword,
} from "./lib/admin-auth";
import { config, proxy } from "./proxy";

beforeEach(() => {
  vi.stubEnv("ADMIN_PASSWORD_HASH", hashAdminPassword("a-long-test-password"));
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function request(path: string, token?: string | null) {
  const headers = new Headers();
  if (token) headers.set("cookie", `${ADMIN_SESSION_COOKIE}=${token}`);
  return new NextRequest(`http://localhost${path}`, { headers });
}

describe("proxy", () => {
  it("redirects signed-out visitors from every admin page to login", () => {
    for (const path of [
      "/admin",
      "/admin/analytics",
      "/admin/evals",
      "/admin/tickets/tick-1",
    ]) {
      const response = proxy(request(path));
      expect(response.status).toBe(307);
      const location = new URL(response.headers.get("location") ?? "");
      expect(location.pathname).toBe("/admin/login");
      expect(location.searchParams.get("next")).toBe(path);
    }
  });

  it("answers 401 for signed-out admin API and eval requests", async () => {
    for (const path of [
      "/api/admin/analytics",
      "/api/admin/tickets/tick-1/reply",
      "/api/admin/tickets/tick-1/close",
      "/api/evals/run",
    ]) {
      const response = proxy(request(path));
      expect(response.status).toBe(401);
    }
  });

  it("lets a signed-in admin through to pages and APIs", () => {
    const token = createAdminSessionToken();
    for (const path of ["/admin", "/api/admin/analytics", "/api/evals/run"]) {
      const response = proxy(request(path, token));
      expect(response.headers.get("x-middleware-next")).toBe("1");
    }
  });

  it("keeps the login page and login/logout endpoints reachable", () => {
    for (const path of [
      "/admin/login",
      "/api/admin/login",
      "/api/admin/logout",
    ]) {
      const response = proxy(request(path));
      expect(response.headers.get("x-middleware-next")).toBe("1");
    }
  });

  it("only matches admin paths, so public chat and tickets stay open", () => {
    expect(config.matcher).toEqual([
      "/admin/:path*",
      "/api/admin/:path*",
      "/api/evals/:path*",
    ]);
  });
});
