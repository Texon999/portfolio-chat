import { describe, expect, it } from "vitest";
import {
  AdminAuthService,
  hashAdminPassword,
} from "../../src/adapters/out/admin/AdminAuthService";

describe("AdminAuthService", () => {
  it("verifies PBKDF2 credentials and issues an explicit HS256 token", async () => {
    const passwordHash = await hashAdminPassword(
      "correct horse battery staple",
      100_000,
    );
    const auth = new AdminAuthService({
      email: "admin@example.test",
      passwordHash,
      jwtSecret: "this-is-a-test-secret-with-32-chars-minimum",
      issuer: "portfolio-chat",
      audience: "portfolio-chat-admin",
    });
    expect(
      await auth.verifyCredentials(
        "admin@example.test",
        "correct horse battery staple",
      ),
    ).toBe(true);
    expect(await auth.verifyCredentials("admin@example.test", "wrong")).toBe(
      false,
    );
    const session = await auth.issueToken();
    expect(session.token.split(".")).toHaveLength(3);
    expect(await auth.verifyToken(session.token)).toBe(true);
    expect(await auth.verifyToken(`${session.token}x`)).toBe(false);
  });
});
