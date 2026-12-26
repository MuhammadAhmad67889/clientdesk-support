import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({
  prisma: {
    conversation: { create: vi.fn(), findUnique: vi.fn() },
    message: { create: vi.fn() },
    ticket: {
      create: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
  },
}));

import { prisma } from "@/lib/db";
import { POST as reply } from "./reply/route";
import { POST as close } from "./close/route";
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


function ticketRow() {
  return {
    id: "tick-1",
    conversationId: "conv-1",
    status: "open",
    escalated: true,
    resolvedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

describe("POST /api/admin/tickets/[id]/reply", () => {
  it("stores the human reply", async () => {
    vi.mocked(prisma.ticket.findUnique).mockResolvedValue(ticketRow());
    vi.mocked(prisma.message.create).mockResolvedValue({
      id: "msg-9",
      conversationId: "conv-1",
      role: "human",
      body: "On it.",
      citations: [],
      mode: "demo",
      createdAt: new Date(),
    });

    const response = await reply(
      new Request("http://localhost/api/admin/tickets/tick-1/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...adminHeaders() },
        body: JSON.stringify({ content: "On it." }),
      }),
      { params: Promise.resolve({ id: "tick-1" }) },
    );
    expect(response.status).toBe(200);

    const data = (await response.json()) as { role: string };
    expect(data.role).toBe("human");
  });

  it("returns 400 for an empty reply and 404 for an unknown ticket", async () => {
    const empty = await reply(
      new Request("http://localhost/api/admin/tickets/tick-1/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...adminHeaders() },
        body: JSON.stringify({ content: "  " }),
      }),
      { params: Promise.resolve({ id: "tick-1" }) },
    );
    expect(empty.status).toBe(400);

    vi.mocked(prisma.ticket.findUnique).mockResolvedValue(null);
    const unknown = await reply(
      new Request("http://localhost/api/admin/tickets/nope/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...adminHeaders() },
        body: JSON.stringify({ content: "On it." }),
      }),
      { params: Promise.resolve({ id: "nope" }) },
    );
    expect(unknown.status).toBe(404);
  });
});

describe("POST /api/admin/tickets/[id]/close", () => {
  it("resolves the ticket, and 404s when it does not exist", async () => {
    vi.mocked(prisma.ticket.update).mockResolvedValue({
      ...ticketRow(),
      status: "resolved",
      resolvedAt: new Date(),
    });

    const response = await close(new Request("http://localhost/x", {
        method: "POST",
        headers: adminHeaders(),
      }), {
      params: Promise.resolve({ id: "tick-1" }),
    });
    expect(response.status).toBe(200);

    const data = (await response.json()) as { status: string };
    expect(data.status).toBe("resolved");

    vi.mocked(prisma.ticket.update).mockRejectedValue(new Error("not found"));
    const unknown = await close(new Request("http://localhost/x", {
        method: "POST",
        headers: adminHeaders(),
      }), {
      params: Promise.resolve({ id: "nope" }),
    });
    expect(unknown.status).toBe(404);
  });
});

describe("signed-out admin ticket requests", () => {
  it("rejects reply and close without a session", async () => {
    const replyResponse = await reply(
      new Request("http://localhost/api/admin/tickets/tick-1/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: "On it." }),
      }),
      { params: Promise.resolve({ id: "tick-1" }) },
    );
    expect(replyResponse.status).toBe(401);

    const closeResponse = await close(
      new Request("http://localhost/api/admin/tickets/tick-1/close", {
        method: "POST",
      }),
      { params: Promise.resolve({ id: "tick-1" }) },
    );
    expect(closeResponse.status).toBe(401);
  });
});
