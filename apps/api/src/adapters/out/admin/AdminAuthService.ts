const encoder = new TextEncoder();
import type { AdminAuthPort } from "../../../application/ports/AdminPorts";
const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
const fromB64url = (value: string) => {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(
    atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")),
    (char) => char.charCodeAt(0),
  );
};

export interface AdminAuthConfig {
  email: string;
  passwordHash: string;
  jwtSecret: string;
  issuer: string;
  audience: string;
  ttlSeconds?: number;
}

export class AdminAuthService implements AdminAuthPort {
  constructor(private readonly config: AdminAuthConfig) {
    if (config.jwtSecret.length < 32)
      throw new Error("JWT_SECRET must contain at least 32 characters.");
  }

  async verifyCredentials(email: string, password: string): Promise<boolean> {
    if (email.toLocaleLowerCase() !== this.config.email.toLocaleLowerCase())
      return false;
    const [scheme, iterationsText, salt, expectedText] =
      this.config.passwordHash.split("$");
    const iterations = Number(iterationsText);
    if (
      scheme !== "pbkdf2-sha256" ||
      !Number.isInteger(iterations) ||
      iterations !== 100_000 ||
      !salt ||
      !expectedText
    )
      return false;
    const material = await crypto.subtle.importKey(
      "raw",
      encoder.encode(password),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const derived = new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: "PBKDF2", hash: "SHA-256", salt: fromB64url(salt), iterations },
        material,
        256,
      ),
    );
    const expected = fromB64url(expectedText);
    let difference = derived.length ^ expected.length;
    for (
      let index = 0;
      index < Math.max(derived.length, expected.length);
      index++
    )
      difference |= (derived[index] ?? 0) ^ (expected[index] ?? 0);
    return difference === 0;
  }

  async issueToken(): Promise<{ token: string; expiresAt: string }> {
    const now = Math.floor(Date.now() / 1000);
    const exp = now + (this.config.ttlSeconds ?? 900);
    const head = b64url(
      encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })),
    );
    const body = b64url(
      encoder.encode(
        JSON.stringify({
          iss: this.config.issuer,
          aud: this.config.audience,
          sub: this.config.email,
          iat: now,
          exp,
        }),
      ),
    );
    const content = `${head}.${body}`;
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(this.config.jwtSecret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const signature = b64url(
      new Uint8Array(
        await crypto.subtle.sign("HMAC", key, encoder.encode(content)),
      ),
    );
    return {
      token: `${content}.${signature}`,
      expiresAt: new Date(exp * 1000).toISOString(),
    };
  }

  async verifyToken(token: string): Promise<boolean> {
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    try {
      const header = JSON.parse(
        new TextDecoder().decode(fromB64url(parts[0]!)),
      ) as { alg?: string };
      const claims = JSON.parse(
        new TextDecoder().decode(fromB64url(parts[1]!)),
      ) as { iss?: string; aud?: string; exp?: number; sub?: string };
      if (
        header.alg !== "HS256" ||
        claims.iss !== this.config.issuer ||
        claims.aud !== this.config.audience ||
        claims.sub !== this.config.email ||
        !claims.exp ||
        claims.exp <= Date.now() / 1000
      )
        return false;
      const key = await crypto.subtle.importKey(
        "raw",
        encoder.encode(this.config.jwtSecret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["verify"],
      );
      return crypto.subtle.verify(
        "HMAC",
        key,
        fromB64url(parts[2]!),
        encoder.encode(`${parts[0]}.${parts[1]}`),
      );
    } catch {
      return false;
    }
  }
}

export async function hashAdminPassword(
  password: string,
  iterations = 100_000,
): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derived = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations },
      material,
      256,
    ),
  );
  return `pbkdf2-sha256$${iterations}$${b64url(salt)}$${b64url(derived)}`;
}
