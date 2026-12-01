import { describe, expect, it } from "vitest";
import { authFailure, checkRequest, strongEnough } from "../supabase/functions/admin-users/rules";
import { suggestPassword } from "@/lib/admin/password";
import {
  USERNAME_DOMAIN,
  loginEmail,
  normalizeUsername,
  signInError,
  usernameOf,
} from "@/lib/auth/access";

describe("admin-users function rules", () => {
  it("accepts a new username account with a strong temporary password", () => {
    const result = checkRequest({
      action: "create",
      email: ` Kassa-Test@${USERNAME_DOMAIN} `,
      password: "k7mq-p3xd-9vta",
      reason: "Nieuw fictief kassa-account",
    });
    expect(result).toEqual({
      ok: true,
      request: {
        action: "create",
        email: `kassa-test@${USERNAME_DOMAIN}`,
        password: "k7mq-p3xd-9vta",
        reason: "Nieuw fictief kassa-account",
      },
    });
  });
  it("rejects weak, overlong or missing passwords and reasons", () => {
    for (const password of ["kort1", "alleenletters", "1234567890", "a1".repeat(40), undefined])
      expect(checkRequest({ action: "create", email: "a@b.nl", password, reason: "Fictief" })).toEqual({
        ok: false,
        error: "WEAK_PASSWORD",
      });
    expect(checkRequest({ action: "create", email: "a@b.nl", password: "k7mq-p3xd-9vta", reason: "x" })).toEqual({
      ok: false,
      error: "INVALID_INPUT",
    });
    expect(strongEnough("ééééééééé1")).toBe(true);
  });
  it("needs a valid login for new accounts and a user id for new passwords", () => {
    expect(checkRequest({ action: "create", email: "geen-adres", password: "k7mq-p3xd-9vta", reason: "Fictief" })).toEqual({
      ok: false,
      error: "INVALID_LOGIN",
    });
    expect(checkRequest({ action: "set_password", userId: "1", password: "k7mq-p3xd-9vta", reason: "Fictief" })).toEqual({
      ok: false,
      error: "INVALID_INPUT",
    });
    expect(checkRequest({ action: "delete", userId: "20000000-0000-0000-0000-000000000001", password: "k7mq-p3xd-9vta", reason: "Fictief" })).toEqual({
      ok: false,
      error: "INVALID_INPUT",
    });
  });
  it("translates Supabase Auth errors into a few clear answers", () => {
    expect(authFailure("email_exists", 422)).toEqual({ status: 409, error: "EXISTS" });
    expect(authFailure("weak_password", 422)).toEqual({ status: 400, error: "WEAK_PASSWORD" });
    expect(authFailure("email_address_invalid", 400)).toEqual({ status: 400, error: "INVALID_LOGIN" });
    expect(authFailure(undefined, 404)).toEqual({ status: 404, error: "USER_NOT_FOUND" });
    expect(authFailure("unexpected_failure", 500)).toEqual({ status: 502, error: "AUTH_FAILED" });
  });
});

describe("temporary passwords", () => {
  it("are three readable groups that always pass the password rule", () => {
    for (let i = 0; i < 300; i++) {
      const password = suggestPassword();
      expect(password).toMatch(/^[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}$/);
      expect(strongEnough(password)).toBe(true);
    }
  });
  it("skips biased random bytes instead of favouring characters", () => {
    let call = 0;
    // First call: only high bytes (all skipped), then usable bytes.
    const random = (size: number) =>
      call++ === 0 ? new Uint8Array(size).fill(250) : Uint8Array.from({ length: size }, (_, i) => i * 7);
    expect(suggestPassword(random)).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
    expect(call).toBe(2);
  });
});

describe("login names", () => {
  it("treats spaces and capitals in a username as the same name", () => {
    expect(normalizeUsername(" Kassa Heiloo ")).toBe("kassa-heiloo");
    expect(loginEmail("OS Kassa")).toBe(`os-kassa@${USERNAME_DOMAIN}`);
    expect(loginEmail("Naam@Voorbeeld.NL")).toBe("naam@voorbeeld.nl");
    expect(loginEmail("x")).toBeNull();
    expect(loginEmail("kassa/heiloo")).toBeNull();
  });
  it("shows the name to type for username accounts only", () => {
    expect(usernameOf(`kassa-heiloo@${USERNAME_DOMAIN}`)).toBe("kassa-heiloo");
    expect(usernameOf("naam@voorbeeld.nl")).toBeNull();
  });
  it("explains a failed sign-in in words a colleague can act on", () => {
    expect(signInError("invalid_credentials")).toMatch(/klopt niet/);
    expect(signInError("email_not_confirmed")).toMatch(/nieuw wachtwoord/);
    expect(signInError(undefined, 429)).toMatch(/Te veel pogingen/);
    expect(signInError("unexpected_failure")).toMatch(/verbinding/);
  });
});
