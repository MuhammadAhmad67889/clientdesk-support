import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({
  prisma: {
    conversation: { create: vi.fn(), findUnique: vi.fn(), count: vi.fn() },
    message: { create: vi.fn(), findMany: vi.fn() },
    ticket: {
      create: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    evalScenario: { findMany: vi.fn() },
    evalRun: { create: vi.fn(), findMany: vi.fn() },
  },
}));

import { prisma } from "@/lib/db";
import { GET } from "./route";
import {
  ADMIN_SESSION_COOKIE,
  createAdminSessionToken,
  hashAdminPassword,
} from "@/lib/admin-auth";

// These routes need an admin session now, so the tests sign in the
// same way the login route does: hash in the environment, signed
// cookie on the request.
function adminHeaders() {
  vi.stubEnv("ADMIN_PASSWORD_HASH", hashAdminPassword("a-long-test-password"));
  return { cookie: `${ADMIN_SESSION_COOKIE}=${createAdminSessionToken()}` };
}

afterEach(() => {
  vi.unstubAllEnvs();
});


describe("GET /api/admin/analytics", () => {
  it("returns the computed summary", async () => {
    vi.mocked(prisma.conversation.count).mockResolvedValue(1);
    vi.mocked(prisma.message.findMany).mockResolvedValue([
      {
        id: "msg-1",
        conversationId: "conv-1",
        role: "user",
        body: "What is the free plan limit?",
        citations: [],
        mode: "demo",
        createdAt: new Date(),
      },
      {
        id: "msg-2",
        conversationId: "conv-1",
        role: "agent",
        body: "The Free plan allows 10 clients and 30 invoices.",
        citations: ["ClientDesk pricing page"],
        mode: "demo",
        createdAt: new Date(),
      },
    ]);
    vi.mocked(prisma.ticket.findMany).mockResolvedValue([]);

    const response = await GET(
      new Request("http://localhost/api/admin/analytics", {
        headers: adminHeaders(),
      }),
    );
    expect(response.status).toBe(200);

    const data = (await response.json()) as {
      totalQuestions: number;
      answered: number;
      answerRate: number;
    };
    expect(data.totalQuestions).toBe(1);
    expect(data.answered).toBe(1);
    expect(data.answerRate).toBe(100);
  });

  it("rejects a signed-out request", async () => {
    const response = await GET(
      new Request("http://localhost/api/admin/analytics"),
    );
    expect(response.status).toBe(401);
  });

  it("returns 503 when the database is unreachable", async () => {
    vi.mocked(prisma.conversation.count).mockRejectedValue(
      new Error("database down"),
    );

    const response = await GET(
      new Request("http://localhost/api/admin/analytics", {
        headers: adminHeaders(),
      }),
    );
    expect(response.status).toBe(503);
  });
});
