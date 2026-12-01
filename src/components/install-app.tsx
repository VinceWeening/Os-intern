"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";

type InstallEvent = Event & {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>;
};

type Installation = {
  standalone: boolean;
  ready: boolean;
  showHelp: () => void;
};

const InstallationContext = createContext<Installation | null>(null);

// Keep the browser's one-use install event across navigation, including login.
export function AppInstallation({ children }: { children: React.ReactNode }) {
  const [offer, setOffer] = useState<InstallEvent | null>(null);
  const [standalone, setStandalone] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const mode = window.matchMedia("(display-mode: standalone)");
    const updateMode = () => {
      const ios = navigator as Navigator & { standalone?: boolean };
      setStandalone(mode.matches || ios.standalone === true);
    };
    const available = (event: Event) => {
      event.preventDefault();
      setOffer(event as InstallEvent);
    };
    const installed = () => {
      setOffer(null);
      setMessage("OS Werkplek is geïnstalleerd. Open de app via Start of je bureaublad.");
    };
    updateMode();
    setReady(true);
    mode.addEventListener("change", updateMode);
    window.addEventListener("beforeinstallprompt", available);
    window.addEventListener("appinstalled", installed);
    return () => {
      mode.removeEventListener("change", updateMode);
      window.removeEventListener("beforeinstallprompt", available);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);

  async function install() {
    if (!offer || busy) return;
    setBusy(true);
    setOffer(null);
    setMessage("");
    try {
      const choice = await offer.prompt();
      setMessage(choice.outcome === "accepted"
        ? "OS Werkplek wordt geïnstalleerd. Open de app daarna via Start of je bureaublad."
        : "Je kunt de app later via het browsermenu installeren.");
    } catch {
      setMessage("Installeren is nu niet gelukt. Gebruik het browsermenu hieronder.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <InstallationContext.Provider value={{
      standalone,
      ready,
      showHelp: () => dialog.current?.showModal(),
    }}>
      {children}
      <dialog ref={dialog} className="panel app-install-dialog" aria-labelledby="install-title">
        <div className="app-install-heading">
          <img src="/icons/icon-192.png" width="56" height="56" alt="" />
          <div>
            <span className="eyebrow">OS STEAKHOUSE</span>
            <h2 id="install-title">OS Werkplek als app</h2>
          </div>
        </div>
        <p>Een eigen venster zonder tabbladen of adresbalk. Je opent je werkplek direct vanuit Start of de taakbalk.</p>
        {offer ? (
          <button className="button primary" type="button" disabled={busy} onClick={install}>
            {busy ? "Installeren…" : "OS Werkplek installeren"}
          </button>
        ) : null}
        <div className="app-install-instructions">
          <h3>Op je pc</h3>
          <p><strong>Chrome</strong> · Open ⋮ rechtsboven → Casten, opslaan en delen → Pagina installeren als app.</p>
          <p><strong>Edge</strong> · Open … rechtsboven → Apps → Deze site installeren als een app.</p>
          <p>Open daarna OS Werkplek vanuit Start. Klik met rechts op het appicoon om het aan de taakbalk vast te maken.</p>
          <h3>Op iPhone of iPad</h3>
          <p>Open in Safari → Delen → Zet op beginscherm.</p>
        </div>
        {message ? <p className="notice" role="status">{message}</p> : null}
        <form method="dialog">
          <button className="button secondary">Sluiten</button>
        </form>
      </dialog>
    </InstallationContext.Provider>
  );
}

function useInstallation() {
  const context = useContext(InstallationContext);
  if (!context) throw new Error("INSTALLATION_PROVIDER_MISSING");
  return context;
}

export function InstallAppButton() {
  const { ready, standalone, showHelp } = useInstallation();
  if (!ready || standalone) return null;
  return (
    <button className="app-install-button" type="button" onClick={showHelp}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
        <path d="M12 3v11m-4-4 4 4 4-4M4 16v5h16v-5" />
      </svg>
      <span>App installeren</span>
    </button>
  );
}

export function InstallApp() {
  const { standalone, showHelp } = useInstallation();
  return (
    <section className="panel install-panel">
      <span className="eyebrow">JE EIGEN APPVENSTER</span>
      <h2>Je werkplek, als app.</h2>
      <p>{standalone
        ? "Je gebruikt OS Werkplek in een eigen appvenster."
        : "Zet OS Werkplek in Start of op je beginscherm en werk in een eigen venster zonder adresbalk."}</p>
      {!standalone ? (
        <button className="button secondary" type="button" onClick={showHelp}>App installeren</button>
      ) : null}
    </section>
  );
}
