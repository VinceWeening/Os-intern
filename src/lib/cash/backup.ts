import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { sendMail } from "@/lib/mail/smtp";
import { closingPdfName, loadClosingPdf } from "./closing-pdf";
import { renderClosingsPdf } from "./pdf";
import { backupMessage } from "./backup-message";

export type BackupOutcome =
  | { status: "sent"; recipient: string }
  | { status: "failed"; recipient: string; code: string }
  | { status: "off" }
  | { status: "unavailable" };

// Mails a reviewed closing as PDF to the backup address an administrator set.
// Never throws: a failed backup must not undo or block the review itself,
// and every attempt is recorded so it can be sent again from the closing.
export async function sendClosingBackup(
  supabase: SupabaseClient<Database>,
  closingId: string,
): Promise<BackupOutcome> {
  let recipient: string | null = null;
  try {
    const target = await supabase.rpc("cash_backup_target", { p_closing: closingId });
    if (target.error) return { status: "unavailable" };
    recipient = target.data;
    if (!recipient) return { status: "off" };
    const closing = await loadClosingPdf(supabase, closingId);
    if (!closing || closing.status !== "reviewed") return { status: "unavailable" };
    const message = backupMessage(closing);
    const sent = await sendMail({
      to: recipient,
      ...message,
      attachments: [
        {
          filename: closingPdfName(closing.payload.work_date),
          content: await renderClosingsPdf([closing]),
          contentType: "application/pdf",
        },
      ],
    });
    const record = await supabase.rpc("record_cash_backup", {
      p_closing: closingId,
      p_recipient: recipient,
      p_sent: sent.ok,
      p_error: sent.ok ? null : sent.code,
    });
    if (record.error)
      console.error(JSON.stringify({ event: "backup_record_failed", code: record.error.code }));
    return sent.ok ? { status: "sent", recipient } : { status: "failed", recipient, code: sent.code };
  } catch {
    console.error(JSON.stringify({ event: "backup_failed" }));
    return recipient ? { status: "failed", recipient, code: "BACKUP_FAILED" } : { status: "unavailable" };
  }
}
