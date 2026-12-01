// Input rules for the admin-users Edge Function. Plain TypeScript without
// Deno or npm imports, so the app's tests can check the same rules.

export type AccountRequest =
  | { action: "create"; email: string; password: string; reason: string }
  | { action: "set_password"; userId: string; password: string; reason: string };

export type CheckResult =
  | { ok: true; request: AccountRequest }
  | { ok: false; error: "INVALID_INPUT" | "INVALID_LOGIN" | "WEAK_PASSWORD" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// Ten characters at least, with a letter and a digit; bcrypt only uses the
// first 72 bytes.
export function strongEnough(password: unknown): password is string {
  return (
    typeof password === "string" &&
    password.length >= 10 &&
    new TextEncoder().encode(password).length <= 72 &&
    /\p{L}/u.test(password) &&
    /[0-9]/.test(password)
  );
}

export function checkRequest(body: unknown): CheckResult {
  if (!body || typeof body !== "object") return { ok: false, error: "INVALID_INPUT" };
  const value = body as Record<string, unknown>;
  const reason = typeof value.reason === "string" ? value.reason.trim() : "";
  if (reason.length < 3 || reason.length > 500) return { ok: false, error: "INVALID_INPUT" };
  if (!strongEnough(value.password)) return { ok: false, error: "WEAK_PASSWORD" };
  if (value.action === "create") {
    const email = typeof value.email === "string" ? value.email.trim().toLowerCase() : "";
    if (email.length > 254 || !EMAIL.test(email)) return { ok: false, error: "INVALID_LOGIN" };
    return { ok: true, request: { action: "create", email, password: value.password, reason } };
  }
  if (value.action === "set_password") {
    if (typeof value.userId !== "string" || !UUID.test(value.userId)) return { ok: false, error: "INVALID_INPUT" };
    return { ok: true, request: { action: "set_password", userId: value.userId, password: value.password, reason } };
  }
  return { ok: false, error: "INVALID_INPUT" };
}

// Supabase Auth error codes → the few answers the app understands.
export function authFailure(code: string | undefined, status: number | undefined) {
  if (code === "email_exists" || code === "user_already_exists") return { status: 409, error: "EXISTS" };
  if (code === "weak_password") return { status: 400, error: "WEAK_PASSWORD" };
  if (code === "email_address_invalid" || code === "validation_failed") return { status: 400, error: "INVALID_LOGIN" };
  if (code === "user_not_found" || status === 404) return { status: 404, error: "USER_NOT_FOUND" };
  return { status: 502, error: "AUTH_FAILED" };
}
