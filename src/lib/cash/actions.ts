"use server";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import { isSharedAccount } from "@/lib/auth/permissions";
import { validateDraft, type CashDraft } from "./model";
import { sendClosingBackup, type BackupOutcome } from "./backup";
import { mailProblem } from "@/lib/mail/smtp";
import type { CashSnapshot } from "@/lib/supabase/database.types";

type Result = {
  error?: string;
  fields?: Record<string, string>;
  snapshot?: CashSnapshot;
  uncertain?: boolean;
  backup?: BackupOutcome["status"];
};
function errorMessage(error: { code?: string; message?: string }) {
  if (error.code === "PT409")
    return "Deze afslag is intussen gewijzigd. Je invoer blijft bewaard; bekijk eerst de nieuwste serverversie.";
  if (error.code === "23505")
    return "Er bestaat al een definitieve afslag voor deze vestiging en werkdatum. Je invoer blijft bewaard.";
  if (error.code === "42501")
    return "Je mag deze afslag niet wijzigen, of hij is al ingediend. Vernieuw de gegevens.";
  const messages: Record<string, string> = {
    NEGATIVE_CASH: "Geteld geld is lager dan het startsaldo.",
    OPENING_REASON_REQUIRED:
      "Een reden voor het aangepaste startsaldo is verplicht.",
    SHORTAGE_REASON_REQUIRED: "Bij een tekort is een toelichting verplicht.",
    REOPEN_REASON_REQUIRED:
      "Vul een reden van minimaal drie tekens in om te heropenen.",
    FINAL_IDENTITY_LOCKED:
      "Vestiging en werkdatum blijven na indiening vaststaan.",
    EMPLOYEE_REQUIRED: "Kies eerst je naam bij Medewerker.",
    EMPLOYEE_FORBIDDEN:
      "Deze medewerker hoort niet bij deze vestiging. Kies je naam opnieuw.",
  };
  return (
    messages[error.message ?? ""] ??
    "Opslaan is niet bevestigd. Je invoer blijft lokaal bewaard. Controleer je verbinding en de serverversie voordat je opnieuw probeert."
  );
}
export async function saveCash(input: {
  id: string;
  version: number;
  draft: CashDraft;
  submit: boolean;
  submissionKey: string | null;
}): Promise<Result> {
  const { supabase, role } = await requirePermission("cash.submit");
  if (
    isSharedAccount(role) &&
    !/^[0-9a-f-]{36}$/i.test(input?.draft?.employeeId ?? "")
  )
    return {
      error: "Kies eerst je naam bij Medewerker.",
      fields: { employee: "Kies je naam." },
    };
  if (
    !/^[0-9a-f-]{36}$/i.test(input?.id ?? "") ||
    !Number.isSafeInteger(input.version) ||
    input.version < 0
  )
    return { error: "Ongeldige afslag." };
  let checked: ReturnType<typeof validateDraft>;
  try {
    const { data: existing } = await supabase
      .from("cash_closings")
      .select("opening_default_cents, form_definition_id, form_schema")
      .eq("id", input.id)
      .maybeSingle();
    const { data: location } = await supabase
      .from("locations")
      .select("*")
      .eq("id", input.draft.locationId)
      .single();
    if (!location) return { error: "Geen toegang tot deze vestiging." };
    const formId = existing ? existing.form_definition_id : input.draft.formId;
    if (
      (existing && formId !== (input.draft.formId ?? null)) ||
      (!existing && location.cash_form_id !== formId)
    )
      return {
        error:
          "Het formulier is gewijzigd. Bewaar je invoer en open een nieuwe telling met de actuele instellingen.",
      };
    const { data: form, error: formError } = formId
      ? await supabase
          .from("cash_form_versions")
          .select("*")
          .eq("id", formId)
          .eq("location_id", location.id)
          .single()
      : { data: null, error: null };
    if (formError)
      return { error: "Formulierinstellingen konden niet worden geladen." };
    checked = validateDraft(
      { ...input.draft, formDefinition: form?.definition, formId: form?.id },
      input.submit,
      existing?.opening_default_cents ??
        location.default_opening_cents ??
        15000,
    );
  } catch {
    return { error: "Controleer de invoer en je verbinding." };
  }
  if (!checked.valid)
    return {
      error: "Controleer de gemarkeerde velden.",
      fields: checked.errors,
    };
  const { data, error } = await supabase
    .rpc("save_cash_closing", {
      p_id: input.id,
      p_expected_version: input.version,
      p_payload: checked.payload,
      p_submit: input.submit,
      p_submission_key: input.submissionKey,
    })
    .retry(false);
  if (error) {
    console.error(
      JSON.stringify({ event: "cash_save_failed", code: error.code }),
    );
    return { error: errorMessage(error), uncertain: !error.code };
  }
  revalidatePath("/kassa-afslag", "layout");
  return { snapshot: data };
}
export async function setDefaultLocation(
  locationId: string,
): Promise<{ error?: string }> {
  const { supabase } = await requirePermission("cash.submit");
  if (!/^[0-9a-f-]{36}$/i.test(locationId))
    return { error: "Ongeldige vestiging." };
  const { error } = await supabase.rpc("set_default_location", {
    p_location: locationId,
  });
  if (error) return { error: "Standaardvestiging opslaan is niet gelukt." };
  return {};
}
export async function transitionCash(
  id: string,
  version: number,
  action: "review" | "reopen",
  reason: string,
): Promise<Result> {
  const { supabase } = await requirePermission(
    action === "review" ? "cash.review" : "cash.reopen",
  );
  if (
    !/^[0-9a-f-]{36}$/i.test(id) ||
    !Number.isSafeInteger(version) ||
    !["review", "reopen"].includes(action)
  )
    return { error: "Ongeldige actie." };
  const { data, error } = await supabase
    .rpc("transition_cash_closing", {
      p_id: id,
      p_expected_version: version,
      p_action: action,
      p_reason: action === "reopen" ? reason : null,
    })
    .retry(false);
  if (error) {
    console.error(
      JSON.stringify({ event: "cash_transition_failed", code: error.code }),
    );
    return { error: errorMessage(error) };
  }
  // A reviewed closing goes to the backup address as PDF. The review stands
  // regardless; a failed backup can be sent again from the closing.
  const backup =
    action === "review" ? (await sendClosingBackup(supabase, id)).status : undefined;
  revalidatePath("/kassa-afslag", "layout");
  return { snapshot: data, backup };
}

export async function resendCashBackup(
  id: string,
): Promise<{ error?: string; success?: string }> {
  const { supabase } = await requirePermission("cash.review");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Ongeldige afslag." };
  const outcome = await sendClosingBackup(supabase, id);
  revalidatePath(`/kassa-afslag/${id}`);
  if (outcome.status === "sent")
    return { success: `Backup verstuurd naar ${outcome.recipient}.` };
  if (outcome.status === "off")
    return { error: "De backup-mail staat uit. Een beheerder zet hem aan bij Kasformulier instellen." };
  if (outcome.status === "failed") return { error: mailProblem(outcome.code) };
  return { error: "Deze afslag kan nu niet als backup worden verstuurd. Vernieuw de pagina." };
}
