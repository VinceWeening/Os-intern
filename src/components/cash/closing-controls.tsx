"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { resendCashBackup, transitionCash } from "@/lib/cash/actions";

type LastBackup = {
  status: "sent" | "failed";
  recipient: string;
  occurred_at: string;
} | null;

export function ClosingControls({
  id,
  version,
  status,
  canReview,
  canReopen,
  lastBackup = null,
}: {
  id: string;
  version: number;
  status: string;
  canReview: boolean;
  canReopen: boolean;
  lastBackup?: LastBackup;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [open, setOpen] = useState(false);
  async function run(action: "review" | "reopen") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await transitionCash(id, version, action, reason);
      if (result.error) setError(result.error);
      else if (action === "review")
        router.push(
          `/kassa-afslag?melding=gecontroleerd${
            result.backup === "sent"
              ? "&backup=verstuurd"
              : result.backup === "failed"
                ? "&backup=mislukt"
                : ""
          }`,
        );
      else {
        setOpen(false);
        setReason("");
        router.refresh();
      }
    } catch {
      setError(
        "De wijziging kon niet worden bevestigd. Vernieuw de afslag voordat je opnieuw probeert.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function resend() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await resendCashBackup(id);
      if (result.error) setError(result.error);
      else setNotice(result.success ?? "Backup verstuurd.");
      router.refresh();
    } catch {
      setError("Er kwam geen bevestiging. Vernieuw de pagina en kijk of de backup is verstuurd.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel closing-controls no-print">
      <div className="button-row">
        <a className="button secondary" href={`/kassa-afslag/${id}/pdf`} download>
          PDF downloaden ↓
        </a>
        {status === "submitted" && canReview ? (
          <button
            className="button primary"
            disabled={busy}
            onClick={() => run("review")}
          >
            {busy ? "Bezig…" : "Als gecontroleerd markeren"} →
          </button>
        ) : null}
        {status !== "draft" && canReopen ? (
          <button
            className="button secondary"
            disabled={busy}
            onClick={() => setOpen((value) => !value)}
          >
            Heropenen met reden
          </button>
        ) : null}
      </div>
      {status === "reviewed" && canReview ? (
        <div className="backup-line">
          <p className="form-help">
            {lastBackup
              ? lastBackup.status === "sent"
                ? `Backup gemaild naar ${lastBackup.recipient} op ${formatStamp(lastBackup.occurred_at)}.`
                : `Backup naar ${lastBackup.recipient} is mislukt op ${formatStamp(lastBackup.occurred_at)}.`
              : "Er is nog geen backup van deze afslag gemaild."}
          </p>
          <button className="button subtle small" disabled={busy} onClick={resend}>
            {busy ? "Versturen…" : lastBackup ? "Backup opnieuw versturen" : "Backup versturen"}
          </button>
        </div>
      ) : null}
      {open ? (
        <form
          className="form-stack"
          onSubmit={(event) => {
            event.preventDefault();
            run("reopen");
          }}
        >
          <label htmlFor="reopen-reason">
            Waarom moet deze afslag worden heropend?
          </label>
          <textarea
            id="reopen-reason"
            required
            minLength={3}
            maxLength={4000}
            value={reason}
            disabled={busy}
            onChange={(event) => setReason(event.target.value)}
          />
          <p className="form-help">
            De oude waarden blijven in de historie. De oorspronkelijke
            medewerker of een bevoegde manager kan het heropende concept
            aanpassen.
          </p>
          <button className="button primary" disabled={busy}>
            Heropenen bevestigen →
          </button>
        </form>
      ) : null}
      {notice ? (
        <p className="notice success" role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="notice error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}

function formatStamp(value: string) {
  return new Intl.DateTimeFormat("nl-NL", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Amsterdam",
  }).format(new Date(value));
}
