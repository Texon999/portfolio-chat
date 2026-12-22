export interface RateLimitResult {
  allowed: boolean;
  reason?: "burst_limit" | "ip_daily_limit" | "global_daily_limit";
}

export interface RateLimitPort {
  checkAndConsume(ipAddress: string, now: Date): Promise<RateLimitResult>;
}
