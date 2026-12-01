import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { devShortcut, totpCode } = await import("@/lib/auth/dev-shortcut");

// RFC 6238 test secret "12345678901234567890" in base32.
const SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("development login shortcut", () => {
  it("produces the same codes as an authenticator app (RFC 6238 vectors)", () => {
    expect(totpCode(SECRET, 59_000)).toBe("287082");
    expect(totpCode(SECRET, 1_111_111_109_000)).toBe("081804");
    expect(totpCode(SECRET, 1_234_567_890_000)).toBe("005924");
    // Spaces and lower case, as shown by some apps, are accepted.
    expect(devShortcut({ NODE_ENV: "development", NEXT_PUBLIC_APP_ENV: "test", DEV_TOTP_SECRET: "gezd gnbv gy3t qojq gezd gnbv gy3t qojq" })?.totpSecret).toBe(SECRET);
  });
  it("is off outside npm run dev on the test environment", () => {
    const values = { DEV_LOGIN: "vince", DEV_PASSWORD: "fictief", DEV_TOTP_SECRET: SECRET };
    expect(devShortcut({ ...values, NODE_ENV: "production", NEXT_PUBLIC_APP_ENV: "test" })).toBeNull();
    expect(devShortcut({ ...values, NODE_ENV: "development", NEXT_PUBLIC_APP_ENV: "production" })).toBeNull();
    expect(devShortcut({ NODE_ENV: "development", NEXT_PUBLIC_APP_ENV: "test" })).toBeNull();
    expect(devShortcut({ ...values, NODE_ENV: "development", NEXT_PUBLIC_APP_ENV: "test" })).toEqual({
      login: "vince",
      password: "fictief",
      totpSecret: SECRET,
    });
  });
});
