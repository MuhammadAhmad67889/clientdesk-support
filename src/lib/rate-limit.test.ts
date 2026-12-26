import { beforeEach, describe, expect, it } from "vitest";
import { rateLimited, resetRateLimitsForTests } from "./rate-limit";

describe("rate limit", () => {
  beforeEach(() => resetRateLimitsForTests());

  it("allows requests up to the limit, then returns 429", async () => {
    expect(rateLimited("chat:1.2.3.4", 2, 60_000, 0)).toBeNull();
    expect(rateLimited("chat:1.2.3.4", 2, 60_000, 1)).toBeNull();
    const blocked = rateLimited("chat:1.2.3.4", 2, 60_000, 2);
    expect(blocked?.status).toBe(429);
    expect(blocked?.headers.get("retry-after")).toBe("60");
  });

  it("keeps separate keys separate and resets after the window", () => {
    rateLimited("chat:a", 1, 1_000, 0);
    expect(rateLimited("chat:b", 1, 1_000, 0)).toBeNull();
    expect(rateLimited("chat:a", 1, 1_000, 1_001)).toBeNull();
  });
});
