"use server";
import { revalidatePath } from "next/cache";
import {
  FunctionsFetchError,
  FunctionsHttpError,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { requireAdmin, requireStaff } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { USERNAME_DOMAIN, normalizeUsername } from "@/lib/auth/access";
import { strongEnough } from "../../../supabase/functions/admin-users/rules";
import { managementError } from "./validation";

export type AccountResult = { error?: string; success?: string; login?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PASSWORD_RULE =
  "Kies een wachtwoord van minimaal 10 tekens met letters én cijfers.";

const FUNCTION_ERRORS: Record<string, string> = {
  ADMIN_REQUIRED:
    "Alleen een actieve beheerder met bevestigde authenticator mag accounts beheren.",
  CREATE_FORBIDDEN:
    "Je mag geen medewerkers toevoegen. Vraag de beheerder om het recht ‘Medewerkers toevoegen’.",
  EXISTS:
    "Er bestaat al een account met deze gebruikersnaam of dit e-mailadres. Zoek het op in de lijst.",
  WEAK_PASSWORD: PASSWORD_RULE,
  INVALID_LOGIN:
    "Supabase weigert deze gebruikersnaam of dit e-mailadres. Controleer de schrijfwijze.",
  USER_NOT_FOUND: "Dit account bestaat niet meer. Vernieuw de pagina.",
  FUNCTION_NOT_CONFIGURED:
    "De accountfunctie in Supabase mist zijn instellingen. Zie docs/GEBRUIKERSBEHEER.md.",
};

// Ask the admin-users Edge Function. Its answer is never trusted blindly:
// only a uuid counts as success.
async function callAccounts(
  supabase: SupabaseClient,
  body: Record<string, unknown>,
): Promise<{ id: string } | { error: string }> {
  try {
    const { data, error } = await supabase.functions.invoke("admin-users", {
      body,
    });
    if (!error && data && typeof data.id === "string" && UUID.test(data.id))
      return { id: data.id };
    if (error instanceof FunctionsHttpError) {
      const answer = await error.context.json().catch(() => null);
      const code = typeof answer?.error === "string" ? answer.error : "";
      console.error(
        JSON.stringify({ event: "admin_users_failed", code: code || error.context.status }),
      );
      if (FUNCTION_ERRORS[code]) return { error: FUNCTION_ERRORS[code] };
      if (error.context.status === 404)
        return {
          error:
            "De accountfunctie staat nog niet in Supabase. Installeer eerst ‘admin-users’ (zie docs/GEBRUIKERSBEHEER.md).",
        };
    } else if (error instanceof FunctionsFetchError) {
      console.error(JSON.stringify({ event: "admin_users_unreachable" }));
    }
  } catch {
    console.error(JSON.stringify({ event: "admin_users_unreachable" }));
  }
  return {
    error:
      "Er kwam geen bevestiging van Supabase. Vernieuw de lijst om te zien of het gelukt is voordat je het opnieuw probeert.",
  };
}

export async function createAccount(input: {
  name: string;
  loginType: "username" | "email";
  login: string;
  password: string;
  roleId: string;
  locationIds: string[];
  reason: string;
}): Promise<AccountResult> {
  const { supabase, role } = await requireStaff();
  const admin = role.is_admin;
  if (!admin && !hasPermission(role, "users.create"))
    return { error: FUNCTION_ERRORS.CREATE_FORBIDDEN };
  const name = typeof input?.name === "string" ? input.name.trim() : "";
  if (!name || name.length > 120) return { error: "Vul de naam in (maximaal 120 tekens)." };
  let email: string | null = null;
  let login = "";
  if (input.loginType === "username") {
    const username = normalizeUsername(String(input.login ?? ""));
    if (!username)
      return {
        error:
          "Een gebruikersnaam heeft 2 tot 40 tekens: letters, cijfers, punt, streepje of liggend streepje.",
      };
    email = `${username}@${USERNAME_DOMAIN}`;
    login = username;
  } else if (input.loginType === "email") {
    const value = String(input.login ?? "").trim().toLowerCase();
    if (value.length > 254 || !EMAIL.test(value) || value.endsWith(`@${USERNAME_DOMAIN}`))
      return { error: "Vul een geldig e-mailadres in." };
    email = value;
    login = value;
  }
  if (!email) return { error: "Kies hoe deze persoon inlogt." };
  if (!strongEnough(input.password)) return { error: PASSWORD_RULE };
  if (
    !UUID.test(String(input.roleId ?? "")) ||
    !Array.isArray(input.locationIds) ||
    input.locationIds.length > 20 ||
    !input.locationIds.every((id) => typeof id === "string" && UUID.test(id))
  )
    return { error: "Kies een rol en controleer de vestigingen." };
  const reason =
    typeof input.reason === "string" && input.reason.trim().length >= 3
      ? input.reason.trim().slice(0, 500)
      : admin
        ? "Nieuw account via Gebruikersbeheer"
        : "Nieuwe medewerker toegevoegd";

  // Not an administrator: ask the database first, so a role or location the
  // creator may not give never results in a half-made account.
  if (!admin) {
    const { data: allowed, error: checkError } = await supabase.rpc("staff_may_assign", {
      p_role_id: input.roleId,
      p_location_ids: input.locationIds,
    });
    if (checkError)
      return {
        error:
          checkError.code === "PGRST202"
            ? "Medewerkers toevoegen staat nog niet in de database. Vraag de beheerder de database-update te installeren."
            : "Controleren lukt nu niet. Probeer het zo opnieuw.",
      };
    if (allowed !== true)
      return {
        error:
          "Deze rol of vestiging mag je niet toekennen. Je kunt alleen rollen zonder beheerdertoegang geven, met rechten die je zelf ook hebt, binnen je eigen vestigingen.",
      };
  }

  const created = await callAccounts(supabase, {
    action: "create",
    email,
    password: input.password,
    reason,
  });
  if ("error" in created) return { error: created.error };

  // Role and locations through an audited RPC: the regular admin edit, or
  // the narrower one for an account the creator just made.
  const { error } = admin
    ? await supabase
        .rpc("admin_save_user", {
          p_id: created.id,
          p_name: name,
          p_role_id: input.roleId,
          p_active: true,
          p_location_ids: input.locationIds,
          p_expected_version: 0,
          p_reason: reason,
        })
        .retry(false)
    : await supabase
        .rpc("staff_create_profile", {
          p_id: created.id,
          p_name: name,
          p_role_id: input.roleId,
          p_location_ids: input.locationIds,
          p_reason: reason,
        })
        .retry(false);
  revalidatePath(admin ? "/gebruikersbeheer" : "/medewerker-toevoegen");
  if (error) {
    console.error(JSON.stringify({ event: "admin_save_new_user_failed", code: error.code }));
    return {
      login,
      error: admin
        ? `Het account is aangemaakt, maar rol en vestigingen zijn nog niet opgeslagen: ${managementError(error)} Je vindt het in de lijst als ‘Nog geen toegang’; open het daar en sla opnieuw op.`
        : "Het account is aangemaakt, maar rol en vestigingen zijn nog niet opgeslagen. Vraag de beheerder het account in Gebruikersbeheer af te maken (het staat daar als ‘Nog geen toegang’).",
    };
  }
  return {
    login,
    success: `Account voor ${name} aangemaakt.`,
  };
}

export async function setAccountPassword(input: {
  userId: string;
  password: string;
  reason: string;
}): Promise<AccountResult> {
  const { supabase } = await requireAdmin();
  if (!UUID.test(String(input?.userId ?? ""))) return { error: "Onbekend account." };
  if (!strongEnough(input.password)) return { error: PASSWORD_RULE };
  const reason =
    typeof input.reason === "string" && input.reason.trim().length >= 3
      ? input.reason.trim().slice(0, 500)
      : "Nieuw wachtwoord ingesteld door beheerder";
  const result = await callAccounts(supabase, {
    action: "set_password",
    userId: input.userId,
    password: input.password,
    reason,
  });
  if ("error" in result) return { error: result.error };
  revalidatePath("/gebruikersbeheer");
  return {
    success:
      "Nieuw wachtwoord ingesteld en het account is geactiveerd. Geef het wachtwoord persoonlijk door.",
  };
}
