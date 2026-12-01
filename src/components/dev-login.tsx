'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { devSignIn } from '@/lib/auth/actions';

// Only rendered by `npm run dev` with DEV_* values in .env.local.
export function DevLogin({ auto }: { auto: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const started = useRef(false);
  async function go() {
    setBusy(true); setError('');
    try {
      const result = await devSignIn();
      if (result.next) { router.replace(result.next); return; }
      setError(result.error ?? 'Snel inloggen lukte niet.');
    } catch { setError('Snel inloggen lukte niet. Draait de dev-server nog?'); }
    setBusy(false);
  }
  useEffect(() => {
    if (auto && !started.current) { started.current = true; void go(); }
  });
  return <div className="notice dev-login">
    <strong>Ontwikkelmodus (npm run dev)</strong>
    <p>{busy ? 'Bezig met automatisch inloggen…' : 'Inloggen met de DEV-gegevens uit .env.local, zonder authenticator-code.'}</p>
    <button type="button" className="button secondary" disabled={busy} onClick={go}>Direct inloggen</button>
    {error ? <p className="form-help" role="alert">{error}</p> : null}
  </div>;
}
