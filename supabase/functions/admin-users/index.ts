// OS Werkplek: accounts aanmaken (beheerder of rol met 'users.create') en
// wachtwoorden instellen (alleen beheerder).
//
// The secret key only exists inside this Supabase function; the app itself
// keeps using the publishable key. Every call is checked by the database
// with the caller's own token (permission + verified authenticator)
// and audited in public.access_events. Passwords are never logged or stored.
//
// Deploy: npx supabase functions deploy admin-users --project-ref <test-ref>
// (verify_jwt is off in config.toml; authorization happens below.)
// Same exact version as the app (package.json), so behaviour matches.
import { createClient } from "npm:@supabase/supabase-js@2.118.0";
import { authFailure, checkRequest } from "./rules.ts";

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

// New projects expose JSON key lists; older ones the legacy JWT keys.
function projectKey(listName: string, legacyName: string) {
  try {
    const keys = JSON.parse(Deno.env.get(listName) ?? "{}");
    if (typeof keys.default === "string" && keys.default) return keys.default as string;
  } catch {
    // Fall back to the legacy key below.
  }
  return Deno.env.get(legacyName) ?? "";
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return reply(405, { error: "METHOD_NOT_ALLOWED" });
  const authorization = request.headers.get("Authorization") ?? "";
  if (!/^Bearer [A-Za-z0-9._~+/=-]+$/.test(authorization)) return reply(401, { error: "UNAUTHENTICATED" });

  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const publishable = projectKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
  const secret = projectKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !publishable || !secret) return reply(500, { error: "FUNCTION_NOT_CONFIGURED" });
  const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

  // PostgREST verifies the caller's token; the database decides.
  const caller = createClient(url, publishable, {
    ...options,
    global: { headers: { Authorization: authorization } },
  });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return reply(400, { error: "INVALID_INPUT" });
  }
  const checked = checkRequest(body);
  if (!checked.ok) return reply(400, { error: checked.error });
  const command = checked.request;

  // Creating: administrators and roles with 'users.create'. Passwords of
  // existing accounts: administrators only.
  const creating = command.action === "create";
  const { data: allowed, error: checkError } = await caller.rpc(
    creating ? "may_create_accounts" : "admin_may_manage_accounts",
  );
  if (checkError || allowed !== true)
    return reply(403, { error: creating ? "CREATE_FORBIDDEN" : "ADMIN_REQUIRED" });
  const admin = createClient(url, secret, options);

  if (command.action === "create") {
    // Confirmed at once: username accounts have no mailbox to confirm with.
    const { data, error } = await admin.auth.admin.createUser({
      email: command.email,
      password: command.password,
      email_confirm: true,
    });
    if (error || !data.user) {
      const failure = authFailure(error?.code, error?.status);
      console.error(JSON.stringify({ event: "admin_create_user_failed", code: error?.code ?? "unknown" }));
      return reply(failure.status, { error: failure.error });
    }
    const audit = await caller.rpc("admin_log_account_event", {
      p_user: data.user.id,
      p_action: "account_created",
      p_reason: command.reason,
    });
    return reply(200, { id: data.user.id, audited: !audit.error });
  }

  // Also confirms the account, so a user that was never confirmed can log in.
  const { error } = await admin.auth.admin.updateUserById(command.userId, {
    password: command.password,
    email_confirm: true,
  });
  if (error) {
    const failure = authFailure(error.code, error.status);
    console.error(JSON.stringify({ event: "admin_set_password_failed", code: error.code ?? "unknown" }));
    return reply(failure.status, { error: failure.error });
  }
  const audit = await caller.rpc("admin_log_account_event", {
    p_user: command.userId,
    p_action: "password_set",
    p_reason: command.reason,
  });
  return reply(200, { id: command.userId, audited: !audit.error });
});
