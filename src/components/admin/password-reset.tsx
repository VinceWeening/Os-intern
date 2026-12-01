"use client";
import { useState } from "react";
import { setAccountPassword } from "@/lib/admin/accounts";
import { suggestPassword } from "@/lib/admin/password";
import { ResultMessage } from "./result-message";

// Sets a new password and activates the account (also when it was created
// outside the app and never confirmed). The authenticator stays required.
export function PasswordReset({ userId, login }: { userId: string; login: string }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ error?: string; success?: string }>({});
  const [done, setDone] = useState("");
  return (
    <div className="password-reset">
      <h3>Wachtwoord</h3>
      {done ? (
        <dl className="credential-card">
          <div>
            <dt>{login.includes("@") ? "E-mailadres" : "Gebruikersnaam"}</dt>
            <dd>{login}</dd>
          </div>
          <div>
            <dt>Nieuw wachtwoord</dt>
            <dd>{done}</dd>
          </div>
        </dl>
      ) : null}
      <ResultMessage result={result} />
      {!open ? (
        <button
          type="button"
          className="button secondary"
          onClick={() => {
            setOpen(true);
            setDone("");
            setResult({});
            setPassword(suggestPassword());
          }}
        >
          Nieuw wachtwoord instellen
        </button>
      ) : (
        <form
          className="form-stack"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setResult({});
            try {
              const response = await setAccountPassword({ userId, password, reason });
              setResult(response);
              if (response.success) {
                setDone(password);
                setOpen(false);
                setReason("");
              }
            } catch {
              setResult({ error: "Er kwam geen bevestiging. Probeer het zo opnieuw." });
            } finally {
              setBusy(false);
            }
          }}
        >
          <label htmlFor={`password-${userId}`}>Nieuw wachtwoord</label>
          <div className="password-row">
            <input
              id={`password-${userId}`}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              minLength={10}
              maxLength={72}
              autoComplete="new-password"
              spellCheck={false}
              disabled={busy}
            />
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => setPassword(suggestPassword())}
            >
              Nieuw voorstel
            </button>
          </div>
          <label htmlFor={`password-reason-${userId}`}>Reden (optioneel)</label>
          <input
            id={`password-reason-${userId}`}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={500}
            disabled={busy}
            placeholder="Bijvoorbeeld: wachtwoord vergeten"
          />
          <p className="form-help">
            Het oude wachtwoord werkt daarna niet meer. Een niet-geactiveerd account wordt meteen geactiveerd. De authenticator-code blijft nodig.
          </p>
          <div className="button-row">
            <button className="button primary" disabled={busy}>
              {busy ? "Instellen…" : "Wachtwoord instellen"}
            </button>
            <button type="button" className="button subtle" disabled={busy} onClick={() => setOpen(false)}>
              Annuleren
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
