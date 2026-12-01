'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getPublicConfig } from '@/lib/config';
import { requireUser, requireStaff } from './session';
import { canRemoveAuthenticator, loginEmail, signInError } from './access';
import { devShortcut, totpCode } from './dev-shortcut';

// `next`: the page the browser should open. Actions awaited from a click
// handler never call redirect() themselves: the client would see the redirect
// as a failed call and briefly show an error before the page changes.
export type ActionResult = { error?: string; success?: string; next?: string };
export type EnrollmentResult = ActionResult & { factorId?: string; qrCode?: string; secret?: string };

// Log only a fixed event name and provider code: never form values or errors as objects.
function logFailure(event: string, code?: string) {
  console.error(JSON.stringify({ event, code: code ?? 'unknown' }));
}

export async function signIn(_previous: ActionResult, form: FormData): Promise<ActionResult> {
  if (!getPublicConfig()) return { error: 'De testomgeving is nog niet verbonden met Supabase.' };
  const login = String(form.get('email') ?? '').trim();
  const password = String(form.get('password') ?? '');
  if (!login || !password) return { error: 'Vul je gebruikersnaam of e-mailadres en je wachtwoord in.' };
  const email = loginEmail(login);
  if (!email || password.length > 1024)
    return { error: 'Deze gebruikersnaam klopt niet. Gebruik letters, cijfers, punt of streepje, bijvoorbeeld kassa-heiloo. Of log in met je e-mailadres.' };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    logFailure('sign_in_failed', error.code);
    return { error: signInError(error.code, error.status) };
  }
  redirect('/authenticator');
}

export async function signOut(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) return { error: 'Uitloggen mislukt. Probeer het opnieuw.' };
  revalidatePath('/', 'layout');
  // ?uitgelogd stops the development shortcut from signing straight back in.
  return { next: '/inloggen?uitgelogd=1' };
}

export async function enrollAuthenticator(): Promise<EnrollmentResult> {
  const { supabase } = await requireUser();
  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
  if (listError) return { error: 'Authenticatorgegevens konden niet worden geladen.' };
  if (factors.totp.length > 0) {
    const { data: assurance, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || assurance.currentLevel !== 'aal2') return { error: 'Bevestig eerst je bestaande authenticator voordat je een nieuwe koppelt.' };
  }
  if (factors.totp.length >= 2) return { error: 'Er zijn al twee authenticators. Verwijder eerst een oude.' };
  // Clean only unfinished setups owned by this user, never a verified device.
  for (const factor of factors.all.filter(item => item.factor_type === 'totp' && item.status === 'unverified')) {
    const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
    if (error) return { error: 'Een eerdere instelling kon niet worden opgeruimd. Probeer opnieuw.' };
  }
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: 'totp', issuer: 'OS Werkplek', friendlyName: `Authenticator ${Date.now()}`,
  });
  if (error) {
    logFailure('mfa_enroll_failed', error.code);
    return { error: 'Instellen is niet gelukt. Probeer het opnieuw.' };
  }
  // Shared secret is shown only during setup, never persisted in app storage.
  return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
}

export async function verifyAuthenticator(factorId: string, code: string, openWorkplace = false): Promise<ActionResult> {
  // getUser() in requireUser already returned the factors, including one being set up.
  const { supabase, user } = await requireUser();
  if (!/^[0-9]{6}$/.test(code)) return { error: 'Vul een code van zes cijfers in.' };
  if (!user.factors?.some(item => item.id === factorId && item.factor_type === 'totp')) return { error: 'Deze authenticator is niet beschikbaar. Vernieuw de pagina.' };
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) {
    logFailure('mfa_verify_failed', error.code);
    return { error: 'Code niet geaccepteerd. Gebruik een nieuwe code uit je authenticator.' };
  }
  revalidatePath('/', 'layout');
  // Signing in: the panel opens the workplace itself (no error flash).
  return openWorkplace ? { next: '/kassa-afslag' } : { success: 'Authenticator bevestigd.' };
}

// Development only (npm run dev against the test project): sign in and pass
// the authenticator with values from .env.local, so the developer skips both
// screens. The database still gets a real MFA-verified (aal2) session; no
// rule is relaxed. Never active in a production build.
export async function devSignIn(): Promise<ActionResult> {
  const dev = devShortcut();
  if (!dev) return { error: 'Snel inloggen werkt alleen met npm run dev en DEV_*-waarden in .env.local.' };
  const supabase = await createClient();
  if (dev.login && dev.password) {
    const email = loginEmail(dev.login);
    if (!email) return { error: 'DEV_LOGIN in .env.local is geen geldige gebruikersnaam of e-mailadres.' };
    const { error } = await supabase.auth.signInWithPassword({ email, password: dev.password });
    if (error) {
      logFailure('dev_sign_in_failed', error.code);
      return { error: `Snel inloggen mislukt: ${signInError(error.code, error.status)}` };
    }
  }
  return devPassAuthenticator(supabase, dev.totpSecret);
}

export async function devVerifyAuthenticator(): Promise<ActionResult> {
  const dev = devShortcut();
  if (!dev?.totpSecret) return { error: 'Geen DEV_TOTP_SECRET in .env.local.' };
  return devPassAuthenticator(await createClient(), dev.totpSecret);
}

async function devPassAuthenticator(supabase: Awaited<ReturnType<typeof createClient>>, secret: string | null): Promise<ActionResult> {
  const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance?.currentLevel === 'aal2') return { next: '/kassa-afslag' };
  if (!secret) return { next: '/authenticator' };
  const { data: factors, error } = await supabase.auth.mfa.listFactors();
  if (error) return { error: 'Niet ingelogd. Controleer DEV_LOGIN en DEV_PASSWORD.' };
  // The secret belongs to one of the user's authenticators; try each.
  for (const factor of factors.totp.filter(item => item.status === 'verified')) {
    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totpCode(secret) });
    if (!verifyError) {
      revalidatePath('/', 'layout');
      return { next: '/kassa-afslag' };
    }
  }
  return { error: 'DEV_TOTP_SECRET hoort bij geen van je authenticators. Zie docs/ONTWIKKELEN.md.', next: '/authenticator' };
}

export async function removeAuthenticator(factorId: string, code: string): Promise<ActionResult> {
  const { supabase, factors } = await requireStaff();
  // Verify the device being removed again, and retain a verified replacement.
  if (!canRemoveAuthenticator(factors.map(item => item.id), factorId, 'aal2')) return { error: 'Koppel en bevestig eerst een tweede authenticator. De laatste kun je niet verwijderen.' };
  if (!/^[0-9]{6}$/.test(code)) return { error: 'Vul een nieuwe code in van de authenticator die je verwijdert.' };
  const { error: verificationError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (verificationError) return { error: 'Code niet geaccepteerd. Probeer een nieuwe code.' };
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) return { error: 'Verwijderen is niet gelukt. Probeer het opnieuw.' };
  revalidatePath('/', 'layout');
  return { success: 'Authenticator verwijderd. Je andere authenticator blijft actief.' };
}
