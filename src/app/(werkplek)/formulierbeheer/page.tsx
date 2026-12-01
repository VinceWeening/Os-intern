import { PageReady } from "@/components/page-performance";
import { requireAdmin } from "@/lib/auth/session";
import { CashFormSettings } from "@/components/admin/cash-form-settings";
import { BackupSettings } from "@/components/admin/backup-settings";
import { mailSettings } from "@/lib/mail/smtp";
import "@/components/admin/admin.css";
export const dynamic = "force-dynamic";
export const metadata = { title: "Kasformulier instellen" };
export default async function FormSettingsPage() {
  const { supabase } = await requireAdmin();
  const [locations, forms, backup] = await Promise.all([
    supabase.from("locations").select("*").order("name"),
    supabase
      .from("cash_form_versions")
      .select("*")
      .order("version", { ascending: false }),
    supabase
      .from("backup_settings")
      .select("email, enabled, version, updated_at")
      .maybeSingle(),
  ]);
  if (locations.error || forms.error)
    throw new Error("FORM_SETTINGS_UNAVAILABLE");
  // Only whether mail is set up, the server and the sender reach the page;
  // the SMTP password never leaves the server.
  const mail = mailSettings();
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">ALLEEN BEHEERDERS</span>
          <h1>Kasformulier instellen.</h1>
          <p>
            Stel de backup-mail in en pas velden, bedragen en rekenregels per
            vestiging aan. Eerdere afsluitingen blijven hun oorspronkelijke
            versie gebruiken.
          </p>
        </div>
      </div>
      <BackupSettings
        settings={backup.error ? null : (backup.data ?? null)}
        mail={{
          configured: Boolean(mail),
          host: mail?.host ?? null,
          from: mail?.from ?? null,
        }}
      />
      <CashFormSettings
        locations={locations.data ?? []}
        forms={forms.data ?? []}
      />
      <PageReady />
    </>
  );
}
