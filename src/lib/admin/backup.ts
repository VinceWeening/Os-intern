"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { mailProblem, sendMail } from "@/lib/mail/smtp";
import { managementError } from "./validation";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
type Result = { error?: string; success?: string };

export async function saveBackupSettings(input: {
  email: string;
  enabled: boolean;
  version: number;
  reason: string;
}): Promise<Result> {
  const { supabase } = await requireAdmin();
  const email = typeof input?.email === "string" ? input.email.trim() : "";
  if (email.length > 254 || (email && !EMAIL.test(email)))
    return { error: "Vul een geldig e-mailadres in." };
  if (typeof input.enabled !== "boolean" || !Number.isSafeInteger(input.version))
    return { error: "Ongeldige instelling. Vernieuw de pagina." };
  if (input.enabled && !email)
    return { error: "Vul eerst een e-mailadres in om de backup-mail aan te zetten." };
  const reason =
    typeof input.reason === "string" && input.reason.trim().length >= 3
      ? input.reason.trim().slice(0, 500)
      : "Backup-mail ingesteld";
  const { error } = await supabase
    .rpc("admin_save_backup_settings", {
      p_email: email,
      p_enabled: input.enabled,
      p_expected_version: input.version,
      p_reason: reason,
    })
    .retry(false);
  if (error) {
    console.error(JSON.stringify({ event: "backup_settings_failed", code: error.code }));
    return { error: managementError(error) };
  }
  revalidatePath("/formulierbeheer");
  revalidatePath("/kassa-afslag");
  return {
    success: input.enabled
      ? `Opgeslagen. Elke gecontroleerde afslag gaat voortaan als PDF naar ${email}.`
      : "Opgeslagen. De backup-mail staat uit.",
  };
}

// Sends a short test message to the saved address, without closing data.
export async function sendBackupTestMail(): Promise<Result> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.from("backup_settings").select("email").maybeSingle();
  if (error || !data?.email) return { error: "Sla eerst een e-mailadres op." };
  const sent = await sendMail({
    to: data.email,
    subject: "Testmail OS Werkplek: backup-mail werkt",
    text: "Deze testmail laat zien dat OS Werkplek mail kan versturen. Gecontroleerde kassa-afslagen komen voortaan als PDF op dit adres binnen (als de backup-mail aan staat).",
    html: '<p style="font-family:Arial,Helvetica,sans-serif;font-size:14px">Deze testmail laat zien dat OS Werkplek mail kan versturen. Gecontroleerde kassa-afslagen komen voortaan als PDF op dit adres binnen (als de backup-mail aan staat).</p>',
  });
  return sent.ok
    ? { success: `Testmail verstuurd naar ${data.email}. Kijk ook even in de map Spam.` }
    : { error: mailProblem(sent.code) };
}
