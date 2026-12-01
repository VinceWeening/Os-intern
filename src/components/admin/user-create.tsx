"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createAccount } from "@/lib/admin/accounts";
import { suggestPassword } from "@/lib/admin/password";
import { normalizeUsername } from "@/lib/auth/access";
import type { AccessRole } from "@/lib/auth/permissions";
import type { Location } from "@/lib/supabase/database.types";
import { ResultMessage } from "./result-message";

type Created = { name: string; login: string; password: string; kassa: boolean };

export function UserCreate({
  roles,
  locations,
  onClose,
  staffMode = false,
}: {
  roles: AccessRole[];
  locations: Location[];
  onClose: () => void;
  // Opened by someone with 'Medewerkers toevoegen' instead of an administrator.
  staffMode?: boolean;
}) {
  const router = useRouter();
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    panelRef.current?.focus();
    panelRef.current?.scrollIntoView({ block: "start" });
  }, []);
  const standardRole =
    roles.find((r) => r.id === "40000000-0000-0000-0000-000000000001") ??
    roles.find((r) => !r.is_admin);
  const [name, setName] = useState("");
  const [loginType, setLoginType] = useState<"username" | "email">("username");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [roleId, setRoleId] = useState(standardRole?.id ?? "");
  const [selected, setSelected] = useState<string[]>(
    locations.length === 1 ? [locations[0].id] : [],
  );
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ error?: string; success?: string }>({});
  const [created, setCreated] = useState<Created | null>(null);
  const [copied, setCopied] = useState(false);
  // Generated after mounting, so server and browser render the same HTML.
  useEffect(() => setPassword(suggestPassword()), []);

  const role = roles.find((r) => r.id === roleId);
  const kassa = Boolean(
    role && !role.is_admin && role.permissions.includes("cash.shared_account"),
  );
  const username = loginType === "username" ? normalizeUsername(login) : null;
  const allLocations = role?.is_admin || role?.all_locations;

  if (created)
    return (
      <section ref={panelRef} tabIndex={-1} className="panel management-editor" aria-labelledby="created-title">
        <div className="editor-heading">
          <div>
            <span className="eyebrow">ACCOUNT KLAAR</span>
            <h2 id="created-title">{created.name} kan inloggen.</h2>
          </div>
          <button className="button subtle" onClick={onClose}>
            Sluiten ×
          </button>
        </div>
        <dl className="credential-card">
          <div>
            <dt>{created.login.includes("@") ? "E-mailadres" : "Gebruikersnaam"}</dt>
            <dd>{created.login}</dd>
          </div>
          <div>
            <dt>Tijdelijk wachtwoord</dt>
            <dd>{created.password}</dd>
          </div>
        </dl>
        <div className="button-row">
          <button
            className="button secondary"
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(
                  `Inloggen OS Werkplek\n${created.login.includes("@") ? "E-mailadres" : "Gebruikersnaam"}: ${created.login}\nWachtwoord: ${created.password}`,
                );
                setCopied(true);
              } catch {
                setCopied(false);
              }
            }}
          >
            {copied ? "Gekopieerd ✓" : "Kopieer inloggegevens"}
          </button>
        </div>
        <p className="form-help">
          {created.kassa
            ? "Kassacomputer: log één keer in op de kassacomputer en koppel daar een authenticator-app (bijvoorbeeld op de telefoon van de beheerder). Daarna blijft de kassacomputer ingelogd en vraagt hij alleen na uitloggen opnieuw om een code."
            : "Geef deze gegevens persoonlijk door. Bij de eerste keer inloggen koppelt de gebruiker een authenticator-app op de eigen telefoon; die code blijft verplicht."}
        </p>
        <p className="form-help">
          Het wachtwoord wordt nergens bewaard en is na sluiten niet meer te zien.{" "}
          {staffMode
            ? "Vergeten? De beheerder kan een nieuw wachtwoord instellen."
            : "Vergeten? Stel via ‘Bewerken’ een nieuw wachtwoord in."}
        </p>
      </section>
    );

  return (
    <section ref={panelRef} tabIndex={-1} className="panel management-editor" aria-labelledby="create-user-title">
      <div className="editor-heading">
        <div>
          <span className="eyebrow">NIEUW ACCOUNT</span>
          <h2 id="create-user-title">{staffMode ? "Medewerker toevoegen" : "Gebruiker toevoegen"}</h2>
          <p>
            {staffMode
              ? "Het account kan direct inloggen. Je ziet alleen rollen die je mag geven en je eigen vestigingen."
              : "Het account kan direct inloggen. Alleen beheerders kunnen dit."}
          </p>
        </div>
        <button className="button subtle" disabled={busy} onClick={onClose}>
          Sluiten ×
        </button>
      </div>
      <form
        className="form-stack"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setResult({});
          try {
            const response = await createAccount({
              name,
              loginType,
              login,
              password,
              roleId,
              locationIds: selected,
              reason,
            });
            if (response.login && !response.error) {
              setCreated({ name: name.trim(), login: response.login, password, kassa });
              router.refresh();
            } else {
              setResult(response);
              if (response.login) router.refresh();
            }
          } catch {
            setResult({
              error:
                "Er kwam geen bevestiging. Vernieuw de lijst om te zien of het account is aangemaakt voordat je het opnieuw probeert.",
            });
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="editor-grid">
          <div>
            <label htmlFor="new-name">Naam</label>
            <input
              id="new-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={120}
              disabled={busy}
              placeholder="Bijvoorbeeld: Sanne de Vries of Kassa Heiloo"
            />
          </div>
          <div>
            <label htmlFor="new-role">Rol</label>
            <select
              id="new-role"
              value={roleId}
              onChange={(event) => setRoleId(event.target.value)}
              required
              disabled={busy}
            >
              <option value="" disabled>
                Kies een rol
              </option>
              {roles.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                  {item.is_admin ? " · beheerder" : ""}
                </option>
              ))}
            </select>
          </div>
        </div>
        <fieldset disabled={busy}>
          <legend>Inloggen met</legend>
          <div className="segmented" role="radiogroup" aria-label="Inloggen met">
            <button
              type="button"
              role="radio"
              aria-checked={loginType === "username"}
              onClick={() => setLoginType("username")}
            >
              Gebruikersnaam
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={loginType === "email"}
              onClick={() => setLoginType("email")}
            >
              E-mailadres
            </button>
          </div>
          <div className="login-field">
            <label htmlFor="new-login">
              {loginType === "username" ? "Gebruikersnaam" : "E-mailadres"}
            </label>
            <input
              id="new-login"
              value={login}
              onChange={(event) => setLogin(event.target.value)}
              required
              maxLength={loginType === "username" ? 40 : 254}
              autoCapitalize="none"
              spellCheck={false}
              autoComplete="off"
              inputMode={loginType === "email" ? "email" : "text"}
              placeholder={loginType === "username" ? "kassa-heiloo" : "naam@voorbeeld.nl"}
            />
            <small className="form-help">
              {loginType === "username"
                ? username
                  ? `Inloggen met: ${username}`
                  : "Voor de kassacomputer of collega’s zonder e-mail. Letters, cijfers, punt of streepje."
                : "Er wordt geen mail verstuurd; het account is direct actief."}
            </small>
          </div>
        </fieldset>
        <div>
          <label htmlFor="new-password">Tijdelijk wachtwoord</label>
          <div className="password-row">
            <input
              id="new-password"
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
          <small className="form-help">
            Minimaal 10 tekens met letters en cijfers. Je ziet het na aanmaken nog één keer om door te geven.
          </small>
        </div>
        <fieldset disabled={busy}>
          <legend>Vestigingen</legend>
          {allLocations ? (
            <p className="notice">Deze rol geeft toegang tot alle vestigingen.</p>
          ) : null}
          {locations.map((location) => (
            <label className="check-row" key={location.id}>
              <input
                type="checkbox"
                checked={selected.includes(location.id)}
                onChange={(event) =>
                  setSelected((old) =>
                    event.target.checked
                      ? [...old, location.id]
                      : old.filter((id) => id !== location.id),
                  )
                }
              />
              <span>{location.name}</span>
            </label>
          ))}
        </fieldset>
        {kassa ? (
          <p className="notice">
            Kassacomputer-account: bij elke afslag kiest de medewerker zijn eigen naam. Kies hierboven de vestiging van deze kassa.
          </p>
        ) : null}
        <div>
          <label htmlFor="new-reason">Reden (optioneel)</label>
          <input
            id="new-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={500}
            disabled={busy}
            placeholder={staffMode ? "Nieuwe medewerker toegevoegd" : "Nieuw account via Gebruikersbeheer"}
          />
        </div>
        <div className="change-summary">
          <strong>Je gaat aanmaken</strong>
          <p>
            {name.trim() || "Naam nog invullen"} · {role?.name ?? "Geen rol"} ·{" "}
            {allLocations
              ? "Alle vestigingen"
              : locations
                  .filter((l) => selected.includes(l.id))
                  .map((l) => l.name)
                  .join(", ") || "Geen vestiging"}{" "}
            · inloggen met{" "}
            {loginType === "username" ? username ?? "gebruikersnaam" : login.trim() || "e-mailadres"}
          </p>
          {role?.is_admin ? <p>Deze gebruiker mag ook gebruikers en rollen beheren.</p> : null}
        </div>
        <ResultMessage result={result} />
        <button className="button primary" disabled={busy || !password}>
          {busy ? "Account aanmaken…" : "Account aanmaken"}
          <span>→</span>
        </button>
      </form>
    </section>
  );
}
