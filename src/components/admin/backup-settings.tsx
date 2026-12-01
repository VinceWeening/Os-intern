"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveBackupSettings, sendBackupTestMail } from "@/lib/admin/backup";
import { ResultMessage } from "./result-message";

type Settings = { email: string; enabled: boolean; version: number; updated_at: string };

export function BackupSettings({
  settings,
  mail,
}: {
  settings: Settings | null;
  mail: { configured: boolean; host: string | null; from: string | null };
}) {
  const router = useRouter();
  const [email, setEmail] = useState(settings?.email ?? "");
  const [enabled, setEnabled] = useState(settings?.enabled ?? false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ error?: string; success?: string }>({});
  const changed = Boolean(settings) && (email.trim() !== settings!.email || enabled !== settings!.enabled);

  return (
    <section id="backup" className="panel backup-settings" aria-labelledby="backup-title">
      <span className="eyebrow">BACKUP</span>
      <h2 id="backup-title">Gecontroleerde afslagen mailen</h2>
      <p className="form-help">
        Zodra een afslag als gecontroleerd is gemarkeerd, gaat hij automatisch als PDF van één pagina naar dit adres. Mislukt het versturen, dan kun je het op de afslag opnieuw proberen.
      </p>
      <div className="backup-status">
        <span>
          Mailserver:{" "}
          <strong>{mail.configured ? `ingesteld (${mail.host})` : "nog niet ingesteld"}</strong>
        </span>
        {mail.from ? (
          <span>
            Afzender: <strong>{mail.from}</strong>
          </span>
        ) : null}
        {settings ? (
          <span>
            Laatst gewijzigd:{" "}
            <strong>
              {new Intl.DateTimeFormat("nl-NL", {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Europe/Amsterdam",
              }).format(new Date(settings.updated_at))}
            </strong>
          </span>
        ) : null}
      </div>
      {!mail.configured ? (
        <p className="notice">
          Zonder mailserver wordt er niets verstuurd. Zet SMTP_HOST, SMTP_PORT, SMTP_USER en SMTP_PASSWORD in de serverinstellingen (zie docs/BACKUP-MAIL.md). Het adres hieronder kun je alvast opslaan.
        </p>
      ) : null}
      {!settings ? (
        <p className="notice error">
          De database-update voor de backup-mail is nog niet toegepast. Voer eerst de nieuwe migratie uit (zie docs/BACKUP-MAIL.md).
        </p>
      ) : (
        <form
          className="form-stack"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setResult({});
            try {
              const response = await saveBackupSettings({
                email,
                enabled,
                version: settings.version,
                reason,
              });
              setResult(response);
              if (response.success) {
                setReason("");
                router.refresh();
              }
            } catch {
              setResult({ error: "Opslaan is niet bevestigd. Vernieuw de pagina en controleer de instelling." });
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="check-row">
            <input
              type="checkbox"
              checked={enabled}
              disabled={busy}
              onChange={(event) => setEnabled(event.target.checked)}
            />
            <span>
              Backup-mail aan
              <small>Elke gecontroleerde afslag wordt als PDF gemaild.</small>
            </span>
          </label>
          <div>
            <label htmlFor="backup-email">E-mailadres voor de backup</label>
            <input
              id="backup-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              maxLength={254}
              autoComplete="email"
              spellCheck={false}
              disabled={busy}
              placeholder="naam@voorbeeld.nl"
              required={enabled}
            />
          </div>
          <div>
            <label htmlFor="backup-reason">Reden (optioneel)</label>
            <input
              id="backup-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
              disabled={busy}
              placeholder="Backup-mail ingesteld"
            />
          </div>
          <ResultMessage result={result} />
          <div className="button-row">
            <button className="button primary" disabled={busy || !changed}>
              {busy ? "Bezig…" : "Opslaan"}
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={busy || changed || !settings.email}
              title={changed ? "Sla eerst op" : undefined}
              onClick={async () => {
                setBusy(true);
                setResult({});
                try {
                  setResult(await sendBackupTestMail());
                } catch {
                  setResult({ error: "Er kwam geen bevestiging van de server. Probeer het opnieuw." });
                } finally {
                  setBusy(false);
                }
              }}
            >
              Testmail versturen
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
