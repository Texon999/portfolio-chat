import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it } from "vitest";
import { D1RateLimitAdapter } from "../../src/adapters/out/d1-rate-limit/D1RateLimitAdapter";

const db = (env as typeof env & { DB: D1Database }).DB;
const salt = "rate-limit-test-salt-00000000000000000000";

afterEach(async () => {
  await db.prepare("DELETE FROM rate_limit_buckets").run();
});

describe("D1RateLimitAdapter", () => {
  it("limits bursts per hashed IP without storing raw addresses", async () => {
    const adapter = new D1RateLimitAdapter({
      db,
      salt,
      perMinuteLimit: 2,
      perIpDailyLimit: 10,
      globalDailyLimit: 10,
    });
    const now = new Date("2026-12-21T12:00:10Z");

    expect(await adapter.checkAndConsume("203.0.113.10", now)).toEqual({
      allowed: true,
    });
    expect(await adapter.checkAndConsume("203.0.113.10", now)).toEqual({
      allowed: true,
    });
    expect(await adapter.checkAndConsume("203.0.113.10", now)).toEqual({
      allowed: false,
      reason: "burst_limit",
    });

    const rows = await db
      .prepare("SELECT bucket_key FROM rate_limit_buckets")
      .all<{ bucket_key: string }>();
    expect(
      rows.results.some((row) => row.bucket_key.includes("203.0.113.10")),
    ).toBe(false);
  });

  it("limits requests per IP and day across different minutes", async () => {
    const adapter = new D1RateLimitAdapter({
      db,
      salt,
      perMinuteLimit: 5,
      perIpDailyLimit: 2,
      globalDailyLimit: 10,
    });

    expect(
      await adapter.checkAndConsume(
        "203.0.113.20",
        new Date("2026-12-21T12:00:00Z"),
      ),
    ).toEqual({ allowed: true });
    expect(
      await adapter.checkAndConsume(
        "203.0.113.20",
        new Date("2026-12-21T12:01:00Z"),
      ),
    ).toEqual({ allowed: true });
    expect(
      await adapter.checkAndConsume(
        "203.0.113.20",
        new Date("2026-12-21T12:02:00Z"),
      ),
    ).toEqual({ allowed: false, reason: "ip_daily_limit" });
    expect(
      await adapter.checkAndConsume(
        "203.0.113.21",
        new Date("2026-12-21T12:02:00Z"),
      ),
    ).toEqual({ allowed: true });
  });

  it("keeps the global daily cap", async () => {
    const adapter = new D1RateLimitAdapter({
      db,
      salt,
      perMinuteLimit: 5,
      globalDailyLimit: 2,
    });
    const now = new Date("2026-12-21T13:00:00Z");

    expect(await adapter.checkAndConsume("203.0.113.30", now)).toEqual({
      allowed: true,
    });
    expect(await adapter.checkAndConsume("203.0.113.31", now)).toEqual({
      allowed: true,
    });
    expect(await adapter.checkAndConsume("203.0.113.32", now)).toEqual({
      allowed: false,
      reason: "global_daily_limit",
    });
  });
});
