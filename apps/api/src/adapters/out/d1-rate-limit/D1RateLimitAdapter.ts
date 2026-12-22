import type {
  RateLimitPort,
  RateLimitResult,
} from "../../../application/ports/RateLimitPort";

export interface D1RateLimitOptions {
  db: D1Database;
  salt: string;
  perMinuteLimit: number;
  perIpDailyLimit?: number;
  globalDailyLimit: number;
}

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Fase 2: Contadores de ráfaga (IP hasheada) y tope diario global sobre Cloudflare D1.
 */
export class D1RateLimitAdapter implements RateLimitPort {
  constructor(private readonly options: D1RateLimitOptions) {}

  async checkAndConsume(
    ipAddress: string,
    now: Date,
  ): Promise<RateLimitResult> {
    const iso = now.toISOString();
    const minuteSlot = iso.slice(0, 16); // YYYY-MM-DDTHH:mm
    const daySlot = iso.slice(0, 10); // YYYY-MM-DD
    const ipHash = await sha256Hex(`${this.options.salt}:${ipAddress}`);

    const ipKey = `ip:${minuteSlot}:${ipHash}`;
    const ipDayKey = `ip-day:${daySlot}:${ipHash}`;
    const globalKey = `global:${daySlot}`;

    const ipCount = await this.incrementAndGet(ipKey, iso);
    if (ipCount > this.options.perMinuteLimit) {
      return { allowed: false, reason: "burst_limit" };
    }

    if (
      this.options.perIpDailyLimit !== undefined &&
      this.options.perIpDailyLimit > 0
    ) {
      const ipDailyCount = await this.incrementAndGet(ipDayKey, iso);
      if (ipDailyCount > this.options.perIpDailyLimit) {
        return { allowed: false, reason: "ip_daily_limit" };
      }
    }

    const globalCount = await this.incrementAndGet(globalKey, iso);
    if (globalCount > this.options.globalDailyLimit) {
      return { allowed: false, reason: "global_daily_limit" };
    }

    return { allowed: true };
  }

  private async incrementAndGet(key: string, isoNow: string): Promise<number> {
    const row = await this.options.db
      .prepare(
        `INSERT INTO rate_limit_buckets (bucket_key, count, updated_at)
         VALUES (?1, 1, ?2)
         ON CONFLICT(bucket_key) DO UPDATE SET count = count + 1, updated_at = excluded.updated_at
         RETURNING count`,
      )
      .bind(key, isoNow)
      .first<{ count: number }>();

    return row?.count ?? 1;
  }
}

/**
 * MVP (Fase 1): Permite avanzar con el corte vertical antes de activar D1.
 */
export class AllowAllRateLimitAdapter implements RateLimitPort {
  async checkAndConsume(): Promise<RateLimitResult> {
    return { allowed: true };
  }
}
